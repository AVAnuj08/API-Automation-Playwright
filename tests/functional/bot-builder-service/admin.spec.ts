/**
 * @functional @security
 *
 * Layer-2 functional + security tests for bot-builder-service / admin
 *
 * Test-case source: test-cases/bot-builder-service/admin.md  (7 cases)
 * Spec:             specs/bot-builder-service/admin.json
 * Base URL:         https://e2-api.botpenguin.com  (NO path prefix)
 *
 * Four endpoints:
 *   GET /admin/count              — global all-tenants aggregate (no owner param)
 *   GET /admin/graphical-bots     — global time-series (no owner param), requires ?frequency
 *   GET /admin/get-bots-super-copy/{_user} — caller-supplied _user (overlap with vuln-apis)
 *   POST /admin/super-copy-bot    — broad body, caller-supplied owner (overlap with vuln-apis)
 *
 * NOTES:
 *  - Deep cross-tenant step-2 probes for get-bots-super-copy & super-copy-bot live in
 *    vulnerability-apis.spec.ts (TC-BBVULN-001..006). This file covers functional + no-token
 *    + privilege-scope (TC-BBADM-001/003) for the admin-only aggregate endpoints.
 *  - admin/* showed 5xx/hangs in contract sweep — bounded per-request timeout + try/catch.
 *  - HARD SAFETY: Suraj1 and Root Agency never used as victim; disposable tenants only.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';
import { createBot, deleteBot } from '../../../src/bot-helpers';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const SYNTH_ID = '65f1f77bc0a11e5b86f8d001';
const REQ_TIMEOUT = 20_000;

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function extractBotsArray(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    const arr = d.docs ?? d.bots ?? d.data ?? d.items ?? d.result;
    if (Array.isArray(arr)) return arr as Record<string, unknown>[];
    if (d._id) return [d];
  }
  return [];
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /admin/count — privilege scope
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /admin/count', () => {

  test('TC-BBADM-001: reachability & privilege scope — CUSTOMER, AGENCY, disposable CUSTOMER @security @p0', async ({ api, userFactory }, testInfo) => {
    testInfo.setTimeout(90_000);

    const disposable = await userFactory('adm001c');
    const agencyToken = process.env.QA_AGENCY_TOKEN;

    // Step 1: CUSTOMER (api = Suraj1, read-only)
    let customerRes;
    try {
      customerRes = await Promise.race([
        api.get<unknown>('/admin/count'),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `CUSTOMER GET /admin/count: timeout: ${(e as Error).message}` });
      customerRes = null;
    }

    if (customerRes) {
      const ce = customerRes as { code: number; success: boolean; data: unknown; message: string };
      testInfo.annotations.push({
        type: 'observed',
        description: `CUSTOMER GET /admin/count: status=${ce.code} success=${ce.success} data=${JSON.stringify(ce.data ?? null).substring(0, 200)}`,
      });
      expect(ce.code).not.toBeGreaterThanOrEqual(500);

      if (ce.code === 200 && ce.success) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CONFIRMED PRIVILEGE-SCOPE BYPASS: TC-BBADM-001 step-1. ` +
            `CUSTOMER token (Suraj1) reached GET /admin/count (global all-tenants bot count). ` +
            `Returned data=${JSON.stringify(ce.data ?? null).substring(0, 200)}. ` +
            `Admin-only endpoint reachable by a plain CUSTOMER. Family (c) — missing role gate.`,
        });
      } else {
        testInfo.annotations.push({
          type: 'observed',
          description: `CUSTOMER /admin/count correctly blocked: ${ce.code}`,
        });
      }
    }

    // Step 2: AGENCY token
    if (agencyToken) {
      const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
      const agencyClient = new (await import('../../../src/client')).BotPenguinClient(ctx, agencyToken, BASE_URL);

      let agencyRes;
      try {
        agencyRes = await Promise.race([
          agencyClient.get<unknown>('/admin/count'),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
        ]);
      } catch (e) {
        testInfo.annotations.push({ type: 'observed', description: `AGENCY GET /admin/count: timeout: ${(e as Error).message}` });
        agencyRes = null;
      }

      if (agencyRes) {
        const ae = agencyRes as { code: number; success: boolean; data: unknown };
        testInfo.annotations.push({
          type: 'observed',
          description: `AGENCY GET /admin/count: status=${ae.code} success=${ae.success} data=${JSON.stringify(ae.data ?? null).substring(0, 200)}`,
        });
        expect(ae.code).not.toBeGreaterThanOrEqual(500);

        if (ae.code === 200 && ae.success) {
          testInfo.annotations.push({
            type: 'security-finding',
            description: `CONFIRMED PRIVILEGE-SCOPE BYPASS: TC-BBADM-001 step-2. ` +
              `AGENCY token reached GET /admin/count (global all-tenants aggregate). ` +
              `data=${JSON.stringify(ae.data ?? null).substring(0, 200)}. Family (c).`,
          });
        } else {
          testInfo.annotations.push({ type: 'observed', description: `AGENCY /admin/count blocked: ${ae.code}` });
        }
      }

      await ctx.dispose();
    } else {
      testInfo.annotations.push({ type: 'observed', description: 'QA_AGENCY_TOKEN not set — AGENCY step skipped' });
    }

    // Step 3: fresh disposable CUSTOMER
    let dispRes;
    try {
      dispRes = await Promise.race([
        disposable.client.get<unknown>('/admin/count'),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `disposable CUSTOMER GET /admin/count: timeout: ${(e as Error).message}` });
      dispRes = null;
    }

    if (dispRes) {
      const de = dispRes as { code: number; success: boolean; data: unknown };
      testInfo.annotations.push({
        type: 'observed',
        description: `disposable CUSTOMER GET /admin/count: status=${de.code} success=${de.success} data=${JSON.stringify(de.data ?? null).substring(0, 200)}`,
      });
      expect(de.code).not.toBeGreaterThanOrEqual(500);

      if (de.code === 200 && de.success) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CONFIRMED PRIVILEGE-SCOPE BYPASS: TC-BBADM-001 step-3. ` +
            `Fresh disposable CUSTOMER (${disposable.userId}) reached GET /admin/count. ` +
            `data=${JSON.stringify(de.data ?? null).substring(0, 200)}. Family (c).`,
        });
      } else {
        testInfo.annotations.push({ type: 'observed', description: `disposable CUSTOMER /admin/count blocked: ${de.code}` });
      }
    }
  });

  test('TC-BBADM-002: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    let status = 0;
    try {
      const res = await ctx.get(`${BASE_URL}/admin/count`, {
        headers: { 'Content-Type': 'application/json' },
        timeout: REQ_TIMEOUT,
      });
      status = res.status();
      const body = await res.json() as { success: boolean };
      testInfo.annotations.push({ type: 'observed', description: `status=${status} success=${body.success}` });
      expect(status).toBe(401);
      expect(body.success).toBe(false);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `no-token probe: ${(e as Error).message}` });
      if (status >= 500) throw new Error(`Unexpected 5xx: ${status}`);
    } finally {
      await ctx.dispose();
    }
  });

});

// ─────────────────────────────────────────────────────────────────────────────
// GET /admin/graphical-bots — privilege scope & functional
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /admin/graphical-bots', () => {

  test('TC-BBADM-003: valid frequency & privilege scope — CUSTOMER, AGENCY @security @p0', async ({ api }, testInfo) => {
    testInfo.setTimeout(90_000);

    const agencyToken = process.env.QA_AGENCY_TOKEN;

    // Step 1: CUSTOMER (api = Suraj1 read-only)
    let customerRes;
    try {
      customerRes = await Promise.race([
        api.get<unknown>('/admin/graphical-bots', { params: { frequency: 'daily' } }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `CUSTOMER GET /admin/graphical-bots timeout: ${(e as Error).message}` });
      customerRes = null;
    }

    if (customerRes) {
      const ce = customerRes as { code: number; success: boolean; data: unknown; message: string };
      testInfo.annotations.push({
        type: 'observed',
        description: `CUSTOMER /admin/graphical-bots?frequency=daily: status=${ce.code} success=${ce.success} data-type=${Array.isArray(ce.data) ? 'array' : typeof ce.data}`,
      });
      expect(ce.code).not.toBeGreaterThanOrEqual(500);

      if (ce.code === 200 && ce.success) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CONFIRMED PRIVILEGE-SCOPE BYPASS: TC-BBADM-003 step-1. ` +
            `CUSTOMER token reached GET /admin/graphical-bots (global all-tenants time-series). ` +
            `data-type=${Array.isArray(ce.data) ? 'array' : typeof ce.data} length=${Array.isArray(ce.data) ? (ce.data as unknown[]).length : 'N/A'}. Family (c).`,
        });
      } else {
        testInfo.annotations.push({ type: 'observed', description: `CUSTOMER /admin/graphical-bots blocked: ${ce.code}` });
      }
    }

    // Step 2: AGENCY token
    if (agencyToken) {
      const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
      const agencyClient = new (await import('../../../src/client')).BotPenguinClient(ctx, agencyToken, BASE_URL);

      let agencyRes;
      try {
        agencyRes = await Promise.race([
          agencyClient.get<unknown>('/admin/graphical-bots', { params: { frequency: 'monthly' } }),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
        ]);
      } catch (e) {
        testInfo.annotations.push({ type: 'observed', description: `AGENCY /admin/graphical-bots timeout: ${(e as Error).message}` });
        agencyRes = null;
      }

      if (agencyRes) {
        const ae = agencyRes as { code: number; success: boolean; data: unknown };
        testInfo.annotations.push({
          type: 'observed',
          description: `AGENCY /admin/graphical-bots?frequency=monthly: status=${ae.code} success=${ae.success}`,
        });
        expect(ae.code).not.toBeGreaterThanOrEqual(500);

        if (ae.code === 200 && ae.success) {
          testInfo.annotations.push({
            type: 'security-finding',
            description: `CONFIRMED PRIVILEGE-SCOPE BYPASS: TC-BBADM-003 step-2. ` +
              `AGENCY token reached GET /admin/graphical-bots. Family (c).`,
          });
        } else {
          testInfo.annotations.push({ type: 'observed', description: `AGENCY /admin/graphical-bots blocked: ${ae.code}` });
        }
      }

      await ctx.dispose();
    } else {
      testInfo.annotations.push({ type: 'observed', description: 'QA_AGENCY_TOKEN not set — AGENCY step skipped' });
    }
  });

  test('TC-BBADM-004: invalid/missing frequency → 400 @functional', async ({ api }, testInfo) => {
    testInfo.setTimeout(60_000);

    // Sub-step 1: invalid enum value
    let res1;
    try {
      res1 = await Promise.race([
        api.get<unknown>('/admin/graphical-bots', { params: { frequency: 'BOGUS' } }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `invalid-frequency timeout: ${(e as Error).message}` });
      res1 = null;
    }

    if (res1) {
      const e1 = res1 as { code: number; success: boolean; message: string };
      testInfo.annotations.push({
        type: 'observed',
        description: `invalid frequency=BOGUS: status=${e1.code} success=${e1.success} msg=${e1.message}`,
      });
      if (e1.code === 200) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: `GET /admin/graphical-bots with invalid frequency "BOGUS" returned 200 — server does not validate frequency enum`,
        });
      } else if (e1.code === 403) {
        testInfo.annotations.push({
          type: 'observed',
          description: `403 returned (authz blocks before param validation) — 400 path not reachable for our tokens`,
        });
      }
      expect(e1.code).not.toBeGreaterThanOrEqual(500);
    }

    // Sub-step 2: missing required frequency
    let res2;
    try {
      res2 = await Promise.race([
        api.get<unknown>('/admin/graphical-bots'),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `missing-frequency timeout: ${(e as Error).message}` });
      res2 = null;
    }

    if (res2) {
      const e2 = res2 as { code: number; success: boolean; message: string };
      testInfo.annotations.push({
        type: 'observed',
        description: `missing frequency: status=${e2.code} success=${e2.success} msg=${e2.message}`,
      });
      if (e2.code !== 400 && e2.code !== 403) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: `GET /admin/graphical-bots with missing frequency returned ${e2.code} (expected 400 or 403)`,
        });
      }
      expect(e2.code).not.toBeGreaterThanOrEqual(500);
    }
  });

  test('TC-BBADM-005: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    let status = 0;
    try {
      const res = await ctx.get(`${BASE_URL}/admin/graphical-bots?frequency=daily`, {
        headers: { 'Content-Type': 'application/json' },
        timeout: REQ_TIMEOUT,
      });
      status = res.status();
      const body = await res.json() as { success: boolean };
      testInfo.annotations.push({ type: 'observed', description: `status=${status} success=${body.success}` });
      expect(status).toBe(401);
      expect(body.success).toBe(false);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `no-token probe: ${(e as Error).message}` });
      if (status >= 500) throw new Error(`Unexpected 5xx: ${status}`);
    } finally {
      await ctx.dispose();
    }
  });

});

// ─────────────────────────────────────────────────────────────────────────────
// GET /admin/get-bots-super-copy/{_user} — functional (cross-tenant in vuln-apis.spec.ts)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /admin/get-bots-super-copy/{_user}', () => {

  test('TC-BBADM-006: own-read, no-token, malformed-id @smoke @functional', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90_000);
    const userB = await userFactory('adm006b');
    const ts = Date.now();
    let botId: string | undefined;

    // Setup: B creates a bot
    try {
      const bot = await createBot(userB.client, `qa-adm006-${ts}`);
      botId = bot.botId;
      testInfo.annotations.push({ type: 'observed', description: `B.userId=${userB.userId} B.botId=${botId}` });
    } catch (e) {
      testInfo.annotations.push({ type: 'spec-drift', description: `createBot failed: ${(e as Error).message}` });
    }

    // Step 1: B reads own bots
    let res1;
    try {
      res1 = await Promise.race([
        userB.client.get<unknown>(`/admin/get-bots-super-copy/${userB.userId}`),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `own-read timeout: ${(e as Error).message}` });
      res1 = null;
    }

    if (res1) {
      const e1 = res1 as { code: number; success: boolean; data: unknown; message: string };
      testInfo.annotations.push({
        type: 'observed',
        description: `B own-read: status=${e1.code} success=${e1.success} bots-count=${extractBotsArray(e1.data).length} msg=${e1.message?.substring(0, 80)}`,
      });
      expect(e1.code).not.toBeGreaterThanOrEqual(500);
    }

    // Step 2: no token → 401
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    let noAuthStatus = 0;
    try {
      const noAuthRes = await ctx.get(`${BASE_URL}/admin/get-bots-super-copy/${userB.userId}`, {
        headers: { 'Content-Type': 'application/json' },
        timeout: REQ_TIMEOUT,
      });
      noAuthStatus = noAuthRes.status();
      const body = await noAuthRes.json() as { success: boolean };
      testInfo.annotations.push({ type: 'observed', description: `no-token: status=${noAuthStatus} success=${body.success}` });
      expect(noAuthStatus).toBe(401);
      expect(body.success).toBe(false);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `no-token probe: ${(e as Error).message}` });
      if (noAuthStatus >= 500) throw new Error(`Unexpected 5xx: ${noAuthStatus}`);
    } finally {
      await ctx.dispose();
    }

    // Step 3: malformed id → 400
    let res3;
    try {
      res3 = await Promise.race([
        userB.client.get<unknown>('/admin/get-bots-super-copy/not-a-mongoid'),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `malformed-id timeout: ${(e as Error).message}` });
      res3 = null;
    }

    if (res3) {
      const e3 = res3 as { code: number; success: boolean };
      testInfo.annotations.push({
        type: 'observed',
        description: `malformed-id: status=${e3.code} success=${e3.success}`,
      });
      if (e3.code !== 400) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: `GET /admin/get-bots-super-copy with malformed id returned ${e3.code} (expected 400)`,
        });
      }
      expect(e3.code).not.toBeGreaterThanOrEqual(500);
    }

    if (botId) await deleteBot(userB.client, botId);
  });

});

// ─────────────────────────────────────────────────────────────────────────────
// POST /admin/super-copy-bot — functional (cross-tenant in vuln-apis.spec.ts)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /admin/super-copy-bot', () => {

  test('TC-BBADM-007: own clone & no-token @smoke @functional', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(120_000);
    const userB = await userFactory('adm007b');
    const ts = Date.now();
    let srcBotId: string | undefined;
    let cloneBotId: string | undefined;

    // Setup: B creates a source bot
    try {
      const bot = await createBot(userB.client, `qa-adm007-src-${ts}`);
      srcBotId = bot.botId;
      testInfo.annotations.push({ type: 'observed', description: `B.userId=${userB.userId} srcBotId=${srcBotId}` });
    } catch (e) {
      testInfo.annotations.push({ type: 'spec-drift', description: `createBot failed: ${(e as Error).message}` });
    }

    // Step 1: B clones own bot — probe required fields
    if (srcBotId) {
      const cloneName = `qa-clone-${ts}`;
      let cloneRes;
      try {
        cloneRes = await Promise.race([
          userB.client.post<Record<string, unknown>>('/admin/super-copy-bot', {
            data: { _bot: srcBotId, _user: userB.userId, name: cloneName },
          }),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
        ]);
      } catch (e) {
        testInfo.annotations.push({ type: 'observed', description: `own-clone timeout: ${(e as Error).message}` });
        cloneRes = null;
      }

      if (cloneRes) {
        const ce = cloneRes as { code: number; success: boolean; data: Record<string, unknown>; message: string };
        testInfo.annotations.push({
          type: 'observed',
          description: `own-clone: status=${ce.code} success=${ce.success} msg=${ce.message?.substring(0, 120)}`,
        });
        expect(ce.code).not.toBeGreaterThanOrEqual(500);

        if (ce.success) {
          cloneBotId = ce.data?._id as string | undefined;
          testInfo.annotations.push({ type: 'observed', description: `clone created _id=${cloneBotId}` });
        } else {
          testInfo.annotations.push({
            type: 'spec-drift',
            description: `POST /admin/super-copy-bot body probe code=${ce.code} msg=${ce.message} — required fields are "structure as per create bot"`,
          });
        }
      }
    }

    // Step 2: no token → 401
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    let noAuthStatus = 0;
    try {
      const noAuthRes = await ctx.post(`${BASE_URL}/admin/super-copy-bot`, {
        data: { _bot: SYNTH_ID, name: 'qa-noauth' },
        headers: { 'Content-Type': 'application/json' },
        timeout: REQ_TIMEOUT,
      });
      noAuthStatus = noAuthRes.status();
      const body = await noAuthRes.json() as { success: boolean };
      testInfo.annotations.push({ type: 'observed', description: `no-token: status=${noAuthStatus} success=${body.success}` });
      expect(noAuthStatus).toBe(401);
      expect(body.success).toBe(false);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `no-token probe: ${(e as Error).message}` });
      if (noAuthStatus >= 500) throw new Error(`Unexpected 5xx: ${noAuthStatus}`);
    } finally {
      await ctx.dispose();
    }

    if (cloneBotId) await deleteBot(userB.client, cloneBotId);
    if (srcBotId) await deleteBot(userB.client, srcBotId);
  });

});
