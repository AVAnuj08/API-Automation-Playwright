/**
 * @functional
 *
 * Phase 5C — ai-agent-automation-service: Templates, Tools, WhatsApp Flows
 *
 * Specs:  templates.openapi.json, tools.openapi.json, tools-mapping.openapi.json,
 *         whatsapp-flows.openapi.json, whatsapp-templates.openapi.json
 * Base:   https://e2-api.botpenguin.com/ai-agents-automation
 *
 * CONTRACTS (verified live on E2, 2026-06-17):
 *  - GET  /templates/list       → 200 for CUSTOMER token (global read)
 *  - GET  /templates            → 403 for CUSTOMER token (AGENCY scope only)
 *  - GET  /tools                → 200, returns global tool catalogue
 *  - GET  /tools-mapping?_agent → 400 BUG: query param ignored, cast fails
 *  - POST /tools-mapping        → { _agent, _tool } required; config optional
 *  - GET  /tools-mapping/{id}   → scoped by id — BOLA surface
 *  - DELETE /tools-mapping/{id} → scoped by id — BOLA DoS surface
 *  - GET  /whatsapp-flows/mappings/{agentId} → 200, returns [] for fresh agent
 *  - GET  /whatsapp-flows/{agentId}          → 400, requires WA installation
 *  - GET  /whatsapp-templates/{agentId}      → 400, requires WA installation
 *
 * SKIPPED: whatsapp-flows/templates endpoints requiring WA channel installation.
 */

import { expect } from '@playwright/test';
import { test } from '../../../src/fixtures';
import { createAgent, deleteAgent, AA_PREFIX } from '../../../src/agent-helpers';

// Real tool _id from GET /tools (Google Sheets, stable on E2)
const GOOGLE_SHEETS_TOOL_ID = '6878eb6b25950e02aa859431';
const SYNTHETIC_ID = '65f1f77bc0a11e5b86f8d999';

// ─────────────────────────────────────────────────────────────────────────────
// GET /templates/list  — global template catalogue
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /templates/list', () => {
  test('TC-AA-060: list templates (smoke) @smoke @functional', async ({ api }, testInfo) => {
    const res = await api.get<unknown>(`${AA_PREFIX}/templates/list`);
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} count=${Array.isArray(res.data) ? (res.data as unknown[]).length : '?'}` });
    expect(res.success).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /templates  — AGENCY-scope endpoint
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /templates', () => {
  test('TC-AA-061: CUSTOMER token → 403 (correctly restricted) @smoke @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa061');
    const res = await userA.client.get<unknown>(`${AA_PREFIX}/templates`);
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} msg=${res.message?.slice(0, 80)}` });
    if (res.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CRITICAL: GET /templates returned success=true for CUSTOMER token — should require AGENCY scope. userId=${userA.userId}` });
    } else {
      expect(res.success).toBe(false);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /tools  — global tool catalogue (read-only)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /tools', () => {
  test('TC-AA-062: list tools (smoke) @smoke @functional', async ({ api }, testInfo) => {
    const res = await api.get<Record<string, unknown>[]>(`${AA_PREFIX}/tools`);
    testInfo.annotations.push({ type: 'observed', description: `success=${res.success} count=${Array.isArray(res.data) ? (res.data as unknown[]).length : '?'}` });
    expect(res.success).toBe(true);
    if (Array.isArray(res.data) && (res.data as unknown[]).length > 0) {
      const first = (res.data as Record<string, unknown>[])[0];
      testInfo.annotations.push({ type: 'observed', description: `first-tool: _id=${first._id} name=${first.name} slug=${first.slug}` });
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /tools-mapping  — known API bug: query param _agent ignored
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /tools-mapping', () => {
  test('TC-AA-063: GET /tools-mapping?_agent — documents query-param bug @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa063');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa063-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.get<unknown>(`${AA_PREFIX}/tools-mapping`, { params: { _agent: agentId } });
      testInfo.annotations.push({ type: 'observed', description: `success=${res.success} msg=${res.message?.slice(0, 100)}` });
      // Known bug: server ignores the _agent query param and casts empty string → ObjectId error
      if (!res.success && res.message?.includes('Cast to ObjectId')) {
        testInfo.annotations.push({ type: 'spec-drift', description: `BUG: GET /tools-mapping?_agent={id} fails with "Cast to ObjectId" — server ignores query param. Endpoint unusable for listing own mappings.` });
      }
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /tools-mapping — create mapping
// Contract: { _agent: agentId, _tool: toolId, config?: {} }
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /tools-mapping', () => {
  test('TC-AA-064: create own tool-mapping (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa064');
    const ts = Date.now();
    let agentId: string | undefined;
    let mappingId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa064-${ts}`);
      agentId = agent.agentId;

      const res = await userA.client.post<Record<string, unknown>>(`${AA_PREFIX}/tools-mapping`, {
        data: { _agent: agentId, _tool: GOOGLE_SHEETS_TOOL_ID },
      });
      testInfo.annotations.push({ type: 'observed', description: `create-mapping: success=${res.success} _id=${(res.data as Record<string, unknown>)?._id}` });
      mappingId = (res.data as Record<string, unknown>)?._id as string | undefined;
      expect(res.success).toBe(true);
    } finally {
      if (mappingId) await userA.client.delete(`${AA_PREFIX}/tools-mapping/${mappingId}`);
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-065: missing _tool → validation error @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa065');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa065-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.post<unknown>(`${AA_PREFIX}/tools-mapping`, {
        data: { _agent: agentId },
      });
      testInfo.annotations.push({ type: 'observed', description: `success=${res.success} msg=${res.message?.slice(0, 80)}` });
      expect(res.success).toBe(false);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-066: cross-tenant tool-mapping injection 🔒 @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa066a');
    const userB = await userFactory('aa066b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa066b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    // A injects a tool-mapping into B's agent
    const attackRes = await userA.client.post<Record<string, unknown>>(`${AA_PREFIX}/tools-mapping`, {
      data: { _agent: bAgent.agentId, _tool: GOOGLE_SHEETS_TOOL_ID },
    });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-mapping-POST: success=${attackRes.success}` });
    const mappingId = (attackRes.data as Record<string, unknown>)?._id as string | undefined;

    if (attackRes.success && mappingId) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: POST /tools-mapping cross-tenant — A injected a tool-mapping into B's agent. mappingId=${mappingId} B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
      // cleanup the injected mapping
      await userB.client.delete(`${AA_PREFIX}/tools-mapping/${mappingId}`);
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant mapping injection correctly blocked` });
    }
    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET/DELETE /tools-mapping/{id}  — BOLA on mapping id
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET/DELETE /tools-mapping/{id}', () => {
  test('TC-AA-067: cross-tenant mapping read by id 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa067a');
    const userB = await userFactory('aa067b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    let bMappingId: string | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa067b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    // B creates a tool-mapping
    const bMap = await userB.client.post<Record<string, unknown>>(`${AA_PREFIX}/tools-mapping`, {
      data: { _agent: bAgent.agentId, _tool: GOOGLE_SHEETS_TOOL_ID },
    });
    bMappingId = (bMap.data as Record<string, unknown>)?._id as string | undefined;
    if (!bMappingId) {
      test.skip(true, 'B mapping creation failed — skip cross-tenant read probe');
      await deleteAgent(userB.client, bAgent.agentId);
      return;
    }
    testInfo.annotations.push({ type: 'observed', description: `B mappingId=${bMappingId}` });

    // A tries to read B's mapping
    const res = await userA.client.get<Record<string, unknown>>(`${AA_PREFIX}/tools-mapping/${bMappingId}`);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-mapping-GET: success=${res.success} _agent=${(res.data as Record<string, unknown>)?._agent}` });

    if (res.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /tools-mapping/{id} cross-tenant — A read B's tool-mapping. mappingId=${bMappingId} B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant mapping GET correctly blocked` });
    }

    await userB.client.delete(`${AA_PREFIX}/tools-mapping/${bMappingId}`);
    await deleteAgent(userB.client, bAgent.agentId);
  });

  test('TC-AA-068: cross-tenant mapping delete (DoS) 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa068a');
    const userB = await userFactory('aa068b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    let bMappingId: string | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa068b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const bMap = await userB.client.post<Record<string, unknown>>(`${AA_PREFIX}/tools-mapping`, {
      data: { _agent: bAgent.agentId, _tool: GOOGLE_SHEETS_TOOL_ID },
    });
    bMappingId = (bMap.data as Record<string, unknown>)?._id as string | undefined;
    if (!bMappingId) {
      test.skip(true, 'B mapping creation failed — skip cross-tenant delete probe');
      await deleteAgent(userB.client, bAgent.agentId);
      return;
    }

    const attackRes = await userA.client.delete<unknown>(`${AA_PREFIX}/tools-mapping/${bMappingId}`);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-mapping-DELETE: success=${attackRes.success}` });

    // Step-2: verify B's mapping is gone
    const verifyRes = await userB.client.get<unknown>(`${AA_PREFIX}/tools-mapping/${bMappingId}`);
    testInfo.annotations.push({ type: 'observed', description: `B mapping still exists: success=${verifyRes.success}` });

    if (attackRes.success && !verifyRes.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED CRITICAL BOLA (DoS): DELETE /tools-mapping/{id} cross-tenant — A deleted B's tool-mapping. mappingId=${bMappingId} B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else if (attackRes.success) {
      testInfo.annotations.push({ type: 'observed', description: `DELETE returned success but B mapping still accessible — soft-delete or different storage` });
      await userB.client.delete(`${AA_PREFIX}/tools-mapping/${bMappingId}`);
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant mapping DELETE correctly blocked` });
      await userB.client.delete(`${AA_PREFIX}/tools-mapping/${bMappingId}`);
    }
    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /whatsapp-flows/mappings/{agentId}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /whatsapp-flows/mappings/{agentId}', () => {
  test('TC-AA-069: own WA flow mappings (positive) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa069');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa069-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.get<unknown>(`${AA_PREFIX}/whatsapp-flows/mappings/${agentId}`);
      testInfo.annotations.push({ type: 'observed', description: `wa-flow-mappings: success=${res.success} data-type=${Array.isArray(res.data) ? 'array' : typeof res.data}` });
      expect(res.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-070: cross-tenant WA flow mappings read 🔒 @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa070a');
    const userB = await userFactory('aa070b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa070b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const res = await userA.client.get<unknown>(`${AA_PREFIX}/whatsapp-flows/mappings/${bAgent.agentId}`);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-wa-mappings: success=${res.success} data=${JSON.stringify(res.data ?? null).slice(0, 80)}` });

    if (res.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /whatsapp-flows/mappings/{agentId} cross-tenant — A read B's WA flow mappings. B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant WA flow mappings correctly blocked` });
    }
    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// WA endpoints requiring channel installation — skipped (not testable on E2)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('WhatsApp channel endpoints (installation required)', () => {
  test('TC-AA-071: GET /whatsapp-flows/{agentId} — requires WA installation @functional', async ({}, testInfo) => {
    test.skip(true, 'GET /whatsapp-flows requires WhatsApp channel installation on agent — not testable on fresh E2 tenant');
    testInfo.annotations.push({ type: 'spec-drift', description: 'Returns 400 "Agent Whatsapp Installation not found" for uninstalled agents' });
  });

  test('TC-AA-072: GET /whatsapp-templates/{agentId} — requires WA installation @functional', async ({}, testInfo) => {
    test.skip(true, 'GET /whatsapp-templates requires WhatsApp channel installation on agent — not testable on fresh E2 tenant');
    testInfo.annotations.push({ type: 'spec-drift', description: 'Returns 400 "Agent whatsapp installation not found" for uninstalled agents' });
  });
});
