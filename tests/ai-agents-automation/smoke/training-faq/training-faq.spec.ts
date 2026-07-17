/**
 * Scope: AI agents automation smoke coverage for training FAQ APIs.
 * Spec source: User-requested live curl examples for E2 on July 17, 2026.
 *
 * Notes:
 * - The checked-in manual/API docs do not currently include these exact training FAQ routes.
 * - Mutating FAQ tests create a disposable AI agent/category and delete created FAQs in cleanup.
 */

import { test, expect } from '../../../../src/core/fixtures';
import {
  AA_PREFIX,
  createAgent,
  deleteAgent,
} from '../../../../src/helpers/agent-helpers';
import type { BotPenguinClient, Envelope } from '../../../../src/core/client';

const WEBSITE_TYPE = 'WEBSITE';

function makeName(prefix: string): string {
  return `qa-auto-${prefix}-${Date.now()}`;
}

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function expectHealthyEnvelope(envelope: Envelope<unknown>): void {
  expect(typeof envelope.success).toBe('boolean');
  if (typeof envelope.code === 'number') {
    expect(envelope.code).not.toBeGreaterThanOrEqual(500);
  }
  if (typeof envelope.message !== 'undefined') {
    expect(typeof envelope.message).toBe('string');
  }
  expectNoSensitiveFields(envelope);
}

function extractId(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const id = extractId(item);
      if (id) {
        return id;
      }
    }
    return undefined;
  }

  const record = value as Record<string, unknown>;
  for (const key of ['_id', 'id', 'trainingId', 'faqId', 'categoryId']) {
    const directId = record[key];
    if (typeof directId === 'string' && directId.length > 0) {
      return directId;
    }
  }

  for (const key of ['faq', 'category', 'data', 'result', 'item']) {
    const nestedId = extractId(record[key]);
    if (nestedId) {
      return nestedId;
    }
  }

  return undefined;
}

function faqBody(categoryId: string, question: string, answer: string): Record<string, unknown> {
  return {
    question,
    answer,
    _category: categoryId,
  };
}

async function createWebsiteCategory(
  client: BotPenguinClient,
  agentId: string,
  name: string,
): Promise<string> {
  const res = await client.post<Record<string, unknown>>(`${AA_PREFIX}/training/categories/${agentId}`, {
    data: {
      name,
      type: WEBSITE_TYPE,
    },
  });
  const categoryId = extractId(res.data);
  if (!(res.success && categoryId)) {
    throw new Error(`createWebsiteCategory failed: code=${String(res.code)} msg="${String(res.message ?? '').slice(0, 200)}"`);
  }

  return categoryId;
}

async function deleteCategory(
  client: BotPenguinClient,
  agentId: string,
  categoryId: string,
): Promise<Envelope<unknown>> {
  return client.delete(`${AA_PREFIX}/training/categories/${agentId}`, {
    data: {
      categoryIds: [categoryId],
    },
  });
}

async function createFaq(
  client: BotPenguinClient,
  agentId: string,
  categoryId: string,
  question: string,
  answer: string,
): Promise<{ envelope: Envelope<Record<string, unknown>>; faqId: string }> {
  const res = await client.post<Record<string, unknown>>(`${AA_PREFIX}/training/faqs/${agentId}`, {
    data: faqBody(categoryId, question, answer),
  });
  const faqId = extractId(res.data);
  if (!(res.success && faqId)) {
    throw new Error(`createFaq failed: code=${String(res.code)} msg="${String(res.message ?? '').slice(0, 200)}"`);
  }

  return { envelope: res, faqId };
}

async function deleteFaq(
  client: BotPenguinClient,
  agentId: string,
  categoryId: string,
  faqId: string,
): Promise<Envelope<unknown>> {
  return client.delete(`${AA_PREFIX}/training/faqs/${agentId}`, {
    data: {
      trainingIds: [faqId],
      categoryId,
    },
  });
}

async function cleanupFaq(
  client: BotPenguinClient,
  agentId: string | undefined,
  categoryId: string | undefined,
  faqId: string | undefined,
  testInfo: { annotations: Array<{ type: string; description?: string }> },
): Promise<void> {
  if (!agentId || !categoryId || !faqId) {
    return;
  }

  try {
    await deleteFaq(client, agentId, categoryId, faqId);
  } catch (error) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Best-effort cleanup for training FAQ ${faqId} failed on July 17, 2026: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

async function cleanupCategory(
  client: BotPenguinClient,
  agentId: string | undefined,
  categoryId: string | undefined,
  testInfo: { annotations: Array<{ type: string; description?: string }> },
): Promise<void> {
  if (!agentId || !categoryId) {
    return;
  }

  try {
    await deleteCategory(client, agentId, categoryId);
  } catch (error) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Best-effort cleanup for training category ${categoryId} failed on July 17, 2026: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

async function cleanupAgent(
  client: BotPenguinClient,
  agentId: string | undefined,
  testInfo: { annotations: Array<{ type: string; description?: string }> },
): Promise<void> {
  if (!agentId) {
    return;
  }

  try {
    await deleteAgent(client, agentId);
  } catch (error) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Best-effort cleanup for AI agent ${agentId} failed on July 17, 2026: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

test.describe('AI Agents Automation smoke - training FAQ APIs', () => {
  test('TC-AA-SMOKE-TRAINING-FAQ-LIST: GET /ai-agents-automation/training/faqs/{agentId}/{categoryId} returns category FAQs @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 training FAQ list route was requested for smoke automation from a curl example and has no matching checked-in manual test-case row.',
    });

    const user = await userFactory('aa-train-faq-list');
    const question = `What is the capital of India ${Date.now()}?`;
    const answer = 'New Delhi';
    let agentId: string | undefined;
    let categoryId: string | undefined;
    let faqId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeName('train-faq-list'));
      agentId = createdAgent.agentId;
      categoryId = await createWebsiteCategory(user.client, agentId, makeName('faq-category-list'));
      const createdFaq = await createFaq(user.client, agentId, categoryId, question, answer);
      faqId = createdFaq.faqId;

      const path = `${AA_PREFIX}/training/faqs/${agentId}/${categoryId}`;
      const res = await user.client.get<Record<string, unknown>>(path);
      user.client.debugResponse(`GET ${path} response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      expect(res.data).not.toBeUndefined();
      expect(JSON.stringify(res.data)).toContain(faqId);
    } finally {
      await cleanupFaq(user.client, agentId, categoryId, faqId, testInfo);
      await cleanupCategory(user.client, agentId, categoryId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-TRAINING-FAQ-CREATE: POST /ai-agents-automation/training/faqs/{agentId} creates and cleanup deletes an FAQ @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 training FAQ create route was requested for smoke automation from a curl example; the created FAQ is deleted during cleanup.',
    });

    const user = await userFactory('aa-train-faq-create');
    const question = `What is the capital of India ${Date.now()}?`;
    const answer = 'New Delhi';
    let agentId: string | undefined;
    let categoryId: string | undefined;
    let faqId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeName('train-faq-create'));
      agentId = createdAgent.agentId;
      categoryId = await createWebsiteCategory(user.client, agentId, makeName('faq-category-create'));

      const { envelope, faqId: createdFaqId } = await createFaq(user.client, agentId, categoryId, question, answer);
      faqId = createdFaqId;
      user.client.debugResponse(`POST ${AA_PREFIX}/training/faqs/${agentId} response`, envelope);

      expectHealthyEnvelope(envelope);
      expect(envelope.success).toBe(true);
      expect(envelope.data).not.toBeUndefined();
      expect(JSON.stringify(envelope.data)).toContain(question);
      expect(JSON.stringify(envelope.data)).toContain(answer);
    } finally {
      await cleanupFaq(user.client, agentId, categoryId, faqId, testInfo);
      await cleanupCategory(user.client, agentId, categoryId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-TRAINING-FAQ-DELETE: DELETE /ai-agents-automation/training/faqs/{agentId} deletes a created FAQ @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 training FAQ delete route was requested for smoke automation from a curl example; the test creates its own FAQ before deleting it.',
    });

    const user = await userFactory('aa-train-faq-delete');
    let agentId: string | undefined;
    let categoryId: string | undefined;
    let faqId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeName('train-faq-delete'));
      agentId = createdAgent.agentId;
      categoryId = await createWebsiteCategory(user.client, agentId, makeName('faq-category-delete'));
      const createdFaq = await createFaq(
        user.client,
        agentId,
        categoryId,
        `What is the capital of India ${Date.now()}?`,
        'New Delhi',
      );
      faqId = createdFaq.faqId;

      const res = await deleteFaq(user.client, agentId, categoryId, faqId);
      user.client.debugResponse(`DELETE ${AA_PREFIX}/training/faqs/${agentId} response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      faqId = undefined;
    } finally {
      await cleanupFaq(user.client, agentId, categoryId, faqId, testInfo);
      await cleanupCategory(user.client, agentId, categoryId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });
});
