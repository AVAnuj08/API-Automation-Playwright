/**
 * @functional
 *
 * Phase 5D — ai-agent-automation-service: Widgets, Voice, Public endpoints
 *
 * Specs:  widgets.openapi.json, voice.openapi.json, public.openapi.json,
 *         sqs.openapi.json, tracing.openapi.json
 * Base:   https://e2-api.botpenguin.com/ai-agents-automation
 *
 * CONTRACTS (verified live on E2, 2026-06-17):
 *  - GET /widgets/{agentId}?platform=  → platform must be TELEGRAM|FACEBOOK|WHATSAPP|INSTAGRAM
 *  - POST /public/create-uuid          → 404, not deployed on E2
 *  - POST /voice/*                     → action endpoints (participant-token, end-call, accept-call)
 *  - POST /sqs/sqs-message             → internal queue, skip
 *  - POST /tracing/voice-logs          → internal tracing, skip
 *
 * NOTE: voice settings (GET/PUT /voice-settings/{agentId}) already covered in
 *       agent.spec.ts TC-AA-030/031.
 */

import { expect } from '@playwright/test';
import { test } from '../../../src/fixtures';
import { createAgent, deleteAgent, AA_PREFIX } from '../../../src/agent-helpers';

// ─────────────────────────────────────────────────────────────────────────────
// GET /widgets/{agentId}?platform=  — channel widget config
// Valid platforms: TELEGRAM, FACEBOOK, WHATSAPP, INSTAGRAM
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /widgets/{agentId}', () => {
  test('TC-AA-080: own widget config (positive, WHATSAPP platform) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa080');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa080-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.get<unknown>(`${AA_PREFIX}/widgets/${agentId}`, { params: { platform: 'WHATSAPP' } });
      testInfo.annotations.push({ type: 'observed', description: `widgets WHATSAPP: success=${res.success} data-type=${typeof res.data}` });
      expect(res.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-081: invalid platform → validation error @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa081');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa081-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.get<unknown>(`${AA_PREFIX}/widgets/${agentId}`, { params: { platform: 'WEBSITE' } });
      testInfo.annotations.push({ type: 'observed', description: `invalid platform: success=${res.success} msg=${res.message?.slice(0, 80)}` });
      expect(res.success).toBe(false);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-082: cross-tenant widget read 🔒 @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa082a');
    const userB = await userFactory('aa082b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa082b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const res = await userA.client.get<Record<string, unknown>>(`${AA_PREFIX}/widgets/${bAgent.agentId}`, { params: { platform: 'WHATSAPP' } });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-widget: success=${res.success} data=${JSON.stringify(res.data ?? null).slice(0, 80)}` });

    if (res.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /widgets/{agentId} cross-tenant — A read B's widget config. B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant widget correctly blocked` });
    }
    await deleteAgent(userB.client, bAgent.agentId);
  });

  test('TC-AA-083: PUT /widgets/{agentId}/{widgetId} cross-tenant mutation 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa083a');
    const userB = await userFactory('aa083b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa083b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    // Get B's widget id first
    const widgetRes = await userB.client.get<Record<string, unknown>>(`${AA_PREFIX}/widgets/${bAgent.agentId}`, { params: { platform: 'WHATSAPP' } });
    const widgetId = (widgetRes.data as Record<string, unknown>)?._id as string | undefined;
    testInfo.annotations.push({ type: 'observed', description: `B widgetId=${widgetId}` });

    if (!widgetId) {
      testInfo.annotations.push({ type: 'observed', description: 'B widget id not found — skip mutation probe' });
      await deleteAgent(userB.client, bAgent.agentId);
      return;
    }

    const attackRes = await userA.client.put<unknown>(`${AA_PREFIX}/widgets/${bAgent.agentId}/${widgetId}`, {
      data: { title: 'HACKED-BY-A' },
    });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-widget-PUT: success=${attackRes.success}` });

    if (attackRes.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: PUT /widgets/{agentId}/{widgetId} cross-tenant — A mutated B's widget config. widgetId=${widgetId} B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant widget PUT correctly blocked` });
    }
    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Public endpoints
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Public endpoints', () => {
  test('TC-AA-084: POST /public/create-uuid — not deployed on E2 @functional', async ({}, testInfo) => {
    test.skip(true, 'POST /public/create-uuid returns 404 on E2 — endpoint not deployed');
    testInfo.annotations.push({ type: 'spec-drift', description: 'Returns 404 on E2 regardless of payload' });
  });

  test('TC-AA-085: GET /public/widget/{customerId}/{agentId} — unauthenticated widget embed @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa085');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa085-${ts}`);
      agentId = agent.agentId;
      // Public endpoint — no auth needed, accessible by widget embed scripts
      const res = await userA.client.get<unknown>(`${AA_PREFIX}/public/widget/${userA.userId}/${agentId}`);
      testInfo.annotations.push({ type: 'observed', description: `public-widget: success=${res.success} msg=${res.message?.slice(0, 80)}` });
      // Record observed behaviour — spec says this is a public endpoint
      testInfo.annotations.push({ type: res.success ? 'observed' : 'spec-drift', description: `public-widget success=${res.success}` });
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Voice action endpoints — not testable without active voice session
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Voice action endpoints', () => {
  test('TC-AA-086: POST /voice/participant-token — requires active session @functional', async ({}, testInfo) => {
    test.skip(true, 'POST /voice/participant-token requires active voice session — not reproducible on E2 without live call');
    testInfo.annotations.push({ type: 'spec-drift', description: 'Voice action endpoints need live voice session context' });
  });
});
