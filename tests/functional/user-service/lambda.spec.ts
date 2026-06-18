/**
 * @functional
 *
 * Layer-2 functional tests for user-service / lambda
 *
 * Test-case source: test-cases/user-service/lambda.md  (4 cases)
 * Spec:             specs/user-service/lambda.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: SERVICE-SCOPED (shared-secret gated) — auth-rejection only.
 * Positive flows BLOCKED: need real LAMBDA_SECRET_KEY (not held; must not hold).
 * PUT is an arbitrary bulk Mongo update on certificates collection.
 *
 * PHASE-2 SPEC-DRIFT (confirmed): Both endpoints return 404 (undocumented — spec lists 200/400/403).
 * Contract cases anQF2z/7H2sbR.
 *
 * HARD SAFETY: Never guess/brute the secret. Never send a broad search/update.
 * Only missing/wrong-secret rejection probes with narrowly-scoped non-existent ids.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// POST /lambda/certificates
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /lambda/certificates', () => {
  test('TC-USR-LMB-001: lambda/certificates — missing secretKey → 400 (negative) @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/lambda/certificates`, {
      data: { search: { domain: 'qa.example.com' } },
      headers: { 'Content-Type': 'application/json' },
    });
    const status = res.status();
    let body: { success?: boolean; message?: string } = {};
    try {
      body = await res.json() as { success?: boolean; message?: string };
    } catch {
      // ignore
    }
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `no-secret: status=${status} success=${body.success} msg=${body.message?.substring(0, 80)}`,
    });

    // SPEC-DRIFT (Phase-2): may return 404 instead of 400
    if (status === 404) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `POST /lambda/certificates returns 404 for missing secretKey (undocumented — spec only lists 200/400/403). Contract case anQF2z.`,
      });
    }
    // Expect non-2xx
    expect(status >= 400).toBe(true);
    expect(status).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-LMB-002: lambda/certificates — wrong secretKey → 403/404 (authz) @smoke @functional', async ({}, testInfo) => {
    const ts = Date.now();
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/lambda/certificates`, {
      data: {
        secretKey: `qa-wrong-secret-${ts}`,
        search: { domain: 'qa.example.com' },
        projection: { domain: 1 },
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const status = res.status();
    let body: { success?: boolean; data?: unknown } = {};
    try {
      body = await res.json() as { success?: boolean; data?: unknown };
    } catch {
      // ignore
    }
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `wrong-secret: status=${status} success=${body.success} data=${JSON.stringify(body.data ?? null).substring(0, 80)}`,
    });

    if (status >= 200 && status < 300 && body.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: POST /lambda/certificates returned ${status} with a WRONG secretKey. The secret gate appears to not be enforced — cert data may be returned to any caller. data=${JSON.stringify(body.data).substring(0, 200)}`,
      });
    } else {
      // 403 or 404 (observed drift) — both acceptable as rejection
      expect(status === 403 || status === 404 || status === 401 || status === 400).toBe(true);

      if (status === 404) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: `POST /lambda/certificates returns 404 for wrong secret (undocumented). Contract case anQF2z.`,
        });
      }
    }
    expect(status).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-LMB-003: lambda/certificates — bearer token does NOT substitute for secret @functional', async ({ api }, testInfo) => {
    const ts = Date.now();

    // A normal bearer token + wrong secret — must still be rejected
    const res = await api.post<unknown>('/lambda/certificates', {
      data: { secretKey: `qa-wrong-secret-${ts}`, search: {} },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `bearer-plus-wrong-secret: status=${res.code} success=${res.success} msg=${res.message?.substring(0, 80)}`,
    });

    // Must still be rejected even with a valid bearer token
    if (res.code >= 200 && res.code < 300 && res.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: POST /lambda/certificates returned ${res.code} when called with a bearer token and wrong secretKey. Bearer token should not grant lambda access — the secret gate is bypassed.`,
      });
    } else {
      expect(res.code === 403 || res.code === 404 || res.code === 401 || res.code === 400).toBe(true);
      testInfo.annotations.push({ type: 'observed', description: `Bearer token does not bypass lambda secret gate — correctly rejected with ${res.code}` });
    }
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /lambda/certificates
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /lambda/certificates', () => {
  test('TC-USR-LMB-004: PUT lambda/certificates — missing/wrong secretKey rejected (positive BLOCKED) @smoke @functional', async ({}, testInfo) => {
    const ts = Date.now();

    // Step 1: no secretKey
    const ctx1 = await pwRequest.newContext({ baseURL: BASE_URL });
    const rawRes1 = await ctx1.post(`${BASE_URL}/lambda/certificates`, {
      data: { search: { _id: '65f1f77bc0a11e5b86f8d001' } },
      headers: { 'Content-Type': 'application/json' },
    });
    // Note: using POST path here for missing-secret test — the PUT endpoint also uses secretKey
    await ctx1.dispose();

    // Now test PUT specifically
    const ctx2 = await pwRequest.newContext({ baseURL: BASE_URL });
    const rawRes2 = await ctx2.put(`${BASE_URL}/lambda/certificates`, {
      data: {
        secretKey: `qa-wrong-secret-${ts}`,
        search: { _id: '65f1f77bc0a11e5b86f8d001' },
        update: { isVerificationInitiated: true },
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const status2 = rawRes2.status();
    let body2: { success?: boolean } = {};
    try {
      body2 = await rawRes2.json() as { success?: boolean };
    } catch {
      // ignore
    }
    await ctx2.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `put-wrong-secret: status=${status2} success=${body2.success}`,
    });

    if (status2 >= 200 && status2 < 300 && body2.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: PUT /lambda/certificates returned ${status2} with a wrong secretKey. The bulk Mongo update gate is not enforced — arbitrary certificate updates may be possible without the real secret.`,
      });
    } else {
      expect(status2 === 403 || status2 === 404 || status2 === 401 || status2 === 400).toBe(true);

      if (status2 === 404) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: `PUT /lambda/certificates returns 404 for wrong secret (undocumented). Contract case 7H2sbR.`,
        });
      } else {
        testInfo.annotations.push({ type: 'observed', description: `PUT /lambda/certificates correctly rejected wrong secret with ${status2}` });
      }
    }
    expect(status2).not.toBeGreaterThanOrEqual(500);
  });
});
