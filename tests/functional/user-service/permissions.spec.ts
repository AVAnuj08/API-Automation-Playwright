/**
 * @functional
 *
 * Layer-2 functional tests for user-service / permissions
 *
 * Test-case source: test-cases/user-service/permissions.md  (4 cases)
 * Spec:             specs/user-service/permissions.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: READ-ONLY (2 GET endpoints, both bearerAuth).
 * No mutation, no tenant-resource ids — reference/lookup reads.
 *
 * HARD SAFETY: Read-only. No mutations, no cleanup needed.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// GET /permissions
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /permissions', () => {
  test('TC-USR-PERM-001: list permissions for current user type (positive) @smoke @functional', async ({ api }, testInfo) => {
    // Step 1: CUSTOMER token
    const res1 = await api.get<unknown>('/permissions');
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-token: status=${res1.code} success=${res1.success} data-type=${Array.isArray(res1.data) ? `array[${(res1.data as unknown[]).length}]` : typeof res1.data}`,
    });
    expect(res1.code).toBe(200);
    expect(res1.success).toBe(true);

    // Record actual item shape — spec says EmptyObject (untyped)
    if (Array.isArray(res1.data) && (res1.data as unknown[]).length > 0) {
      const firstItem = (res1.data as unknown[])[0];
      testInfo.annotations.push({
        type: 'observed',
        description: `permissions item type: ${typeof firstItem} — sample: ${JSON.stringify(firstItem).substring(0, 120)}`,
      });
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: AGENCY token (if available) — compare lists
    const agencyToken = process.env.QA_AGENCY_TOKEN;
    if (agencyToken) {
      const ctx2 = await pwRequest.newContext({ baseURL: BASE_URL });
      const rawRes2 = await ctx2.get(`${BASE_URL}/permissions`, {
        headers: { Authorization: `Bearer ${agencyToken}`, 'Content-Type': 'application/json' },
      });
      const body2 = await rawRes2.json() as { success: boolean; data?: unknown };
      await ctx2.dispose();

      testInfo.annotations.push({
        type: 'observed',
        description: `agency-token: status=${rawRes2.status()} success=${body2.success} data-type=${Array.isArray(body2.data) ? `array[${(body2.data as unknown[]).length}]` : typeof body2.data}`,
      });

      if (rawRes2.status() === 200 && body2.success) {
        const customerLen = Array.isArray(res1.data) ? (res1.data as unknown[]).length : -1;
        const agencyLen = Array.isArray(body2.data) ? (body2.data as unknown[]).length : -1;
        testInfo.annotations.push({
          type: 'observed',
          description: `permissions count: customer=${customerLen} agency=${agencyLen} — ${customerLen !== agencyLen ? 'different per user type' : 'same count for both'}`,
        });
      }
      expect(rawRes2.status()).not.toBeGreaterThanOrEqual(500);
    }
  });

  test('TC-USR-PERM-002: GET /permissions — no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/permissions`, {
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
// GET /permissions/customer
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /permissions/customer', () => {
  test('TC-USR-PERM-003: GET /permissions/customer — list customer permissions (positive) @functional', async ({ api }, testInfo) => {
    const res = await api.get<unknown>('/permissions/customer');
    testInfo.annotations.push({
      type: 'observed',
      description: `status=${res.code} success=${res.success} data-type=${Array.isArray(res.data) ? `array[${(res.data as unknown[]).length}]` : typeof res.data}`,
    });

    expect(res.code).toBe(200);
    expect(res.success).toBe(true);

    if (Array.isArray(res.data) && (res.data as unknown[]).length > 0) {
      testInfo.annotations.push({
        type: 'observed',
        description: `customer permissions sample: ${JSON.stringify((res.data as unknown[])[0]).substring(0, 120)}`,
      });
    }
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-PERM-004: GET /permissions/customer — no token → 401 @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/permissions/customer`, {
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
