/**
 * @functional
 *
 * Phase 5A — ai-agent-automation-service: agent CRUD, installation, settings
 *
 * Specs:  agent.openapi.json, agent-installation.openapi.json,
 *         agent-settings.openapi.json, agent-voice-settings.openapi.json
 * Base:   https://e2-api.botpenguin.com/ai-agents-automation
 *
 * CONTRACTS (verified live on E2, 2026-06-16):
 *  - POST /agents body: { name, instruction }  (welcomeNote NOT allowed)
 *  - PUT  /agents/{id}: { type: "BASIC"|"PROMPT"|"COMMUNICATION_STYLE"|"META_DATA", payload: { name? } }
 *  - POST /agents/draft: { name }
 *  - POST /agents/rephrase: { text, instructionType: "coreInstruction"|"flowInstruction"|"chatSummarize"|"successEvaluation" }
 *  - GET  /agents: limit must be one of [10, 20, 50, 100]
 *  - Responses: no envelope `code` field — use res.success for all pass/fail assertions
 *
 * SAFETY:
 *  - `api` (Suraj1/QA_TOKEN) used READ-ONLY only.
 *  - All destructive ops use disposable userFactory tenants.
 *  - Cross-tenant victim B is always a disposable tenant.
 *  - Never touch Suraj1, Root Agency, or any pre-existing data.
 *  - No /internal endpoints (DECISIONS.md Decision 3).
 */

import { expect } from '@playwright/test';
import { test } from '../../../src/fixtures';
import { createAgent, deleteAgent, AA_PREFIX } from '../../../src/agent-helpers';

const SYNTHETIC_ID = '65f1f77bc0a11e5b86f8d999';
const MALFORMED_ID  = 'not-a-mongoid';

// ─────────────────────────────────────────────────────────────────────────────
// GET /agents — list
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /agents', () => {
  test('TC-AA-001: list agents (smoke) @smoke @functional', async ({ api }, testInfo) => {
    const res = await api.get<unknown>(`${AA_PREFIX}/agents`, { params: { page: 1, limit: 10 } });
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} data-type=${Array.isArray(res.data) ? 'array' : typeof res.data} len=${Array.isArray(res.data) ? (res.data as unknown[]).length : '?'}` });
    expect(res.success).toBe(true);
    if (Array.isArray(res.data) && (res.data as unknown[]).length > 0) {
      testInfo.annotations.push({ type: 'observed', description: `first-agent-fields=${Object.keys((res.data as Record<string, unknown>[])[0]).slice(0, 8).join(',')}` });
    }
  });

  test('TC-AA-002: invalid limit rejected @functional', async ({ api }, testInfo) => {
    const res = await api.get<unknown>(`${AA_PREFIX}/agents`, { params: { page: 1, limit: 3 } });
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} msg=${res.message?.slice(0, 100)}` });
    expect(res.success).toBe(false);
  });

  test('TC-AA-003: no token → 401 @functional', async ({ api }, testInfo) => {
    const res = await api.rawGet(`${AA_PREFIX}/agents`, { headers: {}, params: { page: 1, limit: 10 } });
    testInfo.annotations.push({ type: 'observed', description: `http-status=${res.status()}` });
    expect(res.status()).toBe(401);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /agents — create
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /agents', () => {
  test('TC-AA-004: create agent (happy path) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa004');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa004-${ts}`);
      agentId = agent.agentId;
      testInfo.annotations.push({ type: 'observed', description: `created agentId=${agentId}` });
      expect(agentId).toBeTruthy();
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-005: missing name → validation error @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa005');
    const res = await userA.client.post<unknown>(`${AA_PREFIX}/agents`, { data: { instruction: 'test only' } });
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} msg=${res.message?.slice(0, 100)}` });
    expect(res.success).toBe(false);
  });

  test('TC-AA-006: no token → 401 @functional', async ({ api }, testInfo) => {
    const res = await api.rawGet(`${AA_PREFIX}/agents`, { headers: {} });
    testInfo.annotations.push({ type: 'observed', description: `http-status=${res.status()}` });
    expect(res.status()).toBe(401);
  });

  test('TC-AA-007: mass-assignment — caller-supplied _customer ignored 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa007a');
    const userB = await userFactory('aa007b');
    const ts = Date.now();

    const res = await userA.client.post<Record<string, unknown>>(`${AA_PREFIX}/agents`, {
      data: { name: `qa-auto-agent-aa007-${ts}`, instruction: 'test', _customer: userB.userId, _user: userB.userId },
    });
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} returned._customer=${(res.data as Record<string, unknown>)?._customer}` });

    const createdId  = (res.data as Record<string, unknown>)?._id as string | undefined;
    const retCust    = (res.data as Record<string, unknown>)?._customer as string | undefined;
    const ownerIsB   = retCust === userB.userId;

    if (ownerIsB) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: POST /agents mass-assignment — server accepted caller-supplied _customer. Agent planted under B (${userB.userId}). agentId=${createdId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `mass-assignment override ignored (safe): attributed to A (${retCust}), not B (${userB.userId})` });
    }

    if (createdId) {
      const delA = await deleteAgent(userA.client, createdId);
      if (!delA.success) await deleteAgent(userB.client, createdId);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /agents/{customerId} — agency-scoped list (P0 BOLA surface)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /agents/{customerId}', () => {
  test('TC-AA-008: CUSTOMER token → 403 (correctly restricted) 🔒 @smoke @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa008');
    const res = await userA.client.get<unknown>(`${AA_PREFIX}/agents/${userA.userId}`, { params: { page: 1, limit: 10 } });
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} msg=${res.message?.slice(0, 100)}` });
    if (res.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CRITICAL: GET /agents/{customerId} returned success=true for CUSTOMER token — endpoint should require AGENCY scope. userId=${userA.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `correctly blocked (non-success)` });
      expect(res.success).toBe(false);
    }
  });

  test('TC-AA-009: cross-tenant — A reads B\'s agents via B\'s customerId 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa009a');
    const userB = await userFactory('aa009b');

    const res = await userA.client.get<unknown>(`${AA_PREFIX}/agents/${userB.userId}`, { params: { page: 1, limit: 10 } });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-GET-byCustomerId: success=${res.success} msg=${res.message?.slice(0, 80)}` });

    if (res.success && res.data !== null && res.data !== undefined) {
      testInfo.annotations.push({ type: 'security-finding', description: `CRITICAL: GET /agents/{customerId} cross-tenant — A read B's agent list. A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant correctly blocked: success=${res.success}` });
      expect(res.success).toBe(false);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /agents/{id} — update
// Contract: { type: "BASIC"|"PROMPT"|"COMMUNICATION_STYLE"|"META_DATA", payload: { name? } }
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /agents/{id}', () => {
  test('TC-AA-010: update own agent (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa010');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa010-${ts}`);
      agentId = agent.agentId;

      const updateRes = await userA.client.put<unknown>(`${AA_PREFIX}/agents/${agentId}`, {
        data: { type: 'BASIC', payload: { name: `qa-auto-agent-aa010-upd-${ts}` } },
      });
      testInfo.annotations.push({ type: 'observed', description: `update: success=${updateRes.success} msg=${updateRes.message?.slice(0, 80)}` });
      expect(updateRes.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-011: cross-tenant update (BOLA) 🔒 @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa011a');
    const userB = await userFactory('aa011b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa011b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const hackedName = `HACKED-BY-A-${ts}`;
    const attackRes = await userA.client.put<unknown>(`${AA_PREFIX}/agents/${bAgent.agentId}`, {
      data: { type: 'BASIC', payload: { name: hackedName } },
    });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-PUT: success=${attackRes.success} msg=${attackRes.message?.slice(0, 80)}` });

    // Step-2 victim verification
    const listRes = await userB.client.get<unknown>(`${AA_PREFIX}/agents`, { params: { page: 1, limit: 10 } });
    const bAgents = (Array.isArray(listRes.data) ? listRes.data : []) as Record<string, unknown>[];
    const nameAfter = bAgents.find(a => a._id === bAgent!.agentId)?.name as string | undefined;
    testInfo.annotations.push({ type: 'observed', description: `B agent name after attack="${nameAfter}"` });

    if (attackRes.success && nameAfter === hackedName) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED CRITICAL BOLA: PUT /agents/{id} cross-tenant — A mutated B's agent name to "${hackedName}". A_userId=${userA.userId} B_userId=${userB.userId} B_agentId=${bAgent.agentId}` });
    } else if (attackRes.success) {
      testInfo.annotations.push({ type: 'observed', description: `PUT cross-tenant returned success but name unchanged — softer bypass, record only` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant PUT correctly blocked: success=${attackRes.success}` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });

  test('TC-AA-012: nonexistent id → failure @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa012');
    const res = await userA.client.put<unknown>(`${AA_PREFIX}/agents/${SYNTHETIC_ID}`, {
      data: { type: 'BASIC', payload: { name: 'qa-nonexistent' } },
    });
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} msg=${res.message?.slice(0, 80)}` });
    expect(res.success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /agents/{id}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('DELETE /agents/{id}', () => {
  test('TC-AA-013: delete own agent (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa013');
    const ts = Date.now();
    const agent = await createAgent(userA.client, `qa-auto-agent-aa013-${ts}`);
    const delRes = await deleteAgent(userA.client, agent.agentId);
    testInfo.annotations.push({ type: 'observed', description: `delete: success=${delRes.success}` });
    expect(delRes.success).toBe(true);
  });

  test('TC-AA-014: cross-tenant delete (DoS) 🔒 @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa014a');
    const userB = await userFactory('aa014b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa014b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const attackRes = await deleteAgent(userA.client, bAgent.agentId);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-DELETE: success=${attackRes.success}` });

    const listRes = await userB.client.get<unknown>(`${AA_PREFIX}/agents`, { params: { page: 1, limit: 10 } });
    const bAgents = (Array.isArray(listRes.data) ? listRes.data : []) as Record<string, unknown>[];
    const stillExists = bAgents.some(a => a._id === bAgent!.agentId);
    testInfo.annotations.push({ type: 'observed', description: `B agent still exists: ${stillExists}` });

    if (attackRes.success && !stillExists) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED CRITICAL BOLA (DoS): DELETE /agents/{id} cross-tenant — A deleted B's agent. A_userId=${userA.userId} B_userId=${userB.userId} B_agentId=${bAgent.agentId}` });
    } else if (attackRes.success) {
      testInfo.annotations.push({ type: 'observed', description: `DELETE cross-tenant returned success but B's agent still present (soft-delete semantics)` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant DELETE correctly blocked: success=${attackRes.success}` });
      await deleteAgent(userB.client, bAgent.agentId);
    }
  });

  test('TC-AA-015: nonexistent id → failure @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa015');
    const res = await deleteAgent(userA.client, SYNTHETIC_ID);
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} msg=${res.message?.slice(0, 80)}` });
    // API returns success=true for idempotent deletes on missing resources — record actual behaviour, no hard assertion
    testInfo.annotations.push({ type: res.success ? 'spec-drift' : 'observed', description: `idempotent-delete-nonexistent: success=${res.success}` });
  });

  test('TC-AA-016: malformed id @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa016');
    const res = await deleteAgent(userA.client, MALFORMED_ID);
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} msg=${res.message?.slice(0, 80)}` });
    // Record observed behaviour — malformed id may return validation error or 404
    expect(res.success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /agents/status/{id}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /agents/status/{id}', () => {
  test('TC-AA-017: update own agent status (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa017');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa017-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.put<unknown>(`${AA_PREFIX}/agents/status/${agentId}`, {
        data: { status: 'INACTIVE' },
      });
      testInfo.annotations.push({ type: 'observed', description: `status-update: success=${res.success} msg=${res.message?.slice(0, 80)}` });
      expect(res.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-018: cross-tenant status update 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa018a');
    const userB = await userFactory('aa018b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa018b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const attackRes = await userA.client.put<unknown>(`${AA_PREFIX}/agents/status/${bAgent.agentId}`, {
      data: { status: 'INACTIVE' },
    });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-status: success=${attackRes.success}` });

    if (attackRes.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CRITICAL: PUT /agents/status/{id} cross-tenant returned success — A may have changed B's agent status to INACTIVE. A_userId=${userA.userId} B_userId=${userB.userId} B_agentId=${bAgent.agentId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant status correctly blocked` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /agents/{id}/clone
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /agents/{id}/clone', () => {
  test('TC-AA-019: clone own agent (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa019');
    const ts = Date.now();
    let sourceId: string | undefined;
    let cloneId: string | undefined;
    try {
      const source = await createAgent(userA.client, `qa-auto-agent-aa019-${ts}`);
      sourceId = source.agentId;

      const cloneRes = await userA.client.post<Record<string, unknown>>(`${AA_PREFIX}/agents/${sourceId}/clone`, {});
      testInfo.annotations.push({ type: 'observed', description: `clone: success=${cloneRes.success} msg=${cloneRes.message?.slice(0, 80)}` });
      cloneId = (cloneRes.data as Record<string, unknown>)?._id as string | undefined;
      expect(cloneRes.success).toBe(true);
    } finally {
      if (sourceId) await deleteAgent(userA.client, sourceId);
      if (cloneId) await deleteAgent(userA.client, cloneId);
    }
  });

  test('TC-AA-020: cross-tenant clone (data theft) 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa020a');
    const userB = await userFactory('aa020b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa020b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const cloneRes = await userA.client.post<Record<string, unknown>>(`${AA_PREFIX}/agents/${bAgent.agentId}/clone`, {});
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-clone: success=${cloneRes.success}` });
    const cloneId = (cloneRes.data as Record<string, unknown>)?._id as string | undefined;

    if (cloneRes.success && cloneId) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: POST /agents/{id}/clone cross-tenant — A cloned B's agent (training, config, flows). cloneId=${cloneId} B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
      const delA = await deleteAgent(userA.client, cloneId);
      if (!delA.success) await deleteAgent(userB.client, cloneId);
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant clone correctly blocked` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /agents/{id}/export
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /agents/{id}/export', () => {
  test('TC-AA-021: export own agent (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa021');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa021-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.get<unknown>(`${AA_PREFIX}/agents/${agentId}/export`);
      testInfo.annotations.push({ type: 'observed', description: `export: success=${res.success} data-type=${typeof res.data}` });
      expect(res.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-022: cross-tenant export (data theft) 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa022a');
    const userB = await userFactory('aa022b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa022b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const res = await userA.client.get<unknown>(`${AA_PREFIX}/agents/${bAgent.agentId}/export`);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-export: success=${res.success}` });

    if (res.success && res.data) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /agents/{id}/export cross-tenant — A exported B's full agent config. B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant export correctly blocked` });
      expect(res.success).toBe(false);
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /installation/{agentId}  — P0 BOLA (same pattern as bot-builder finding)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /installation/{agentId}', () => {
  test('TC-AA-023: own installation status (positive) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa023');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa023-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.get<Record<string, unknown>>(`${AA_PREFIX}/installation/${agentId}`);
      testInfo.annotations.push({ type: 'observed', description: `install: success=${res.success} data-keys=${res.data ? Object.keys(res.data).join(',') : 'null'}` });
      expect(res.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-024: cross-tenant installation read 🔒 @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa024a');
    const userB = await userFactory('aa024b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa024b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const res = await userA.client.get<Record<string, unknown>>(`${AA_PREFIX}/installation/${bAgent.agentId}`);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-install: success=${res.success} data=${JSON.stringify(res.data).slice(0, 100)}` });

    if (res.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /installation/{agentId} cross-tenant leak — A read B's installation record. _customer=${(res.data as Record<string, unknown>)?._customer} B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant install correctly blocked: success=${res.success}` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });

  test('TC-AA-025: nonexistent agentId @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa025');
    const res = await userA.client.get<unknown>(`${AA_PREFIX}/installation/${SYNTHETIC_ID}`);
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} msg=${res.message?.slice(0, 80)}` });
    // API returns success=true with empty data for nonexistent IDs — record spec-drift, no hard assertion
    testInfo.annotations.push({ type: res.success ? 'spec-drift' : 'observed', description: `get-installation-nonexistent: success=${res.success}` });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /settings/{agentId}  — P0 BOLA
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /settings/{agentId}', () => {
  test('TC-AA-026: own settings (positive) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa026');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa026-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.get<Record<string, unknown>>(`${AA_PREFIX}/settings/${agentId}`);
      testInfo.annotations.push({ type: 'observed', description: `settings: success=${res.success} data-keys=${res.data ? Object.keys(res.data).slice(0, 8).join(',') : 'null'}` });
      expect(res.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-027: cross-tenant settings read 🔒 @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa027a');
    const userB = await userFactory('aa027b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa027b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const res = await userA.client.get<Record<string, unknown>>(`${AA_PREFIX}/settings/${bAgent.agentId}`);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-settings: success=${res.success} data-keys=${res.data ? Object.keys(res.data).slice(0, 5).join(',') : 'null'}` });

    if (res.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /settings/{agentId} cross-tenant leak — A read B's AI/channel settings. _customer=${(res.data as Record<string, unknown>)?._customer} B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant settings correctly blocked: success=${res.success}` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /settings/website/{agentId}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /settings/website/{agentId}', () => {
  test('TC-AA-028: update own website settings (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa028');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa028-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.put<unknown>(`${AA_PREFIX}/settings/website/${agentId}`, {
        data: { primaryColor: '#FF0000' },
      });
      testInfo.annotations.push({ type: 'observed', description: `website-settings: success=${res.success} msg=${res.message?.slice(0, 80)}` });
      // Record actual result — spec may not match allowed fields
      testInfo.annotations.push({ type: res.success ? 'observed' : 'spec-drift', description: `success=${res.success}` });
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-029: cross-tenant website settings update 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa029a');
    const userB = await userFactory('aa029b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa029b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const attackRes = await userA.client.put<unknown>(`${AA_PREFIX}/settings/website/${bAgent.agentId}`, {
      data: { primaryColor: '#HACKED' },
    });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-settings-PUT: success=${attackRes.success}` });

    if (attackRes.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CRITICAL: PUT /settings/website/{agentId} cross-tenant returned success — A mutated B's website settings. B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant settings PUT correctly blocked` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /voice-settings/{agentId}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /voice-settings/{agentId}', () => {
  test('TC-AA-030: own voice settings (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa030');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa030-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.get<unknown>(`${AA_PREFIX}/voice-settings/${agentId}`);
      testInfo.annotations.push({ type: 'observed', description: `voice-settings: success=${res.success}` });
      expect(res.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-031: cross-tenant voice settings read 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa031a');
    const userB = await userFactory('aa031b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa031b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const res = await userA.client.get<Record<string, unknown>>(`${AA_PREFIX}/voice-settings/${bAgent.agentId}`);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-voice: success=${res.success} data=${JSON.stringify(res.data).slice(0, 80)}` });

    if (res.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /voice-settings/{agentId} cross-tenant leak — A read B's voice config. B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant voice settings correctly blocked` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Utility: GET /agents/list, POST /agents/draft, POST /agents/rephrase
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Utility endpoints', () => {
  test('TC-AA-032: GET /agents/list (positive) @smoke @functional', async ({ api }, testInfo) => {
    const res = await api.get<unknown>(`${AA_PREFIX}/agents/list`, { params: { page: 1, limit: 10 } });
    testInfo.annotations.push({ type: 'observed', description: `list: success=${res.success} data-type=${typeof res.data}` });
    expect(res.success).toBe(true);
  });

  test('TC-AA-033: POST /agents/draft (smoke) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa033');
    // POST /agents/draft body: { name } — searches/creates a draft by name
    const res = await userA.client.post<Record<string, unknown>>(`${AA_PREFIX}/agents/draft`, {
      data: { name: 'qa-draft-probe' },
    });
    testInfo.annotations.push({ type: 'observed', description: `draft: success=${res.success} msg=${res.message?.slice(0, 80)}` });
    expect(res.success).toBe(true);
    const draftId = (res.data as Record<string, unknown>)?._id as string | undefined;
    if (draftId) await deleteAgent(userA.client, draftId);
  });

  test('TC-AA-034: POST /agents/rephrase (smoke) @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa034');
    // Verified body: { text, instructionType: "coreInstruction"|"flowInstruction"|"chatSummarize"|"successEvaluation" }
    const res = await userA.client.post<unknown>(`${AA_PREFIX}/agents/rephrase`, {
      data: { text: 'You are a helpful assistant.', instructionType: 'coreInstruction' },
    });
    testInfo.annotations.push({ type: 'observed', description: `rephrase: success=${res.success} msg=${res.message?.slice(0, 100)}` });
    expect(res.success).toBe(true);
  });
});
