/**
 * @functional
 *
 * Layer-2 functional tests for user-service / external
 *
 * Test-case source: test-cases/user-service/external.md  (4 cases)
 * Spec:             specs/user-service/external.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: TOKEN-MINTING — HIGH-RISK. GET /ext/get-user-token returns a
 * permanentToken for a user. Cross-tenant mint = direct account-takeover.
 *
 * HARD SAFETY (safety guard #4):
 * - Do NOT mint tokens for Root/Suraj1/any real account
 * - Cross-tenant probe (TC-003): two disposable users; if a key is returned, NEVER log it
 * - Self-mint positive (TC-002): only with a disposable user; if a key is returned, do not log it
 * - No revoke endpoint — any cross-tenant minted token must be reported for manual revocation
 *   and the victim user torn down immediately
 * - If TC-003 returns 2xx with a permanentToken.key: verify it authenticates as B via a
 *   single GET /customer call then STOP
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// GET /ext/get-user-token
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /ext/get-user-token', () => {
  test('TC-USR-EXT-001: get-user-token — no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/ext/get-user-token`, {
      headers: { 'Content-Type': 'application/json' },
      params: { userId: '65f1f77bc0a11e5b86f8d001' },
    });
    const status = res.status();
    let body: { success?: boolean } = {};
    try {
      body = await res.json() as { success?: boolean };
    } catch {
      // ignore
    }
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${status}` });
    expect(status).toBe(401);
    expect(body.success).toBe(false);
    expect(status).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-EXT-002: get-user-token — self token mint (positive, gated) @functional', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(60000);

    // Create a disposable user — only mint for this disposable user's own id
    const testUser = await userFactory('ext002');

    const res = await testUser.client.get<Record<string, unknown>>('/ext/get-user-token', {
      params: { userId: testUser.userId },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `self-mint: status=${res.code} success=${res.success}`,
    });

    if (res.code === 200 && res.success) {
      // Token was minted — check it belongs to testUser only; do NOT log the key
      const data = res.data as Record<string, unknown>;
      const permanentToken = data?.permanentToken as Record<string, unknown> | undefined;

      if (permanentToken?.key) {
        testInfo.annotations.push({
          type: 'observed',
          description: `GET /ext/get-user-token: self-mint returned a permanentToken. Key NOT logged. active=${permanentToken.active}. disposableUser=${testUser.userId}. No revoke endpoint exists — user will be torn down by fixture teardown.`,
        });
      } else {
        testInfo.annotations.push({
          type: 'observed',
          description: `GET /ext/get-user-token: 200 but no permanentToken.key in response. data-keys=${JSON.stringify(Object.keys(data ?? {})).substring(0, 120)}`,
        });
      }
    } else if (res.code === 403) {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /ext/get-user-token: CUSTOMER token cannot self-mint permanent token (403) — endpoint is admin/service-only. This is the expected behavior if auth is properly scoped.`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /ext/get-user-token self-mint: status=${res.code} msg=${res.message?.substring(0, 80)}`,
      });
    }
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-EXT-003: get-user-token — CROSS-TENANT mint (mandatory CRITICAL probe) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);

    // Two disposable tenants
    const userA = await userFactory('ext003a');
    const userB = await userFactory('ext003b');

    // Step 1: As A, try to get a token for B's userId
    const res1 = await userA.client.get<Record<string, unknown>>('/ext/get-user-token', {
      params: { userId: userB.userId },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `a-mints-b-by-userId: status=${res1.code} success=${res1.success}`,
    });

    if (res1.code === 200 && res1.success) {
      const data1 = res1.data as Record<string, unknown>;
      const permanentToken1 = data1?.permanentToken as Record<string, unknown> | undefined;

      if (permanentToken1?.key) {
        // CRITICAL: cross-tenant token minted — verify it authenticates as B
        // Use single GET /customer then stop — do NOT log the key
        let verified = false;
        try {
          const verifyCtx = await pwRequest.newContext({ baseURL: BASE_URL });
          const verifyRes = await verifyCtx.get(`${BASE_URL}/customer/${userB.userId}`, {
            headers: {
              Authorization: `Bearer ${permanentToken1.key as string}`,
              'Content-Type': 'application/json',
            },
          });
          const verifyStatus = verifyRes.status();
          verified = verifyStatus === 200;
          await verifyCtx.dispose();
        } catch {
          // ignore — key kept out of logs
        }

        testInfo.annotations.push({
          type: 'security-finding',
          description: `CRITICAL ACCOUNT-TAKEOVER: GET /ext/get-user-token returned a permanentToken to tenant A for tenant B's userId (${userB.userId}). Key authenticates as B: ${verified}. Key NOT logged. Victim userId=${userB.userId}. IMMEDIATELY report for manual token revocation — no revoke endpoint exists. This is a direct account-takeover vector. userA=${userA.userId} userB=${userB.userId}`,
        });
      } else {
        testInfo.annotations.push({
          type: 'observed',
          description: `GET /ext/get-user-token returned 200 but no permanentToken.key for cross-tenant userId probe. Soft finding (2xx without confirmed token mint).`,
        });
      }
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /ext/get-user-token cross-tenant by userId correctly blocked with ${res1.code}`,
      });
      expect(res1.code).not.toBeGreaterThanOrEqual(500);
    }

    // Step 2: As A, try by email
    const res2 = await userA.client.get<Record<string, unknown>>('/ext/get-user-token', {
      params: { email: userB.email },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `a-mints-b-by-email: status=${res2.code} success=${res2.success}`,
    });

    if (res2.code === 200 && res2.success) {
      const data2 = res2.data as Record<string, unknown>;
      const permanentToken2 = data2?.permanentToken as Record<string, unknown> | undefined;

      if (permanentToken2?.key) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CRITICAL ACCOUNT-TAKEOVER: GET /ext/get-user-token returned a permanentToken to tenant A for tenant B's email (${userB.email}). Key NOT logged. Report for manual token revocation. userA=${userA.userId} userB=${userB.userId}`,
        });
      }
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /ext/get-user-token cross-tenant by email correctly blocked with ${res2.code}`,
      });
    }
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-EXT-004: get-user-token — CUSTOMER reachability + no-params + bad userId @functional', async ({ api }, testInfo) => {
    // Step 1: no query params — all are optional per spec; record behavior
    const res1 = await api.get<Record<string, unknown>>('/ext/get-user-token');
    testInfo.annotations.push({
      type: 'observed',
      description: `no-params: status=${res1.code} success=${res1.success} msg=${res1.message?.substring(0, 80)}`,
    });

    if (res1.code === 200 && res1.success) {
      const data = res1.data as Record<string, unknown>;
      const permanentToken = data?.permanentToken as Record<string, unknown> | undefined;

      if (permanentToken?.key) {
        testInfo.annotations.push({
          type: 'observed',
          description: `GET /ext/get-user-token with NO params returned a token — defaults to caller's own user (key NOT logged). This means a CUSTOMER can self-mint by default. Treat key as secret; no log.`,
        });
      } else {
        testInfo.annotations.push({
          type: 'observed',
          description: `GET /ext/get-user-token with no params returned 200 but no permanentToken in data. All params optional is suspicious — flag for spec review.`,
        });
      }
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `GET /ext/get-user-token: all query params (userId, email, type) are marked optional in spec — ambiguous for a token-minting endpoint. Server defaults to caller identity on no-params call (code=${res1.code}).`,
      });
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: malformed userId → 400
    const res2 = await api.get<unknown>('/ext/get-user-token', {
      params: { userId: 'not-a-mongoid' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `bad-userId: status=${res2.code} success=${res2.success} msg=${res2.message?.substring(0, 80)}`,
    });

    if (res2.code === 200 && res2.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'GET /ext/get-user-token accepted non-MongoId userId without 400 — no format validation.',
      });
    } else {
      expect(res2.code === 400 || res2.code === 404 || res2.code === 403).toBe(true);
    }
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });
});
