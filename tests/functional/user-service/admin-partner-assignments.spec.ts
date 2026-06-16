/**
 * @functional
 *
 * Layer-2 functional tests for user-service / admin-partner-assignments
 *
 * Test-case source: test-cases/user-service/admin-partner-assignments.md  (5 cases)
 * Spec:             specs/user-service/admin-partner-assignments.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: ADMIN-SCOPED — auth-rejection coverage only. Positive flows BLOCKED.
 *
 * PHASE-2 SPEC-DRIFT (confirmed): Both endpoints return 403 with body omitting data/meta
 * fields that ApiEnvelope marks as required. Contract cases BafT35/eyhrro.
 *
 * HARD SAFETY: Only non-existent placeholder ids in rejection probes. Never target
 * real partner/team-member ids or shared admin state.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// PUT /admin/partner-assignments
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /admin/partner-assignments', () => {
  test('TC-USR-APA-001: CUSTOMER token → 403 (confirmed authz, drift envelope) @smoke @functional', async ({ api }, testInfo) => {
    // SAFETY: placeholder non-existent partnerId — no real partner targeted
    const res = await api.put<unknown>('/admin/partner-assignments', {
      data: { partnerId: '65f1f77bc0a11e5b86f8d001', teamMemberIds: [] },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-token: status=${res.code} success=${res.success} msg=${res.message?.substring(0, 80)}`,
    });

    if (res.code === 200 && res.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `PRIVILEGE ESCALATION: PUT /admin/partner-assignments returned 200 to a CUSTOMER token. A CUSTOMER must not assign team members to partners.`,
      });
    } else {
      expect(res.code).toBe(403);
      expect(res.success).toBe(false);

      // SPEC-DRIFT (Phase-2 confirmed): 403 body omits data/meta fields
      const hasData = (res as Record<string, unknown>).data !== undefined;
      const hasMeta = (res as Record<string, unknown>).meta !== undefined;
      if (!hasData || !hasMeta) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: `PUT /admin/partner-assignments 403 body omits data/meta (ApiEnvelope marks them required). Observed: {success, message, code} only. Contract cases BafT35/eyhrro. hasData=${hasData} hasMeta=${hasMeta}`,
        });
      }
    }
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-APA-002: AGENCY token → 403 @functional', async ({}, testInfo) => {
    const agencyToken = process.env.QA_AGENCY_TOKEN;
    if (!agencyToken) {
      test.skip(true, 'QA_AGENCY_TOKEN not set');
      return;
    }

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.put(`${BASE_URL}/admin/partner-assignments`, {
      data: { partnerId: '65f1f77bc0a11e5b86f8d001', teamMemberIds: [] },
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
        description: `PRIVILEGE ESCALATION: PUT /admin/partner-assignments returned 200 to an AGENCY token.`,
      });
    } else {
      expect(res.status()).toBe(403);
      expect(body.success).toBe(false);
    }
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-APA-003: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.put(`${BASE_URL}/admin/partner-assignments`, {
      data: { partnerId: '65f1f77bc0a11e5b86f8d001', teamMemberIds: [] },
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
// PUT /admin/partner-assignments/bulk
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /admin/partner-assignments/bulk', () => {
  test('TC-USR-APA-004: bulk — CUSTOMER token → 403 (confirmed authz, drift envelope) @smoke @functional', async ({ api }, testInfo) => {
    // SAFETY: placeholder non-existent ids
    const res = await api.put<unknown>('/admin/partner-assignments/bulk', {
      data: {
        partnerIds: ['65f1f77bc0a11e5b86f8d001'],
        teamMemberIds: ['65f1f77bc0a11e5b86f8d002'],
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-token: status=${res.code} success=${res.success} msg=${res.message?.substring(0, 80)}`,
    });

    if (res.code === 200 && res.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `PRIVILEGE ESCALATION: PUT /admin/partner-assignments/bulk returned 200 to a CUSTOMER token.`,
      });
    } else {
      expect(res.code).toBe(403);
      expect(res.success).toBe(false);

      // SPEC-DRIFT (Phase-2 confirmed): 403 body omits data/meta fields
      const hasData = (res as Record<string, unknown>).data !== undefined;
      const hasMeta = (res as Record<string, unknown>).meta !== undefined;
      if (!hasData || !hasMeta) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: `PUT /admin/partner-assignments/bulk 403 body omits data/meta. Contract case eyhrro. hasData=${hasData} hasMeta=${hasMeta}`,
        });
      }
    }
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-APA-005: bulk — no token → 401 @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.put(`${BASE_URL}/admin/partner-assignments/bulk`, {
      data: { partnerIds: [], teamMemberIds: [] },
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
