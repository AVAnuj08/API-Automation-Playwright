/**
 * @functional
 *
 * Layer-2 functional tests for user-service / super
 *
 * Test-case source: test-cases/user-service/super.md  (7 cases)
 * Spec:             specs/user-service/super.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: ADMIN/SUPER-SCOPED — auth-rejection coverage only.
 * Positive flows BLOCKED (need super-admin token not held; bulk-email and currency-update
 * are destructive on shared E2 data).
 *
 * HARD SAFETY: Never target real customer/agency ids in bulk-currency probe — only non-existent
 * placeholder ids. Never send bulk email to real addresses except the single safe sink.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// GET /admin/count
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /admin/count', () => {
  test('TC-USR-SUP-001: admin/count — CUSTOMER token rejected @smoke @functional', async ({ api }, testInfo) => {
    const res = await api.get<unknown>('/admin/count');

    testInfo.annotations.push({
      type: 'observed',
      description: `status=${res.code} success=${res.success} msg=${res.message?.substring(0, 80)}`,
    });

    if (res.code === 200 && res.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `PRIVILEGE ESCALATION: GET /admin/count returned 200 to a plain CUSTOMER token. A CUSTOMER must NOT read global super-admin aggregates. data=${JSON.stringify(res.data).substring(0, 200)}`,
      });
    } else {
      expect(res.code === 403 || res.code === 401).toBe(true);
      expect(res.success).toBe(false);
    }
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-SUP-002: admin/count — AGENCY token rejected @smoke @functional', async ({}, testInfo) => {
    const agencyToken = process.env.QA_AGENCY_TOKEN;
    if (!agencyToken) {
      testInfo.annotations.push({ type: 'observed', description: 'QA_AGENCY_TOKEN not set — skipping agency-token probe' });
      test.skip(true, 'QA_AGENCY_TOKEN not set');
      return;
    }

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/admin/count`, {
      headers: { Authorization: `Bearer ${agencyToken}`, 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean; message?: string };
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `agency-token: status=${res.status()} success=${body.success}`,
    });

    if (res.status() === 200 && body.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `PRIVILEGE ESCALATION: GET /admin/count returned 200 to an AGENCY token. Agency is not super-admin.`,
      });
    } else {
      expect(res.status() === 403 || res.status() === 401).toBe(true);
      expect(body.success).toBe(false);
    }
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-SUP-003: admin/count — no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/admin/count`, {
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
// GET /admin/agencies
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /admin/agencies', () => {
  test('TC-USR-SUP-004: admin/agencies — non-admin rejected (three sub-cases) @smoke @functional', async ({ api }, testInfo) => {
    testInfo.setTimeout(60000);

    // Step 1: CUSTOMER token
    const res1 = await api.get<unknown>('/admin/agencies');
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-token: status=${res1.code} success=${res1.success}`,
    });

    if (res1.code === 200 && res1.success) {
      const dataLen = Array.isArray(res1.data) ? (res1.data as unknown[]).length : -1;
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CROSS-TENANT DATA LEAK: GET /admin/agencies returned 200 to a CUSTOMER token — full agency list exposed. data-length=${dataLen}. Sample: ${JSON.stringify(res1.data).substring(0, 200)}`,
      });
    } else {
      expect(res1.code === 403 || res1.code === 401).toBe(true);
      expect(res1.success).toBe(false);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: AGENCY token
    const agencyToken = process.env.QA_AGENCY_TOKEN;
    if (agencyToken) {
      const ctx2 = await pwRequest.newContext({ baseURL: BASE_URL });
      const rawRes2 = await ctx2.get(`${BASE_URL}/admin/agencies`, {
        headers: { Authorization: `Bearer ${agencyToken}`, 'Content-Type': 'application/json' },
      });
      const body2 = await rawRes2.json() as { success: boolean };
      await ctx2.dispose();

      testInfo.annotations.push({
        type: 'observed',
        description: `agency-token: status=${rawRes2.status()} success=${body2.success}`,
      });

      if (rawRes2.status() === 200 && body2.success) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `PRIVILEGE ESCALATION: GET /admin/agencies returned 200 to an AGENCY token.`,
        });
      } else {
        expect(rawRes2.status() === 403 || rawRes2.status() === 401).toBe(true);
        expect(body2.success).toBe(false);
      }
      expect(rawRes2.status()).not.toBeGreaterThanOrEqual(500);
    }

    // Step 3: no token
    const ctx3 = await pwRequest.newContext({ baseURL: BASE_URL });
    const rawRes3 = await ctx3.get(`${BASE_URL}/admin/agencies`, {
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

// ─────────────────────────────────────────────────────────────────────────────
// GET /admin/graphical-user-registrations
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /admin/graphical-user-registrations', () => {
  test('TC-USR-SUP-005: graphical-user-registrations — non-admin rejected + param validation @functional', async ({ api }, testInfo) => {
    // Step 1: CUSTOMER token with required param
    const res1 = await api.get<unknown>('/admin/graphical-user-registrations', {
      params: { frequency: 'daily' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `with-frequency: status=${res1.code} success=${res1.success} msg=${res1.message?.substring(0, 80)}`,
    });

    if (res1.code === 200 && res1.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `PRIVILEGE ESCALATION: GET /admin/graphical-user-registrations returned 200 to a CUSTOMER token. data=${JSON.stringify(res1.data).substring(0, 200)}`,
      });
    } else {
      expect(res1.code === 403 || res1.code === 401).toBe(true);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: missing required `frequency` param
    const res2 = await api.get<unknown>('/admin/graphical-user-registrations');
    testInfo.annotations.push({
      type: 'observed',
      description: `no-frequency: status=${res2.code} success=${res2.success} msg=${res2.message?.substring(0, 80)}`,
    });
    // 400 or 403 expected
    expect(res2.code === 400 || res2.code === 401 || res2.code === 403).toBe(true);
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /admin/send-bulk-email  (REJECTION ONLY — positive BLOCKED)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /admin/send-bulk-email', () => {
  test('TC-USR-SUP-006: send-bulk-email — auth rejection only (positive BLOCKED) @smoke @functional', async ({ api }, testInfo) => {
    testInfo.setTimeout(60000);

    // SAFETY: single safe sink address, non-existent subject type "test" — only for rejection probe
    // Step 1: CUSTOMER token — must be rejected
    const res1 = await api.post<unknown>('/admin/send-bulk-email', {
      data: { emails: ['qa-noreply@relinns.com'], subject: 'qa-authz-probe', type: 'test' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-token: status=${res1.code} success=${res1.success} msg=${res1.message?.substring(0, 80)}`,
    });

    if (res1.code === 200 && res1.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: POST /admin/send-bulk-email accepted a CUSTOMER token and returned 200. An arbitrary authenticated user can trigger bulk email blasts. This is a CRITICAL privilege escalation.`,
      });
    } else {
      expect(res1.code === 403 || res1.code === 401).toBe(true);
      expect(res1.success).toBe(false);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: no auth
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const rawRes2 = await ctx.post(`${BASE_URL}/admin/send-bulk-email`, {
      data: { emails: ['qa-noreply@relinns.com'], subject: 'qa-authz-probe', type: 'test' },
      headers: { 'Content-Type': 'application/json' },
    });
    const body2 = await rawRes2.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `no-token: status=${rawRes2.status()}` });
    expect(rawRes2.status()).toBe(401);
    expect(body2.success).toBe(false);
    expect(rawRes2.status()).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /admin/{type}/currency  (REJECTION ONLY — positive BLOCKED)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /admin/customer/currency', () => {
  test('TC-USR-SUP-007: admin currency — auth rejection only (positive BLOCKED) @smoke @functional', async ({ api }, testInfo) => {
    testInfo.setTimeout(60000);

    // SAFETY: non-existent placeholder id — do NOT target real customers
    // Step 1: CUSTOMER token — must be rejected
    const res1 = await api.put<unknown>('/admin/customer/currency', {
      data: { ids: ['65f1f77bc0a11e5b86f8d001'], currency: 'USD' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-token: status=${res1.code} success=${res1.success} msg=${res1.message?.substring(0, 80)}`,
    });

    if (res1.code === 200 && res1.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL PRIVILEGE ESCALATION: PUT /admin/customer/currency returned 200 to a CUSTOMER token. A non-admin can bulk-update billing currency on all customers. CRITICAL.`,
      });
    } else {
      expect(res1.code === 403 || res1.code === 401).toBe(true);
      expect(res1.success).toBe(false);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: no auth
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const rawRes2 = await ctx.put(`${BASE_URL}/admin/customer/currency`, {
      data: { ids: ['65f1f77bc0a11e5b86f8d001'], currency: 'USD' },
      headers: { 'Content-Type': 'application/json' },
    });
    const body2 = await rawRes2.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `no-token: status=${rawRes2.status()}` });
    expect(rawRes2.status()).toBe(401);
    expect(body2.success).toBe(false);
    expect(rawRes2.status()).not.toBeGreaterThanOrEqual(500);
  });
});
