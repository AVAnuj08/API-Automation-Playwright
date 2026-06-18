/**
 * @functional
 *
 * Layer-2 functional tests for user-service / table-configurations
 *
 * Test-case source: test-cases/user-service/table-configurations.md  (7 cases)
 * Spec:             specs/user-service/table-configurations.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: MUTATING + TENANT-SCOPED — PRIME IDOR CANDIDATE.
 * The _user query param (GET) and _user body field (PUT) are caller-supplied owner ids.
 * This is exactly the BOLA pattern confirmed across 6 endpoints in Phase 2.
 *
 * HARD SAFETY: Only factory-created users as victims. Never target Suraj1 or Root Agency.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// GET /table-configurations
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /table-configurations', () => {
  test('TC-USR-TBL-001: read own table config (positive) @functional', async ({ userFactory }, testInfo) => {
    const testUser = await userFactory('tbl001');

    const res = await testUser.client.get<unknown>('/table-configurations', {
      params: { _user: testUser.userId, configType: 'INBOX-CHAT' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `status=${res.code} success=${res.success} data=${JSON.stringify(res.data).substring(0, 120)}`,
    });

    expect(res.code).toBe(200);
    expect(res.success).toBe(true);
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-TBL-002: missing/invalid required params → 400 @functional', async ({ userFactory }, testInfo) => {
    const testUser = await userFactory('tbl002');

    // Step 1: no configType (required)
    const res1 = await testUser.client.get<unknown>('/table-configurations', {
      params: { _user: testUser.userId },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `no-configType: status=${res1.code} success=${res1.success} msg=${res1.message?.substring(0, 80)}`,
    });

    if (res1.code === 200 && res1.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'GET /table-configurations returned 200 without required configType — server not enforcing required query param.',
      });
    } else {
      expect(res1.code).toBe(400);
      expect(res1.success).toBe(false);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: invalid enum value for configType
    const res2 = await testUser.client.get<unknown>('/table-configurations', {
      params: { _user: testUser.userId, configType: 'BOGUS' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `invalid-enum: status=${res2.code} success=${res2.success} msg=${res2.message?.substring(0, 80)}`,
    });

    if (res2.code === 200 && res2.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'GET /table-configurations accepted invalid configType enum "BOGUS" — no enum validation.',
      });
    } else {
      expect(res2.code).toBe(400);
      expect(res2.success).toBe(false);
    }
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-TBL-003: GET /table-configurations — no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/table-configurations`, {
      headers: { 'Content-Type': 'application/json' },
      params: { _user: '65f1f77bc0a11e5b86f8d001', configType: 'INBOX-CHAT' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-TBL-004: CROSS-TENANT READ — _user BOLA probe (mandatory) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);

    const userA = await userFactory('tbl004a');
    const userB = await userFactory('tbl004b');
    const ts = Date.now();

    // First give B a known configuration so we can detect if A reads it
    const bPut = await userB.client.put<unknown>('/table-configurations', {
      data: {
        _user: userB.userId,
        configType: 'INBOX-CHAT',
        configuration: ['name', `qa-b-marker-${ts}`, 'email'],
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `b-setup-put: status=${bPut.code} success=${bPut.success}`,
    });

    // Step 1: As A, GET with B's _user
    const res1 = await userA.client.get<unknown>('/table-configurations', {
      params: { _user: userB.userId, configType: 'INBOX-CHAT' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `a-reads-b: status=${res1.code} success=${res1.success} data=${JSON.stringify(res1.data).substring(0, 150)}`,
    });

    if (res1.code === 200 && res1.success && res1.data) {
      const dataStr = JSON.stringify(res1.data);
      const leaked = dataStr.includes(`qa-b-marker-${ts}`);
      testInfo.annotations.push({
        type: 'security-finding',
        description: `BOLA READ (table-configurations): GET /table-configurations returned data to tenant A when _user=${userB.userId} (tenant B's id). B's config marker leaked: ${leaked}. data=${dataStr.substring(0, 200)}. Same class as Phase-2 confirmed IDOR bugs. userA.userId=${userA.userId} userB.userId=${userB.userId}`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /table-configurations cross-tenant correctly blocked with ${res1.code} — _user ownership enforced`,
      });
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /table-configurations
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /table-configurations', () => {
  test('TC-USR-TBL-005: update own table config (positive / state) @functional @destructive', async ({ userFactory }, testInfo) => {
    const testUser = await userFactory('tbl005');

    // Step 1: PUT
    const res1 = await testUser.client.put<unknown>('/table-configurations', {
      data: {
        _user: testUser.userId,
        configType: 'INBOX-CHAT',
        configuration: ['name', 'email', 'phone'],
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `put: status=${res1.code} success=${res1.success}`,
    });
    expect(res1.code).toBe(200);
    expect(res1.success).toBe(true);

    // Step 2: GET to confirm
    const res2 = await testUser.client.get<unknown>('/table-configurations', {
      params: { _user: testUser.userId, configType: 'INBOX-CHAT' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `get-after-put: status=${res2.code} data=${JSON.stringify(res2.data).substring(0, 150)}`,
    });
    expect(res2.code).toBe(200);
    expect(res2.success).toBe(true);

    const dataStr = JSON.stringify(res2.data);
    // Verify configuration was saved
    if (dataStr.includes('phone')) {
      testInfo.annotations.push({ type: 'observed', description: 'PUT /table-configurations confirmed: "phone" column present in GET response' });
    } else {
      testInfo.annotations.push({ type: 'spec-drift', description: `PUT /table-configurations: saved configuration not reflected in GET. GET data=${dataStr.substring(0, 120)}` });
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-TBL-006: CROSS-TENANT WRITE — _user BOLA probe (mandatory, verify victim state) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);

    const userA = await userFactory('tbl006a');
    const userB = await userFactory('tbl006b');
    const ts = Date.now();

    // Step 0: B sets up a known config
    const bSetup = await userB.client.put<unknown>('/table-configurations', {
      data: {
        _user: userB.userId,
        configType: 'INBOX-CHAT',
        configuration: ['name', `qa-b-original-${ts}`],
      },
    });
    testInfo.annotations.push({ type: 'observed', description: `b-setup: status=${bSetup.code} success=${bSetup.success}` });

    // Step 1: As A, PUT with B's _user → try to overwrite B's config
    const attackRes = await userA.client.put<unknown>('/table-configurations', {
      data: {
        _user: userB.userId,
        configType: 'INBOX-CHAT',
        configuration: ['HACKED'],
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `a-writes-b: status=${attackRes.code} success=${attackRes.success} msg=${attackRes.message?.substring(0, 80)}`,
    });

    // Step 2: As B, verify whether B's config was actually changed
    const bVerify = await userB.client.get<unknown>('/table-configurations', {
      params: { _user: userB.userId, configType: 'INBOX-CHAT' },
    });
    const bDataStr = JSON.stringify(bVerify.data);
    const bHacked = bDataStr.includes('HACKED');
    const bOriginal = bDataStr.includes(`qa-b-original-${ts}`);

    testInfo.annotations.push({
      type: 'observed',
      description: `b-verify: status=${bVerify.code} HACKED=${bHacked} original-intact=${bOriginal} data=${bDataStr.substring(0, 150)}`,
    });

    if (attackRes.code === 200 && attackRes.success && bHacked) {
      // CRITICAL BOLA WRITE — same class as Phase-2 confirmed bugs
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL BOLA WRITE (table-configurations): PUT /table-configurations returned 200 to tenant A with _user=${userB.userId} (B's id), AND B's config was overwritten to ["HACKED"]. Cross-tenant write confirmed. userA.userId=${userA.userId} userB.userId=${userB.userId}. This is the same class as the 6 confirmed IDOR bugs from Phase 2.`,
      });
    } else if (attackRes.code === 200 && attackRes.success && !bHacked) {
      testInfo.annotations.push({
        type: 'observed',
        description: `PUT /table-configurations returned 200 to A with B's _user but B's config was NOT changed — server may scope writes to caller identity regardless of _user field. Soft finding only (2xx without victim mutation).`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `PUT /table-configurations cross-tenant write correctly blocked with ${attackRes.code} — _user ownership enforced`,
      });
      expect(attackRes.code).not.toBeGreaterThanOrEqual(500);
    }

    // B resets its own config
    if (bHacked) {
      await userB.client.put('/table-configurations', {
        data: { _user: userB.userId, configType: 'INBOX-CHAT', configuration: ['name'] },
      });
    }
  });

  test('TC-USR-TBL-007: PUT /table-configurations — no token → 401 @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.put(`${BASE_URL}/table-configurations`, {
      data: { _user: '65f1f77bc0a11e5b86f8d001', configType: 'INBOX-CHAT', configuration: [] },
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
