/**
 * @functional
 *
 * Phase 5B — ai-agent-automation-service: AI training data
 *
 * Specs:  training-categories.openapi.json, training-faqs.openapi.json,
 *         training-website.openapi.json, training-file.openapi.json,
 *         training-google-sheets.openapi.json, training-categorization.openapi.json,
 *         training-response-analytics.openapi.json
 * Base:   https://e2-api.botpenguin.com/ai-agents-automation
 *
 * Key cross-tenant risk: all training endpoints scope by {agentId} in path —
 * same BOLA pattern as /installation/{agentId} and /settings/{agentId}.
 * Deleting another tenant's training data destroys their AI agent knowledge.
 *
 * NOTE: Responses in this service have NO `code` field — use res.success throughout.
 */

import { expect } from '@playwright/test';
import { test } from '../../../src/fixtures';
import { createAgent, deleteAgent, AA_PREFIX } from '../../../src/agent-helpers';

const SYNTHETIC_ID = '65f1f77bc0a11e5b86f8d999';

// ─────────────────────────────────────────────────────────────────────────────
// GET /training/categories/{agentId}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /training/categories/{agentId}', () => {
  test('TC-AA-040: list own categories (positive) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa040');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa040-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.get<unknown>(`${AA_PREFIX}/training/categories/${agentId}`, { params: { type: 'FAQ' } });
      testInfo.annotations.push({ type: 'observed', description: `categories: success=${res.success} data-type=${Array.isArray(res.data) ? 'array' : typeof res.data}` });
      expect(res.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-041: cross-tenant categories read 🔒 @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa041a');
    const userB = await userFactory('aa041b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa041b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const res = await userA.client.get<unknown>(`${AA_PREFIX}/training/categories/${bAgent.agentId}`, { params: { type: 'FAQ' } });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-categories: success=${res.success} data=${JSON.stringify(res.data ?? null).slice(0, 80)}` });

    if (res.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /training/categories/{agentId} cross-tenant — A read B's training categories. B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant categories correctly blocked` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /training/categories/{agentId} — create category
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /training/categories/{agentId}', () => {
  test('TC-AA-042: create own category (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa042');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa042-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.post<Record<string, unknown>>(`${AA_PREFIX}/training/categories/${agentId}`, {
        data: { name: `qa-cat-${ts}`, type: 'FAQ' },
      });
      testInfo.annotations.push({ type: 'observed', description: `create-category: success=${res.success} _id=${(res.data as Record<string, unknown>)?._id}` });
      expect(res.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-043: cross-tenant category creation (BOLA) 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa043a');
    const userB = await userFactory('aa043b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa043b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const attackRes = await userA.client.post<Record<string, unknown>>(`${AA_PREFIX}/training/categories/${bAgent.agentId}`, {
      data: { name: `HACKED-BY-A-${ts}`, type: 'FAQ' },
    });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-cat-POST: success=${attackRes.success}` });

    if (attackRes.success) {
      // Step-2: verify the category appeared in B's list
      const listRes = await userB.client.get<unknown>(`${AA_PREFIX}/training/categories/${bAgent.agentId}`);
      const cats = (Array.isArray(listRes.data) ? listRes.data : []) as Record<string, unknown>[];
      const planted = cats.some(c => (c.name as string)?.includes('HACKED-BY-A'));
      testInfo.annotations.push({ type: 'observed', description: `HACKED category in B's list: ${planted}` });
      if (planted) {
        testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: POST /training/categories/{agentId} cross-tenant — A planted a category in B's agent training data. B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
      } else {
        testInfo.annotations.push({ type: 'observed', description: `POST returned success but category not found in B's list — softer bypass` });
      }
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant category POST correctly blocked` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /training/categories/{agentId} — bulk delete (DoS risk)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('DELETE /training/categories/{agentId}', () => {
  test('TC-AA-044: cross-tenant category delete (DoS) 🔒 @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa044a');
    const userB = await userFactory('aa044b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa044b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    // Create a category under B first
    const catRes = await userB.client.post<Record<string, unknown>>(`${AA_PREFIX}/training/categories/${bAgent.agentId}`, {
      data: { name: `qa-cat-victim-${ts}`, type: 'FAQ' },
    });
    const catId = (catRes.data as Record<string, unknown>)?._id as string | undefined;
    testInfo.annotations.push({ type: 'observed', description: `B category created: catId=${catId}` });

    if (!catId) {
      test.skip(true, 'B category creation failed — skip cross-tenant delete probe');
      await deleteAgent(userB.client, bAgent.agentId);
      return;
    }

    // A tries to delete B's category
    const attackRes = await userA.client.delete<unknown>(`${AA_PREFIX}/training/categories/${bAgent.agentId}`, {
      data: { ids: [catId] },
    });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-cat-DELETE: success=${attackRes.success}` });

    if (attackRes.success) {
      // Step-2: verify B's category is gone
      const listRes = await userB.client.get<unknown>(`${AA_PREFIX}/training/categories/${bAgent.agentId}`);
      const cats = (Array.isArray(listRes.data) ? listRes.data : []) as Record<string, unknown>[];
      const stillExists = cats.some(c => c._id === catId);
      if (!stillExists) {
        testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED CRITICAL BOLA (DoS): DELETE /training/categories/{agentId} cross-tenant — A deleted B's training category. catId=${catId} B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
      } else {
        testInfo.annotations.push({ type: 'observed', description: `DELETE returned success but B's category still present — softer bypass` });
      }
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant delete correctly blocked` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /training/faqs/{agentId}/{categoryId}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /training/faqs/{agentId}/{categoryId}', () => {
  test('TC-AA-045: cross-tenant FAQ read 🔒 @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa045a');
    const userB = await userFactory('aa045b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa045b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    // Create a category under B
    const catRes = await userB.client.post<Record<string, unknown>>(`${AA_PREFIX}/training/categories/${bAgent.agentId}`, {
      data: { name: `qa-cat-aa045-${ts}`, type: 'FAQ' },
    });
    const catId = (catRes.data as Record<string, unknown>)?._id as string | undefined;

    if (!catId) {
      testInfo.annotations.push({ type: 'observed', description: 'B category creation failed — using synthetic categoryId for probe' });
    }

    const probeCatId = catId ?? SYNTHETIC_ID;
    const res = await userA.client.get<unknown>(`${AA_PREFIX}/training/faqs/${bAgent.agentId}/${probeCatId}`);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-faqs: success=${res.success} data=${JSON.stringify(res.data ?? null).slice(0, 80)}` });

    if (res.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /training/faqs/{agentId}/{categoryId} cross-tenant — A read B's training FAQs. B_agentId=${bAgent.agentId} catId=${probeCatId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant FAQ read correctly blocked` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /training/faqs/{agentId} — add FAQ
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /training/faqs/{agentId}', () => {
  test('TC-AA-046: add own FAQ (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa046');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa046-${ts}`);
      agentId = agent.agentId;

      // Need a category first
      const catRes = await userA.client.post<Record<string, unknown>>(`${AA_PREFIX}/training/categories/${agentId}`, {
        data: { name: `qa-cat-aa046-${ts}`, type: 'FAQ' },
      });
      const catId = (catRes.data as Record<string, unknown>)?._id as string | undefined;
      testInfo.annotations.push({ type: 'observed', description: `category: catId=${catId}` });

      if (!catId) {
        test.skip(true, 'category creation failed — cannot test FAQ creation');
        return;
      }

      const res = await userA.client.post<unknown>(`${AA_PREFIX}/training/faqs/${agentId}`, {
        data: { question: 'What is QA?', answer: 'Quality Assurance', categoryId: catId },
      });
      testInfo.annotations.push({ type: 'observed', description: `add-faq: success=${res.success} msg=${res.message?.slice(0, 80)}` });
      expect(res.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-047: cross-tenant FAQ injection 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa047a');
    const userB = await userFactory('aa047b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa047b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const attackRes = await userA.client.post<unknown>(`${AA_PREFIX}/training/faqs/${bAgent.agentId}`, {
      data: { question: 'HACKED-BY-A', answer: 'This is injected content', categoryId: SYNTHETIC_ID },
    });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-faq-POST: success=${attackRes.success} msg=${attackRes.message?.slice(0, 80)}` });

    if (attackRes.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: POST /training/faqs/{agentId} cross-tenant — A injected FAQ into B's training data. B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant FAQ injection correctly blocked` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Training website
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Training website endpoints', () => {
  test('TC-AA-048: GET /training/website/{agentId} own (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    // Endpoint returns 404 "resource not found" for all agents on E2 — not deployed in this environment
    test.skip(true, 'GET /training/website not deployed on E2 (always 404) — skip until env parity');
    testInfo.annotations.push({ type: 'spec-drift', description: 'GET /training/website/{agentId} returns 404 on E2 regardless of agent state' });
  });

  test('TC-AA-049: cross-tenant training website read 🔒 @functional @destructive', async ({}, testInfo) => {
    // Cannot meaningfully test cross-tenant access when the endpoint is not deployed
    test.skip(true, 'GET /training/website not deployed on E2 — skip until env parity');
    testInfo.annotations.push({ type: 'spec-drift', description: 'GET /training/website/{agentId} returns 404 on E2 — cross-tenant probe deferred' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Training response analytics
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /training/response-analytics/{agentId}', () => {
  test('TC-AA-050: own response analytics (positive) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('aa050');
    const ts = Date.now();
    let agentId: string | undefined;
    try {
      const agent = await createAgent(userA.client, `qa-auto-agent-aa050-${ts}`);
      agentId = agent.agentId;
      const res = await userA.client.get<unknown>(`${AA_PREFIX}/training/response-analytics/${agentId}`);
      testInfo.annotations.push({ type: 'observed', description: `response-analytics: success=${res.success}` });
      expect(res.success).toBe(true);
    } finally {
      if (agentId) await deleteAgent(userA.client, agentId);
    }
  });

  test('TC-AA-051: cross-tenant response analytics read 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('aa051a');
    const userB = await userFactory('aa051b');
    const ts = Date.now();

    let bAgent: { agentId: string; name: string } | undefined;
    try {
      bAgent = await createAgent(userB.client, `qa-auto-agent-aa051b-${ts}`);
    } catch (e) {
      test.skip(true, `B createAgent failed: ${e}`);
      return;
    }

    const res = await userA.client.get<unknown>(`${AA_PREFIX}/training/response-analytics/${bAgent.agentId}`);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant-analytics: success=${res.success} data=${JSON.stringify(res.data ?? null).slice(0, 80)}` });

    if (res.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /training/response-analytics/{agentId} cross-tenant — A read B's response analytics. B_agentId=${bAgent.agentId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant analytics correctly blocked` });
    }

    await deleteAgent(userB.client, bAgent.agentId);
  });
});
