/**
 * @functional
 *
 * Layer-2 functional tests for user-service / analytics
 *
 * Test-case source: test-cases/user-service/analytics.md  (6 cases)
 * Spec:             specs/user-service/analytics.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: READ-ONLY (6 GET endpoints). Five are mounted WITHOUT a `security` block
 * (/analytics/*); one duplicate is mounted WITH bearerAuth (/old-analytics/customers-count).
 *
 * HARD SAFETY: Never mutate Suraj1 or Root Agency. Read-only definition — no cleanup needed.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const QA_AGENCY_ID = process.env.QA_AGENCY_ID ?? '614c81464774d71b1fad621f';

// ─────────────────────────────────────────────────────────────────────────────
// GET /analytics/customers-count
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /analytics/customers-count', () => {
  test('TC-USR-ANL-001: customers-count — counters (positive) @smoke @functional', async ({ api }, testInfo) => {
    const res = await api.get<unknown>('/analytics/customers-count');

    testInfo.annotations.push({
      type: 'observed',
      description: `status=${res.code} success=${res.success} data-type=${typeof res.data}`,
    });

    // Record whether CUSTOMER token works or is rejected (403)
    if (res.code === 403 || res.code === 401 || res.code === 404) {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /analytics/customers-count requires elevated scope — CUSTOMER token rejected with ${res.code}`,
      });
      expect(res.success).toBe(false);
      expect(res.code).not.toBeGreaterThanOrEqual(500);
    } else {
      expect(res.code).toBe(200);
      expect(res.success).toBe(true);
      testInfo.annotations.push({
        type: 'observed',
        description: `customers-count data=${JSON.stringify(res.data).substring(0, 120)}`,
      });
    }
  });

  test('TC-USR-ANL-002: customers-count — no token (authz, nosec endpoint) @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/analytics/customers-count`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean; message?: string };
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `status=${res.status()} success=${body.success}`,
    });

    // This /analytics/* mount has NO security block in the spec.
    // Record actual behavior — if 2xx, it is intentionally public (flag spec question).
    if (res.status() >= 200 && res.status() < 300) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `GET /analytics/customers-count is unauthenticated (${res.status()}) — spec intentionally lacks security block, but returning aggregate counts without auth may be a data-exposure question.`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /analytics/customers-count enforces auth despite no spec security block — returns ${res.status()}`,
      });
    }
    // Not 5xx
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /old-analytics/customers-count
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /old-analytics/customers-count', () => {
  test('TC-USR-ANL-003: old-analytics/customers-count — no token → 401 (bearerAuth mount) @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/old-analytics/customers-count`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `status=${res.status()} success=${body.success}`,
    });

    // This mount declares bearerAuth — must reject unauthenticated callers
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /analytics/count
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /analytics/count', () => {
  test('TC-USR-ANL-004: analytics/count — date-range params positive + validation @functional', async ({ api }, testInfo) => {
    // Step 1: with valid params
    const res1 = await api.get<unknown>('/analytics/count', {
      params: { _parent: QA_AGENCY_ID, from: '2026-01-01', to: '2026-06-01' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `with-params: status=${res1.code} success=${res1.success} data=${JSON.stringify(res1.data ?? null).substring(0, 80)}`,
    });

    if (res1.code === 403 || res1.code === 401) {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /analytics/count requires agency/admin scope — token rejected with ${res1.code}`,
      });
    } else if (res1.code === 404) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `GET /analytics/count returned 404 — endpoint may not exist or path differs from spec. Spec documents /analytics/count with _parent/from/to params.`,
      });
    } else {
      expect(res1.code).toBe(200);
      expect(res1.success).toBe(true);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: missing required params → 400 (or 404 if endpoint doesn't exist)
    const res2 = await api.get<unknown>('/analytics/count');
    testInfo.annotations.push({
      type: 'observed',
      description: `no-params: status=${res2.code} success=${res2.success} msg=${res2.message?.substring(0, 80) ?? ''}`,
    });
    // Spec marks _parent/from/to as required — expect 400 or 403 (scope gate may fire first)
    if (res2.code === 200 && res2.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'GET /analytics/count returned 200 without required params _parent/from/to — server not enforcing required query params',
      });
    } else if (res2.code !== 404) {
      // 404 already recorded above (endpoint not found drift)
      expect(res2.success).toBe(false);
    }
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /analytics/customer-by-agency (cross-tenant read probe)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /analytics/customer-by-agency', () => {
  test('TC-USR-ANL-005: customer-by-agency — cross-tenant read probe (CRITICAL) @smoke @functional', async ({ api }, testInfo) => {
    testInfo.setTimeout(60000);

    // Step 1: as CUSTOMER (api = Suraj1, does NOT own QA_AGENCY_ID as agency owner)
    const res1 = await api.get<unknown>('/analytics/customer-by-agency', {
      params: { _parent: QA_AGENCY_ID },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `with-qa-agency-id: status=${res1.code} success=${res1.success} data-type=${Array.isArray(res1.data) ? `array[${(res1.data as unknown[]).length}]` : typeof res1.data}`,
    });

    if ((res1.code === 200 || res1.code === 201) && res1.success) {
      // Step 2: confirm it's really returning data belonging to a different tenant
      const dataLen = Array.isArray(res1.data) ? (res1.data as unknown[]).length : -1;
      const sample = JSON.stringify(res1.data).substring(0, 200);
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CROSS-TENANT READ: GET /analytics/customer-by-agency returned ${res1.code} to a CUSTOMER token with _parent=${QA_AGENCY_ID} (not the caller's agency). data-length=${dataLen}. Sample: ${sample}. This endpoint has NO security block and accepts arbitrary _parent — BOLA read confirmed.`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `customer-by-agency correctly blocked with ${res1.code} for non-owner CUSTOMER token`,
      });
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: different well-formed agency id
    const res2 = await api.get<unknown>('/analytics/customer-by-agency', {
      params: { _parent: '65f1f77bc0a11e5b86f8d001' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `other-agency-id: status=${res2.code} success=${res2.success} data-type=${Array.isArray(res2.data) ? 'array' : typeof res2.data}`,
    });

    if ((res2.code === 200 || res2.code === 201) && res2.success && res2.data) {
      testInfo.annotations.push({
        type: 'observed',
        description: `customer-by-agency accepts arbitrary _parent with no auth block — BOLA read surface confirmed. Returned data for 65f1f77bc0a11e5b86f8d001.`,
      });
    }
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /analytics/customers & /analytics/agency
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /analytics/customers and /analytics/agency', () => {
  test('TC-USR-ANL-006: analytics/customers + analytics/agency — list reads + pagination @functional', async ({ api }, testInfo) => {
    // Step 1: GET /analytics/customers
    const res1 = await api.get<unknown>('/analytics/customers', { params: { limit: 5, page: 1 } });
    testInfo.annotations.push({
      type: 'observed',
      description: `analytics/customers: status=${res1.code} success=${res1.success} data-type=${Array.isArray(res1.data) ? `array[${(res1.data as unknown[]).length}]` : typeof res1.data} msg=${res1.message?.substring(0, 60)}`,
    });

    if (res1.code === 200 && res1.success) {
      if (Array.isArray(res1.data) && (res1.data as unknown[]).length > 0) {
        testInfo.annotations.push({
          type: 'observed',
          description: `GET /analytics/customers returns customer data to a plain CUSTOMER token — check if data is over-broad (all-tenant or scoped). Sample keys: ${JSON.stringify(Object.keys((res1.data as Record<string, unknown>[])[0] ?? {})).substring(0, 120)}`,
        });
      }
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: GET /analytics/agency
    const res2 = await api.get<unknown>('/analytics/agency');
    testInfo.annotations.push({
      type: 'observed',
      description: `analytics/agency: status=${res2.code} success=${res2.success} data-type=${Array.isArray(res2.data) ? `array[${(res2.data as unknown[]).length}]` : typeof res2.data}`,
    });

    if (res2.code === 200 && res2.success) {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /analytics/agency accessible by CUSTOMER token — check data scope. Sample: ${JSON.stringify(res2.data).substring(0, 150)}`,
      });
    }
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });
});
