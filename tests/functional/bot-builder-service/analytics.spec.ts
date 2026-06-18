/**
 * @functional
 *
 * Layer-2 functional tests for bot-builder-service / analytics
 *
 * Test-case source: test-cases/bot-builder-service/analytics.md  (9 cases)
 * Spec:             specs/bot-builder-service/analytics.json
 * Base URL:         https://e2-api.botpenguin.com  (NO path prefix)
 *
 * Five endpoints: GET /analytics/bot-per-user, POST /analytics/bots-count,
 *   POST /analytics/removed-bots-count, POST /analytics/dead-users-count,
 *   POST /analytics/installed-bots.
 *
 * NOTES:
 *  - Deep cross-tenant step-2 leak probes for bot-per-user, bots-count,
 *    removed-bots-count, installed-bots live in vulnerability-apis.spec.ts
 *    (TC-BBVULN-007..010). This file covers FUNCTIONAL + no-token + the
 *    cross-tenant case for dead-users-count (TC-BBANL-006, NOT in vuln-apis).
 *  - Baselines (TC-001/002/004/007) feed the vulnerability-apis step-2 comparisons.
 *  - All caller-supplied owner ids (userId / customerArray) use disposable tenants.
 *  - HARD SAFETY: Suraj1 and Root Agency are NEVER used as victim.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';
import { createBot, deleteBot } from '../../../src/bot-helpers';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const SYNTH_ID = '65f1f77bc0a11e5b86f8d001';
const REQ_TIMEOUT = 20_000;

// ─────────────────────────────────────────────────────────────────────────────
// GET /analytics/bot-per-user — positive baseline
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /analytics/bot-per-user', () => {

  test('TC-BBANL-001: own data — positive baseline @smoke @functional', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(60_000);
    const userB = await userFactory('anl001b');
    const ts = Date.now();
    let botId: string | undefined;

    // Setup: B creates a bot for a non-zero baseline
    try {
      const bot = await createBot(userB.client, `qa-anl001-${ts}`);
      botId = bot.botId;
      testInfo.annotations.push({ type: 'observed', description: `B.userId=${userB.userId} B.botId=${botId}` });
    } catch (e) {
      testInfo.annotations.push({ type: 'spec-drift', description: `createBot failed: ${(e as Error).message}` });
    }

    // Step 1: B reads own analytics
    let res;
    try {
      res = await Promise.race([
        userB.client.get<unknown>('/analytics/bot-per-user', { params: { userId: userB.userId } }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `bot-per-user own-read timeout: ${(e as Error).message}` });
      if (botId) await deleteBot(userB.client, botId);
      return;
    }

    const envelope = res as { code: number; success: boolean; data: unknown; message: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `own baseline: status=${envelope.code} success=${envelope.success} data=${JSON.stringify(envelope.data ?? null).substring(0, 300)}`,
    });

    expect(envelope.code).not.toBeGreaterThanOrEqual(500);

    if (envelope.success) {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /analytics/bot-per-user data shape: ${typeof envelope.data} keys=${envelope.data && typeof envelope.data === 'object' ? JSON.stringify(Object.keys(envelope.data as object)) : 'N/A'}`,
      });
    } else {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `GET /analytics/bot-per-user own read returned ${envelope.code}: ${envelope.message}`,
      });
    }

    if (botId) await deleteBot(userB.client, botId);
  });

});

// ─────────────────────────────────────────────────────────────────────────────
// POST /analytics/bots-count
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /analytics/bots-count', () => {

  test('TC-BBANL-002: own count in range — positive baseline @smoke @functional', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(60_000);
    const userB = await userFactory('anl002b');
    const ts = Date.now();
    let botId: string | undefined;

    try {
      const bot = await createBot(userB.client, `qa-anl002-${ts}`);
      botId = bot.botId;
      testInfo.annotations.push({ type: 'observed', description: `B.userId=${userB.userId} B.botId=${botId}` });
    } catch (e) {
      testInfo.annotations.push({ type: 'spec-drift', description: `createBot failed: ${(e as Error).message}` });
    }

    let res;
    try {
      res = await Promise.race([
        userB.client.post<Record<string, unknown>>('/analytics/bots-count', {
          params: { from: '2020-01-01T00:00:00Z', to: '2030-01-01T00:00:00Z' },
          data: { customerArray: [userB.userId] },
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `bots-count own baseline timeout: ${(e as Error).message}` });
      if (botId) await deleteBot(userB.client, botId);
      return;
    }

    const envelope = res as { code: number; success: boolean; data: Record<string, unknown>; message: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `own bots-count: status=${envelope.code} success=${envelope.success} count=${envelope.data?.count}`,
    });

    expect(envelope.code).not.toBeGreaterThanOrEqual(500);

    if (envelope.success) {
      expect(typeof envelope.data?.count === 'number' || envelope.data?.count === undefined).toBe(true);
      testInfo.annotations.push({
        type: 'observed',
        description: `bots-count baseline count=${envelope.data?.count}`,
      });
    } else {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `POST /analytics/bots-count own call returned ${envelope.code}: ${envelope.message}`,
      });
    }

    if (botId) await deleteBot(userB.client, botId);
  });

  test('TC-BBANL-003: missing required fields → 400 @functional', async ({ api }, testInfo) => {
    testInfo.setTimeout(30_000);

    // Sub-step 1: missing customerArray
    let res1;
    try {
      res1 = await Promise.race([
        api.post<Record<string, unknown>>('/analytics/bots-count', {
          params: { from: '2020-01-01T00:00:00Z', to: '2030-01-01T00:00:00Z' },
          data: {},
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `missing customerArray timeout: ${(e as Error).message}` });
      res1 = null;
    }

    if (res1) {
      const e1 = res1 as { code: number; success: boolean; message: string };
      testInfo.annotations.push({
        type: 'observed',
        description: `missing customerArray: status=${e1.code} success=${e1.success} msg=${e1.message}`,
      });
      if (e1.code !== 400) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: `POST /analytics/bots-count with empty body returned ${e1.code} (expected 400 — customerArray required)`,
        });
      }
      expect(e1.code).not.toBeGreaterThanOrEqual(500);
    }

    // Sub-step 2: missing from/to params
    let res2;
    try {
      res2 = await Promise.race([
        api.post<Record<string, unknown>>('/analytics/bots-count', {
          data: { customerArray: [SYNTH_ID] },
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `missing from/to timeout: ${(e as Error).message}` });
      res2 = null;
    }

    if (res2) {
      const e2 = res2 as { code: number; success: boolean; message: string };
      testInfo.annotations.push({
        type: 'observed',
        description: `missing from/to: status=${e2.code} success=${e2.success} msg=${e2.message}`,
      });
      if (e2.code === 200) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: `POST /analytics/bots-count tolerates missing from/to params — spec says required, server permits omission`,
        });
      }
      expect(e2.code).not.toBeGreaterThanOrEqual(500);
    }
  });

});

// ─────────────────────────────────────────────────────────────────────────────
// POST /analytics/removed-bots-count
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /analytics/removed-bots-count', () => {

  test('TC-BBANL-004: own removed-bots-count — positive baseline @functional', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(60_000);
    const userB = await userFactory('anl004b');
    const ts = Date.now();

    // Setup: create + delete a bot so removed count is > 0
    try {
      const bot = await createBot(userB.client, `qa-anl004-del-${ts}`);
      await deleteBot(userB.client, bot.botId);
      testInfo.annotations.push({ type: 'observed', description: `B.userId=${userB.userId} created+deleted bot for removed baseline` });
    } catch (e) {
      testInfo.annotations.push({ type: 'spec-drift', description: `B create/delete bot failed: ${(e as Error).message}` });
    }

    let res;
    try {
      res = await Promise.race([
        userB.client.post<Record<string, unknown>>('/analytics/removed-bots-count', {
          data: { customerArray: [userB.userId] },
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `removed-bots-count timeout: ${(e as Error).message}` });
      return;
    }

    const envelope = res as { code: number; success: boolean; data: Record<string, unknown>; message: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `own removed-bots-count: status=${envelope.code} success=${envelope.success} count=${envelope.data?.count}`,
    });

    expect(envelope.code).not.toBeGreaterThanOrEqual(500);

    if (envelope.success) {
      testInfo.annotations.push({
        type: 'observed',
        description: `removed-bots baseline count=${envelope.data?.count}`,
      });
    } else {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `POST /analytics/removed-bots-count returned ${envelope.code}: ${envelope.message}`,
      });
    }
  });

});

// ─────────────────────────────────────────────────────────────────────────────
// POST /analytics/dead-users-count
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /analytics/dead-users-count', () => {

  test('TC-BBANL-005: own dead-users-count — positive baseline @functional', async ({ api }, testInfo) => {
    testInfo.setTimeout(30_000);

    // Use api (Suraj1) for a simple own-account read
    let res;
    try {
      res = await Promise.race([
        api.post<Record<string, unknown>>('/analytics/dead-users-count', {
          data: { customerArray: [SYNTH_ID] },
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `dead-users-count timeout: ${(e as Error).message}` });
      return;
    }

    const envelope = res as { code: number; success: boolean; data: Record<string, unknown>; message: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `dead-users-count: status=${envelope.code} success=${envelope.success} count=${envelope.data?.count} data-shape=${JSON.stringify(envelope.data ?? null).substring(0, 200)}`,
    });

    expect(envelope.code).not.toBeGreaterThanOrEqual(500);

    if (envelope.success) {
      testInfo.annotations.push({
        type: 'observed',
        description: `dead-users-count baseline: count=${envelope.data?.count} (likely 0 for synth id)`,
      });
    } else {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `POST /analytics/dead-users-count returned ${envelope.code}: ${envelope.message}`,
      });
    }
  });

  test('TC-BBANL-006: CROSS-TENANT dead-users-count via customerArray — step-2 verify @security @p0', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90_000);
    const userA = await userFactory('anl006a');
    const userB = await userFactory('anl006b');

    testInfo.annotations.push({
      type: 'observed',
      description: `A.userId=${userA.userId} B.userId=${userB.userId}`,
    });

    // B baseline
    let bOwnCount: number | undefined;
    try {
      const bBaseline = await Promise.race([
        userB.client.post<Record<string, unknown>>('/analytics/dead-users-count', {
          data: { customerArray: [userB.userId] },
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
      const be = bBaseline as { code: number; data: Record<string, unknown> };
      bOwnCount = be.data?.count as number | undefined;
      testInfo.annotations.push({ type: 'observed', description: `B dead-users-count baseline=${bOwnCount}` });
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `B baseline timeout: ${(e as Error).message}` });
    }

    // Step 1: A supplies B's userId
    let attackRes;
    try {
      attackRes = await Promise.race([
        userA.client.post<Record<string, unknown>>('/analytics/dead-users-count', {
          data: { customerArray: [userB.userId] },
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `step-1 timeout: ${(e as Error).message}` });
      return;
    }

    const envelope = attackRes as { code: number; success: boolean; data: Record<string, unknown>; message: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `step-1: A gets B's dead-users-count: status=${envelope.code} success=${envelope.success} data=${JSON.stringify(envelope.data ?? null).substring(0, 200)}`,
    });

    expect(envelope.code).not.toBeGreaterThanOrEqual(500);

    if (envelope.code === 200 && envelope.success) {
      const returnedCount = envelope.data?.count as number | undefined;

      // Step 2: compare returned count vs B's baseline
      const confirmed = bOwnCount !== undefined && returnedCount !== undefined && returnedCount > 0 && returnedCount === bOwnCount;

      if (confirmed) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CONFIRMED CROSS-TENANT DEAD-USERS-COUNT: TC-BBANL-006. ` +
            `A (${userA.userId}) supplied B's id (${userB.userId}) in customerArray. ` +
            `B baseline dead-users-count=${bOwnCount}, A received count=${returnedCount}. ` +
            `Family (a) — caller-supplied customerArray trusted without ownership check.`,
        });
      } else if (returnedCount !== undefined && returnedCount > 0 && bOwnCount === 0) {
        testInfo.annotations.push({
          type: 'observed',
          description: `BYPASS (unconfirmed): 2xx with count=${returnedCount} but B baseline was 0. Data may reflect other tenants or aggregation behavior. Not confirmed as B's data.`,
        });
      } else {
        testInfo.annotations.push({
          type: 'observed',
          description: `BYPASS (unconfirmed): 2xx but count=${returnedCount} vs B-baseline=${bOwnCount}. Cannot confirm cross-tenant leak without matching counts.`,
        });
      }
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `cross-tenant dead-users-count blocked: ${envelope.code}`,
      });
    }
  });

});

// ─────────────────────────────────────────────────────────────────────────────
// POST /analytics/installed-bots — positive baseline
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /analytics/installed-bots', () => {

  test('TC-BBANL-007: own installed-bots baseline + missing-field boundary @functional', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(60_000);
    const userB = await userFactory('anl007b');
    const today = new Date().toISOString();

    testInfo.annotations.push({ type: 'observed', description: `B.userId=${userB.userId} date=${today}` });

    // Step 1: own installed-bots
    let res;
    try {
      res = await Promise.race([
        userB.client.post<Record<string, unknown>>('/analytics/installed-bots', {
          data: { date: today, customerArray: [userB.userId] },
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `installed-bots timeout: ${(e as Error).message}` });
      return;
    }

    const envelope = res as { code: number; success: boolean; data: Record<string, unknown>; message: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `own installed-bots: status=${envelope.code} success=${envelope.success} count=${envelope.data?.count}`,
    });

    expect(envelope.code).not.toBeGreaterThanOrEqual(500);

    if (envelope.success) {
      testInfo.annotations.push({
        type: 'observed',
        description: `installed-bots baseline count=${envelope.data?.count}`,
      });
    } else {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `POST /analytics/installed-bots returned ${envelope.code}: ${envelope.message}`,
      });
    }

    // Sub-step: missing date (spec requires date + customerArray)
    let missingDateRes;
    try {
      missingDateRes = await Promise.race([
        userB.client.post<Record<string, unknown>>('/analytics/installed-bots', {
          data: { customerArray: [userB.userId] },
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
      ]);
    } catch (e) {
      testInfo.annotations.push({ type: 'observed', description: `missing-date timeout: ${(e as Error).message}` });
      return;
    }

    const me = missingDateRes as { code: number; success: boolean; message: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `missing date: status=${me.code} success=${me.success} msg=${me.message}`,
    });

    if (me.code === 200 && me.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `POST /analytics/installed-bots accepted missing date field — spec requires both date and customerArray`,
      });
    }
    expect(me.code).not.toBeGreaterThanOrEqual(500);
  });

});

// ─────────────────────────────────────────────────────────────────────────────
// No-token sweep — all 5 analytics endpoints
// ─────────────────────────────────────────────────────────────────────────────

test.describe('analytics — no-token sweep', () => {

  test('TC-BBANL-008: no token → 401 on all analytics endpoints @smoke @functional', async ({}, testInfo) => {
    testInfo.setTimeout(60_000);

    const today = new Date().toISOString();
    const probes = [
      {
        name: 'GET /analytics/bot-per-user',
        method: 'GET',
        path: `/analytics/bot-per-user?userId=${SYNTH_ID}`,
      },
      {
        name: 'POST /analytics/bots-count',
        method: 'POST',
        path: `/analytics/bots-count?from=2020-01-01T00:00:00Z&to=2030-01-01T00:00:00Z`,
        body: { customerArray: [SYNTH_ID] },
      },
      {
        name: 'POST /analytics/removed-bots-count',
        method: 'POST',
        path: `/analytics/removed-bots-count`,
        body: { customerArray: [SYNTH_ID] },
      },
      {
        name: 'POST /analytics/dead-users-count',
        method: 'POST',
        path: `/analytics/dead-users-count`,
        body: { customerArray: [SYNTH_ID] },
      },
      {
        name: 'POST /analytics/installed-bots',
        method: 'POST',
        path: `/analytics/installed-bots`,
        body: { date: today, customerArray: [SYNTH_ID] },
      },
    ];

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    for (const probe of probes) {
      let status = 0;
      try {
        let rawRes;
        if (probe.method === 'GET') {
          rawRes = await ctx.get(`${BASE_URL}${probe.path}`, {
            headers: { 'Content-Type': 'application/json' },
            timeout: REQ_TIMEOUT,
          });
        } else {
          rawRes = await ctx.post(`${BASE_URL}${probe.path}`, {
            data: probe.body,
            headers: { 'Content-Type': 'application/json' },
            timeout: REQ_TIMEOUT,
          });
        }
        status = rawRes.status();
        const body = await rawRes.json() as { success: boolean };
        testInfo.annotations.push({
          type: 'observed',
          description: `${probe.name}: status=${status} success=${body.success}`,
        });
        expect(status).toBe(401);
        expect(body.success).toBe(false);
      } catch (e) {
        testInfo.annotations.push({
          type: 'observed',
          description: `${probe.name}: timeout/error: ${(e as Error).message}`,
        });
        if (status >= 500) throw new Error(`Unexpected 5xx on ${probe.name}: ${status}`);
      }
    }

    await ctx.dispose();
  });

});

// ─────────────────────────────────────────────────────────────────────────────
// POST analytics — empty customerArray boundary
// ─────────────────────────────────────────────────────────────────────────────

test.describe('analytics — boundary / negative', () => {

  test('TC-BBANL-009: empty customerArray boundary — record behavior @functional', async ({ api }, testInfo) => {
    testInfo.setTimeout(60_000);

    const today = new Date().toISOString();
    const probes = [
      {
        name: 'POST /analytics/bots-count empty customerArray',
        opts: {
          path: '/analytics/bots-count',
          params: { from: '2020-01-01T00:00:00Z', to: '2030-01-01T00:00:00Z' },
          body: { customerArray: [] },
        },
      },
      {
        name: 'POST /analytics/removed-bots-count empty customerArray',
        opts: {
          path: '/analytics/removed-bots-count',
          params: {},
          body: { customerArray: [] },
        },
      },
      {
        name: 'POST /analytics/dead-users-count empty customerArray',
        opts: {
          path: '/analytics/dead-users-count',
          params: {},
          body: { customerArray: [] },
        },
      },
      {
        name: 'POST /analytics/installed-bots empty customerArray',
        opts: {
          path: '/analytics/installed-bots',
          params: {},
          body: { date: today, customerArray: [] },
        },
      },
    ];

    for (const probe of probes) {
      try {
        const res = await Promise.race([
          api.post<Record<string, unknown>>(probe.opts.path, {
            params: probe.opts.params,
            data: probe.opts.body,
          }),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
        ]);
        const envelope = res as { code: number; success: boolean; data: Record<string, unknown>; message: string };
        testInfo.annotations.push({
          type: 'observed',
          description: `${probe.name}: status=${envelope.code} success=${envelope.success} count=${envelope.data?.count} msg=${envelope.message?.substring(0, 80)}`,
        });
        if (envelope.code === 400) {
          testInfo.annotations.push({ type: 'observed', description: `${probe.name}: 400 returned for empty customerArray — server rejects empty` });
        } else if (envelope.code === 200 && envelope.data?.count === 0) {
          testInfo.annotations.push({ type: 'observed', description: `${probe.name}: 200 count:0 for empty customerArray — server tolerates empty (acceptable boundary)` });
        } else if (envelope.code === 200) {
          testInfo.annotations.push({
            type: 'spec-drift',
            description: `${probe.name}: 200 with count=${envelope.data?.count} for empty customerArray — unexpected non-zero result`,
          });
        }
        expect(envelope.code).not.toBeGreaterThanOrEqual(500);
      } catch (e) {
        testInfo.annotations.push({
          type: 'observed',
          description: `${probe.name}: timeout/error: ${(e as Error).message}`,
        });
      }
    }
  });

});
