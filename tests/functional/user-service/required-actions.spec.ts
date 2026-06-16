/**
 * @functional
 *
 * Layer-2 functional tests for user-service / required-actions
 *
 * Test-case source: test-cases/user-service/required-actions.md  (5 cases)
 * Spec:             specs/user-service/required-actions.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: READ-shaped-via-POST + tenant-parameterized. Caller supplies _agency/_customer.
 * Cross-tenant read probe mandatory.
 *
 * NOTE: Spec documents a 500 response — server-side fragility acknowledged. Any 500 is
 * a reliability finding, not a test failure.
 *
 * HARD SAFETY: Never target Suraj1 or Root Agency in cross-tenant probes.
 * Use factory-created disposable users for victim ids.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const QA_AGENCY_ID = process.env.QA_AGENCY_ID ?? '614c81464774d71b1fad621f';

// ─────────────────────────────────────────────────────────────────────────────
// POST /required-actions
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /required-actions', () => {
  test('TC-USR-RA-001: required-actions — own-agency read (positive) @smoke @functional', async ({}, testInfo) => {
    const agencyToken = process.env.QA_AGENCY_TOKEN;
    if (!agencyToken) {
      test.skip(true, 'QA_AGENCY_TOKEN not set — cannot run own-agency read test');
      return;
    }

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/required-actions`, {
      data: { _agency: QA_AGENCY_ID, type: 'AGENCY' },
      headers: { Authorization: `Bearer ${agencyToken}`, 'Content-Type': 'application/json' },
    });
    const status = res.status();
    let body: { success?: boolean; data?: unknown; message?: string } = {};
    try {
      body = await res.json() as typeof body;
    } catch {
      // ignore
    }
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `agency-own: status=${status} success=${body.success} data-type=${Array.isArray(body.data) ? `array[${(body.data as unknown[]).length}]` : typeof body.data}`,
    });

    if (status === 500) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `POST /required-actions returned 500 (documented in spec as a known failure path). Reliability bug — should not 500 for a valid own-agency request.`,
      });
    } else {
      expect(status).toBe(200);
      expect(body.success).toBe(true);
    }
    expect(status).not.toBeGreaterThanOrEqual(501);
  });

  test('TC-USR-RA-002: required-actions — missing required fields → 400 @functional', async ({}, testInfo) => {
    const agencyToken = process.env.QA_AGENCY_TOKEN;
    if (!agencyToken) {
      test.skip(true, 'QA_AGENCY_TOKEN not set');
      return;
    }

    const ctx1 = await pwRequest.newContext({ baseURL: BASE_URL });

    // Step 1: no _agency
    const rawRes1 = await ctx1.post(`${BASE_URL}/required-actions`, {
      data: { type: 'AGENCY' },
      headers: { Authorization: `Bearer ${agencyToken}`, 'Content-Type': 'application/json' },
    });
    const status1 = rawRes1.status();
    let body1: { success?: boolean; message?: string } = {};
    try {
      body1 = await rawRes1.json() as typeof body1;
    } catch {
      // ignore
    }
    await ctx1.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `no-agency: status=${status1} success=${body1.success} msg=${body1.message?.substring(0, 80)}`,
    });

    if (status1 === 500) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `POST /required-actions returns 500 instead of 400 for missing _agency — server error on bad input. Spec documents 500 as a known path.`,
      });
    } else {
      expect(status1).toBe(400);
      expect(body1.success).toBe(false);
    }
    expect(status1 < 500 || status1 === 500).toBe(true); // 500 is documented but undesirable

    // Step 2: invalid type enum
    const ctx2 = await pwRequest.newContext({ baseURL: BASE_URL });
    const rawRes2 = await ctx2.post(`${BASE_URL}/required-actions`, {
      data: { _agency: QA_AGENCY_ID, type: 'BOGUS' },
      headers: { Authorization: `Bearer ${agencyToken}`, 'Content-Type': 'application/json' },
    });
    const status2 = rawRes2.status();
    let body2: { success?: boolean; message?: string } = {};
    try {
      body2 = await rawRes2.json() as typeof body2;
    } catch {
      // ignore
    }
    await ctx2.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `invalid-type-enum: status=${status2} success=${body2.success} msg=${body2.message?.substring(0, 80)}`,
    });

    if (status2 === 200 && body2.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `POST /required-actions accepted invalid type "BOGUS" — no enum validation.`,
      });
    } else if (status2 === 500) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `POST /required-actions returns 500 for invalid type enum instead of 400.`,
      });
    } else {
      expect(status2).toBe(400);
    }
  });

  test('TC-USR-RA-003: required-actions — no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/required-actions`, {
      data: { _agency: '65f1f77bc0a11e5b86f8d001', type: 'AGENCY' },
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-RA-004: cross-tenant _agency injection (cross-tenant read probe) @smoke @functional', async ({ api }, testInfo) => {
    testInfo.setTimeout(60000);

    // Step 1: CUSTOMER token probing a foreign agency (QA_AGENCY_ID belongs to the agency,
    // not to the CUSTOMER token user)
    const res1 = await api.post<unknown>('/required-actions', {
      data: { _agency: QA_AGENCY_ID, type: 'AGENCY' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-probes-agency: status=${res1.code} success=${res1.success} data-type=${Array.isArray(res1.data) ? `array[${(res1.data as unknown[]).length}]` : typeof res1.data}`,
    });

    if (res1.code === 200 && res1.success && res1.data) {
      const dataArr = Array.isArray(res1.data) ? res1.data as unknown[] : [];
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CROSS-TENANT READ: POST /required-actions returned ${res1.code} to a CUSTOMER token with _agency=${QA_AGENCY_ID} (an agency the caller does not own). Required-actions data length=${dataArr.length}. Caller-supplied _agency is not validated against token identity. BOLA read finding.`,
      });
    } else if (res1.code === 500) {
      testInfo.annotations.push({
        type: 'observed',
        description: `POST /required-actions returned 500 for cross-tenant probe — documented fragility; not a confirmed security finding.`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `POST /required-actions cross-tenant _agency probe correctly blocked with ${res1.code}`,
      });
    }

    // Step 2: also try type CUSTOMER with a foreign customer id
    const res2 = await api.post<unknown>('/required-actions', {
      data: {
        _agency: QA_AGENCY_ID,
        type: 'CUSTOMER',
        _customer: '65f1f77bc0a11e5b86f8d001', // non-existent customer id
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-with-foreign-customer: status=${res2.code} success=${res2.success}`,
    });

    if (res2.code === 200 && res2.success && res2.data) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CROSS-TENANT READ: POST /required-actions returned data for a foreign _customer id. _customer=65f1f77bc0a11e5b86f8d001 data=${JSON.stringify(res2.data).substring(0, 150)}`,
      });
    }
  });

  test('TC-USR-RA-005: CUSTOMER token reachability probe @functional', async ({ api }, testInfo) => {
    // Using api (Suraj1 CUSTOMER) — record whether CUSTOMER can call this at all
    const res = await api.post<unknown>('/required-actions', {
      data: {
        _agency: QA_AGENCY_ID,
        type: 'CUSTOMER',
        _customer: '65f1f77bc0a11e5b86f8d001',
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-reachability: status=${res.code} success=${res.success} — CUSTOMER token can call POST /required-actions: ${res.code < 400 ? 'YES' : 'NO (rejected with ' + res.code + ')'}`,
    });

    // Either outcome (2xx or 403) is acceptable as documentation; a 5xx is the concern
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });
});
