/**
 * Scope: AI agents automation smoke coverage for training category and website sync APIs.
 * Spec source: User-requested live curl examples for E2 on July 17, 2026.
 *
 * Notes:
 * - The checked-in manual/API docs do not currently include these exact training category routes.
 * - Mutating category tests create a disposable AI agent and delete created categories in cleanup.
 * - Website sync uses known E2 agent/document ids from the supplied curl because document upload setup
 *   is outside this route's contract.
 */

import { test, expect } from '../../../../src/core/fixtures';
import {
  AA_PREFIX,
  createAgent,
  deleteAgent,
} from '../../../../src/helpers/agent-helpers';
import type { BotPenguinClient, Envelope } from '../../../../src/core/client';

const KNOWN_AGENT_ID = '6a59be8c9ad0fb6ee0e24499';
const KNOWN_UNSTRUCTURED_DOC_ID = '6a59fa07451317762be1936d';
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
  for (const key of ['_id', 'id', 'categoryId']) {
    const directId = record[key];
    if (typeof directId === 'string' && directId.length > 0) {
      return directId;
    }
  }

  for (const key of ['category', 'data', 'result', 'item']) {
    const nestedId = extractId(record[key]);
    if (nestedId) {
      return nestedId;
    }
  }

  return undefined;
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

async function createWebsiteCategory(
  client: BotPenguinClient,
  agentId: string,
  name: string,
): Promise<{ envelope: Envelope<Record<string, unknown>>; categoryId: string }> {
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

  return { envelope: res, categoryId };
}

test.describe('AI Agents Automation smoke - training categories APIs', () => {
  test('TC-AA-SMOKE-TRAINING-CATEGORIES-LIST: GET /ai-agents-automation/training/categories/{agentId}?type=WEBSITE returns website categories @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 training categories list route was requested for smoke automation from a curl example and has no matching checked-in manual test-case row.',
    });

    const user = await userFactory('aa-train-cat-list');
    let agentId: string | undefined;
    let categoryId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeName('train-cat-list'));
      agentId = createdAgent.agentId;
      const createdCategory = await createWebsiteCategory(user.client, agentId, makeName('website-category-list'));
      categoryId = createdCategory.categoryId;

      const path = `${AA_PREFIX}/training/categories/${agentId}`;
      const res = await user.client.get<Record<string, unknown>>(path, {
        params: {
          type: WEBSITE_TYPE,
        },
      });
      user.client.debugResponse(`GET ${path}?type=${WEBSITE_TYPE} response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      expect(res.data).not.toBeUndefined();
      expect(JSON.stringify(res.data)).toContain(categoryId);
    } finally {
      await cleanupCategory(user.client, agentId, categoryId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-TRAINING-CATEGORIES-CREATE: POST /ai-agents-automation/training/categories/{agentId} creates and cleanup deletes a website category @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 training category create route was requested for smoke automation from a curl example; the created category is deleted during cleanup.',
    });

    const user = await userFactory('aa-train-cat-create');
    const categoryName = makeName('website-category-create');
    let agentId: string | undefined;
    let categoryId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeName('train-cat-create'));
      agentId = createdAgent.agentId;

      const { envelope, categoryId: createdCategoryId } = await createWebsiteCategory(user.client, agentId, categoryName);
      categoryId = createdCategoryId;
      user.client.debugResponse(`POST ${AA_PREFIX}/training/categories/${agentId} response`, envelope);

      expectHealthyEnvelope(envelope);
      expect(envelope.success).toBe(true);
      expect(envelope.data).not.toBeUndefined();
      expect(JSON.stringify(envelope.data)).toContain(categoryName);
    } finally {
      await cleanupCategory(user.client, agentId, categoryId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-TRAINING-CATEGORIES-DELETE: DELETE /ai-agents-automation/training/categories/{agentId} deletes a created website category @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 training category delete route was requested for smoke automation from a curl example; the test creates its own category before deleting it.',
    });

    const user = await userFactory('aa-train-cat-delete');
    let agentId: string | undefined;
    let categoryId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeName('train-cat-delete'));
      agentId = createdAgent.agentId;
      const createdCategory = await createWebsiteCategory(user.client, agentId, makeName('website-category-delete'));
      categoryId = createdCategory.categoryId;

      const res = await deleteCategory(user.client, agentId, categoryId);
      user.client.debugResponse(`DELETE ${AA_PREFIX}/training/categories/${agentId} response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      categoryId = undefined;
    } finally {
      await cleanupCategory(user.client, agentId, categoryId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-TRAINING-CATEGORIES-UPDATE: PUT /ai-agents-automation/training/categories/{agentId}/{categoryId} updates category name @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 training category update route was requested for smoke automation from a curl example; the created category is deleted during cleanup.',
    });

    const user = await userFactory('aa-train-cat-update');
    const updatedName = makeName('tech-wiki');
    let agentId: string | undefined;
    let categoryId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeName('train-cat-update'));
      agentId = createdAgent.agentId;
      const createdCategory = await createWebsiteCategory(user.client, agentId, makeName('website-category-update'));
      categoryId = createdCategory.categoryId;

      const path = `${AA_PREFIX}/training/categories/${agentId}/${categoryId}`;
      const res = await user.client.put<Record<string, unknown>>(path, {
        data: {
          name: updatedName,
        },
      });
      user.client.debugResponse(`PUT ${path} response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      expect(JSON.stringify(res.data)).toContain(updatedName);
    } finally {
      await cleanupCategory(user.client, agentId, categoryId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-TRAINING-WEBSITE-SYNC: POST /ai-agents-automation/training/website/sync/{agentId} accepts known E2 website document ids @smoke @functional @destructive', async ({ api }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 website sync route was requested for smoke automation from a curl example and depends on a known pre-existing unstructured document id.',
    });

    const path = `${AA_PREFIX}/training/website/sync/${KNOWN_AGENT_ID}`;
    const res = await api.post<Record<string, unknown>>(path, {
      data: {
        jsonDocIds: [],
        unstructuredDocIds: [KNOWN_UNSTRUCTURED_DOC_ID],
      },
    });
    api.debugResponse(`POST ${path} response`, res);

    expectHealthyEnvelope(res);
    expect(res.success).toBe(true);
  });
});
