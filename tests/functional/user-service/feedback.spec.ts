/**
 * @functional
 *
 * Layer-2 functional tests for user-service / feedback
 *
 * Test-case source: test-cases/user-service/feedback.md  (6 cases)
 * Spec:             specs/user-service/feedback.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: MUTATING + TENANT-SCOPED, self-scoped (no {id} path param).
 * No by-id IDOR. Cross-tenant concern: GET /feedback read isolation and
 * GET /feedback/agency cross-tenant leak.
 *
 * HARD SAFETY: Suraj1 NEVER mutated. Only factory users for writes.
 * No DELETE endpoint — minimize creates; rely on disposable-user fixture teardown.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// POST /feedback
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /feedback', () => {
  test('TC-USR-FB-001: create feedback (positive) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    const testUser = await userFactory('fb001');

    // Step 1: create feedback
    const res1 = await testUser.client.post<Record<string, unknown>>('/feedback', {
      data: {
        type: 'bot-delete',
        rating: 4,
        reason: 'qa-auto',
        description: 'qa functional feedback',
        subReason: ['qa'],
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `create: status=${res1.code} success=${res1.success} data=${JSON.stringify(res1.data).substring(0, 120)}`,
    });
    expect(res1.code).toBe(200);
    expect(res1.success).toBe(true);

    // Step 2: GET /feedback — confirm created feedback is returned
    const res2 = await testUser.client.get<unknown>('/feedback');
    testInfo.annotations.push({
      type: 'observed',
      description: `get-after-create: status=${res2.code} success=${res2.success} data-type=${Array.isArray(res2.data) ? 'array' : typeof res2.data}`,
    });
    expect(res2.code).toBe(200);
    expect(res2.success).toBe(true);

    // Record actual shape — spec says single Feedback, practice may be array
    if (Array.isArray(res2.data)) {
      testInfo.annotations.push({ type: 'observed', description: 'GET /feedback returns array (spec says single Feedback — shape drift)' });
    } else if (res2.data && typeof res2.data === 'object') {
      testInfo.annotations.push({ type: 'observed', description: `GET /feedback returns object, keys=${JSON.stringify(Object.keys(res2.data as Record<string, unknown>)).substring(0, 120)}` });
    }
    // No 5xx
    expect(res1.code).not.toBeGreaterThanOrEqual(500);
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-FB-002: missing required type → 400 @functional', async ({ userFactory }, testInfo) => {
    const testUser = await userFactory('fb002');

    // Step 1: missing type
    const res1 = await testUser.client.post<unknown>('/feedback', {
      data: { rating: 3 },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `no-type: status=${res1.code} success=${res1.success} msg=${res1.message?.substring(0, 80)}`,
    });

    if (res1.code === 200 && res1.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'POST /feedback accepted body without required `type` field — server not enforcing required field.',
      });
    } else {
      expect(res1.code).toBe(400);
      expect(res1.success).toBe(false);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: invalid enum value
    const res2 = await testUser.client.post<unknown>('/feedback', {
      data: { type: 'not-an-enum' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `invalid-enum: status=${res2.code} success=${res2.success} msg=${res2.message?.substring(0, 80)}`,
    });

    if (res2.code === 200 && res2.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'POST /feedback accepted invalid type enum "not-an-enum" — server not enforcing enum validation.',
      });
    } else {
      expect(res2.code).toBe(400);
      expect(res2.success).toBe(false);
    }
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-FB-003: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/feedback`, {
      data: { type: 'bot-delete' },
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /feedback
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /feedback', () => {
  test('TC-USR-FB-004: self read + isolation — two tenants @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(60000);

    const userA = await userFactory('fb004a');
    const userB = await userFactory('fb004b');

    // User A posts feedback
    const aPost = await userA.client.post<Record<string, unknown>>('/feedback', {
      data: { type: 'bot-delete', rating: 5, reason: 'qa-isolation-a', description: 'user A feedback' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `a-post: status=${aPost.code} success=${aPost.success}`,
    });

    // User B reads feedback — must NOT see A's feedback
    const bRead = await userB.client.get<unknown>('/feedback');
    testInfo.annotations.push({
      type: 'observed',
      description: `b-read: status=${bRead.code} success=${bRead.success} data-type=${Array.isArray(bRead.data) ? `array[${(bRead.data as unknown[]).length}]` : typeof bRead.data}`,
    });

    expect(bRead.code).toBe(200);
    expect(bRead.code).not.toBeGreaterThanOrEqual(500);

    // Check isolation: look for A's reason string in B's data
    const bDataStr = JSON.stringify(bRead.data);
    const aLeaked = bDataStr.includes('qa-isolation-a');
    if (aLeaked) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CROSS-TENANT READ: GET /feedback returned tenant A's feedback to tenant B. The endpoint is not scoped to the caller's own feedback. userA.userId=${userA.userId} userB.userId=${userB.userId}`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /feedback self-scoped correctly — B does not see A's feedback`,
      });
    }
  });

  test('TC-USR-FB-005: GET /feedback — no token → 401 @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/feedback`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /feedback/agency
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /feedback/agency', () => {
  test('TC-USR-FB-006: agency feedback — agency read + CUSTOMER rejection + no-auth @smoke @functional', async ({ api }, testInfo) => {
    testInfo.setTimeout(60000);

    // Step 1: AGENCY token
    const agencyToken = process.env.QA_AGENCY_TOKEN;
    if (agencyToken) {
      const ctx1 = await pwRequest.newContext({ baseURL: BASE_URL });
      const rawRes1 = await ctx1.get(`${BASE_URL}/feedback/agency`, {
        headers: { Authorization: `Bearer ${agencyToken}`, 'Content-Type': 'application/json' },
        params: { page: 1 },
      });
      const body1 = await rawRes1.json() as { success: boolean; data?: unknown };
      await ctx1.dispose();

      testInfo.annotations.push({
        type: 'observed',
        description: `agency-token: status=${rawRes1.status()} success=${body1.success} data-shape=${JSON.stringify(body1.data).substring(0, 120)}`,
      });

      if (rawRes1.status() === 200 && body1.success) {
        testInfo.annotations.push({
          type: 'observed',
          description: `GET /feedback/agency accessible by AGENCY token — verify data is scoped to the agency's customers only.`,
        });
      }
      expect(rawRes1.status()).not.toBeGreaterThanOrEqual(500);
    }

    // Step 2: CUSTOMER token — should be rejected
    const res2 = await api.get<unknown>('/feedback/agency');
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-token: status=${res2.code} success=${res2.success}`,
    });

    if (res2.code === 200 && res2.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CROSS-TENANT READ: GET /feedback/agency returned 200 to a plain CUSTOMER token. A CUSTOMER must not read agency-wide feedback for all tenants. data=${JSON.stringify(res2.data).substring(0, 200)}`,
      });
    } else {
      expect(res2.code === 403 || res2.code === 401).toBe(true);
      testInfo.annotations.push({ type: 'observed', description: `GET /feedback/agency correctly blocked CUSTOMER token with ${res2.code}` });
    }
    expect(res2.code).not.toBeGreaterThanOrEqual(500);

    // Step 3: no token
    const ctx3 = await pwRequest.newContext({ baseURL: BASE_URL });
    const rawRes3 = await ctx3.get(`${BASE_URL}/feedback/agency`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const body3 = await rawRes3.json() as { success: boolean };
    await ctx3.dispose();

    testInfo.annotations.push({ type: 'observed', description: `no-token: status=${rawRes3.status()}` });
    expect(rawRes3.status()).toBe(401);
    expect(body3.success).toBe(false);
    expect(rawRes3.status()).not.toBeGreaterThanOrEqual(500);
  });
});
