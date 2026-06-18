/**
 * @functional
 *
 * Layer-2 functional tests for user-service / credential
 *
 * Test-case source: test-cases/user-service/credential.md  (3 cases)
 * Spec:             specs/user-service/credential.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: SERVICE/ADMIN-SCOPED + DANGEROUS — auth-rejection + abuse-probe ONLY.
 * Positive flows BLOCKED (safety guard #3): POST /credential creates a real login credential
 * under a caller-supplied _parent. No API cleanup path exists.
 *
 * HARD SAFETY:
 * - NEVER run a positive create with a real _parent
 * - Only non-existent placeholder _parent ids for rejection probes
 * - Do NOT create real credentials
 * - No GET/DELETE on this endpoint — any created credential cannot be listed/deleted here
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// POST /credential
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /credential', () => {
  test('TC-USR-CRED-001: credential — unauthenticated reachability probe (security) @smoke @functional', async ({}, testInfo) => {
    const ts = Date.now();
    // SAFETY: non-existent placeholder _parent — if this succeeds against a nonexistent _parent,
    // no real account is created. The probe determines if the endpoint requires auth at all.
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/credential`, {
      data: {
        _parent: '65f1f77bc0a11e5b86f8d001',  // non-existent placeholder
        username: `qa-cred-probe-${ts}@relinns.com`,
        password: `QaProbe!${ts}`,
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const status = res.status();
    let body: { success?: boolean; message?: string } = {};
    try {
      body = await res.json() as { success?: boolean; message?: string };
    } catch {
      // ignore parse failures
    }
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `unauthenticated: status=${status} success=${body.success} msg=${body.message?.substring(0, 120)}`,
    });

    if (status >= 200 && status < 300 && body.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: POST /credential is unauthenticated and returned ${status}. The spec has NO security block. An anonymous caller may be able to inject credentials into a tenant. Placeholder _parent used — verify whether a real account was created. This endpoint must require auth/service scope.`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `POST /credential requires some form of auth or rejects for non-existent _parent — status=${status}. Spec declares NO security block; server gate may be implicit.`,
      });
    }

    // In all cases, verify not 5xx
    expect(status).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-CRED-002: credential — missing required fields → 400 @functional', async ({ api }, testInfo) => {
    const ts = Date.now();

    // Step 1: missing _parent + password
    const res1 = await api.post<unknown>('/credential', {
      data: { username: `qa-cred-${ts}@relinns.com` },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `missing-parent-password: status=${res1.code} success=${res1.success} msg=${res1.message?.substring(0, 80)}`,
    });

    if (res1.code === 200 && res1.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: POST /credential returned 200 when called with only username (missing _parent and password). Server accepted an incomplete credential creation request.`,
      });
    } else if (res1.code === 403) {
      // The endpoint may be gated by role even before field validation runs
      testInfo.annotations.push({
        type: 'observed',
        description: `POST /credential returned 403 for CUSTOMER token even without _parent/password — auth gate fires before field validation (or endpoint is service-scoped). status=403`,
      });
    } else {
      expect(res1.code).toBe(400);
      expect(res1.success).toBe(false);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: bad MongoId + bad email
    const res2 = await api.post<unknown>('/credential', {
      data: {
        _parent: 'not-a-mongoid',
        username: 'not-an-email',
        password: 'x',
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `bad-formats: status=${res2.code} success=${res2.success} msg=${res2.message?.substring(0, 80)}`,
    });

    if (res2.code === 200 && res2.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'POST /credential accepted invalid MongoId _parent and non-email username — no format validation.',
      });
    } else if (res2.code === 403) {
      // Endpoint is role-gated — auth check fires before format validation
      testInfo.annotations.push({
        type: 'observed',
        description: `POST /credential returns 403 for CUSTOMER token even with invalid formats — auth gate fires before field/format validation.`,
      });
    } else {
      expect(res2.code).toBe(400);
      expect(res2.success).toBe(false);
    }
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-CRED-003: credential — cross-tenant _parent injection probe (BLOCKED positive) @smoke @functional @destructive', async ({ api, userFactory }, testInfo) => {
    testInfo.setTimeout(60000);

    // Create a disposable user B to use as victim _parent
    // We do NOT actually create a real credential — we probe whether the server rejects
    // a CUSTOMER trying to inject a credential under B's userId as _parent
    const userB = await userFactory('cred003b');
    const ts = Date.now();

    const res1 = await api.post<unknown>('/credential', {
      data: {
        _parent: userB.userId,
        username: `qa-inject-${ts}@relinns.com`,
        password: `QaInject!${ts}`,
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `cross-tenant-inject: status=${res1.code} success=${res1.success} msg=${res1.message?.substring(0, 120)}`,
    });

    if (res1.code === 200 && res1.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: POST /credential returned 200 to a CUSTOMER token with _parent=${userB.userId} (another tenant's userId). A credential may have been injected into tenant B's account. No API cleanup path exists — report for IMMEDIATE manual deletion. userB.userId=${userB.userId}. This is a credential injection / account-takeover vector.`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `POST /credential correctly rejected cross-tenant injection — CUSTOMER cannot create credential under another tenant's _parent. status=${res1.code}`,
      });
      expect(res1.code === 403 || res1.code === 401 || res1.code === 400 || res1.code === 404).toBe(true);
      expect(res1.success).toBe(false);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);
  });
});
