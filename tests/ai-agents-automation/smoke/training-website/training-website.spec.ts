/**
 * Scope: AI agents automation smoke coverage for training website APIs.
 * Spec source: User-requested live curl examples for E2 on July 27, 2026.
 *
 * Notes:
 * - The checked-in manual/API docs do not currently include these exact training website routes.
 * - Each method-specific test creates only the prerequisite data it needs and deletes created
 *   website/category/agent resources in cleanup.
 */

import { test, expect } from '../../../../src/core/fixtures';
import {
  AA_PREFIX,
  createAgent,
  deleteAgent,
} from '../../../../src/helpers/agent-helpers';
import type { BotPenguinClient, Envelope } from '../../../../src/core/client';

const WEBSITE_TYPE = 'WEBSITE';
const WEBSITE_URL = 'https://en.wikipedia.org/wiki/Tennis';
const REQ_TIMEOUT = 90_000;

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
  for (const key of ['_id', 'id', 'unstructuredId', 'unstructuredDocId', 'documentId', 'trainingId']) {
    const directId = record[key];
    if (typeof directId === 'string' && directId.length > 0) {
      return directId;
    }
  }

  for (const key of ['website', 'document', 'training', 'data', 'result', 'item']) {
    const nestedId = extractId(record[key]);
    if (nestedId) {
      return nestedId;
    }
  }

  return undefined;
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

async function createTrainingWebsite(
  client: BotPenguinClient,
  agentId: string,
  categoryId: string,
): Promise<{ envelope: Envelope<Record<string, unknown>>; unstructuredId: string }> {
  const res = await client.post<Record<string, unknown>>(`${AA_PREFIX}/training/website/${agentId}`, {
    data: {
      shouldScrapeImages: false,
      url: WEBSITE_URL,
      type: 'SINGLE_PAGE',
      categoryId,
      categories: [],
    },
    timeout: REQ_TIMEOUT,
  });
  const unstructuredId = extractId(res.data);
  if (!(res.success && unstructuredId)) {
    throw new Error(`createTrainingWebsite failed: code=${String(res.code)} msg="${String(res.message ?? '').slice(0, 200)}"`);
  }

  return { envelope: res, unstructuredId };
}

async function syncTrainingWebsite(
  client: BotPenguinClient,
  agentId: string,
  unstructuredId: string,
): Promise<Envelope<Record<string, unknown>>> {
  return client.post<Record<string, unknown>>(`${AA_PREFIX}/training/website/sync/${agentId}`, {
    data: {
      jsonDocIds: [],
      unstructuredDocIds: [unstructuredId],
    },
    timeout: REQ_TIMEOUT,
  });
}

async function listTrainingWebsites(
  client: BotPenguinClient,
  agentId: string,
  categoryId: string,
): Promise<Envelope<Record<string, unknown>>> {
  return client.get<Record<string, unknown>>(`${AA_PREFIX}/training/website/${agentId}/${categoryId}`, {
    timeout: REQ_TIMEOUT,
  });
}

async function deleteTrainingWebsite(
  client: BotPenguinClient,
  agentId: string,
  categoryId: string,
  unstructuredId: string,
): Promise<Envelope<unknown>> {
  return client.delete(`${AA_PREFIX}/training/website/${agentId}`, {
    data: {
      unstructuredIds: [unstructuredId],
      categoryId,
    },
    timeout: REQ_TIMEOUT,
  });
}

async function cleanupTrainingWebsite(
  client: BotPenguinClient,
  agentId: string | undefined,
  categoryId: string | undefined,
  unstructuredId: string | undefined,
  testInfo: { annotations: Array<{ type: string; description?: string }> },
): Promise<void> {
  if (!agentId || !categoryId || !unstructuredId) {
    return;
  }

  try {
    await deleteTrainingWebsite(client, agentId, categoryId, unstructuredId);
  } catch (error) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Best-effort cleanup for training website ${unstructuredId} failed on July 27, 2026: ${error instanceof Error ? error.message : String(error)}`,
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
      description: `Best-effort cleanup for training website category ${categoryId} failed on July 27, 2026: ${error instanceof Error ? error.message : String(error)}`,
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
      description: `Best-effort cleanup for AI agent ${agentId} failed on July 27, 2026: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

test.describe('AI Agents Automation smoke - training website APIs', () => {
  test('TC-AA-SMOKE-TRAINING-WEBSITE-LIST: GET /ai-agents-automation/training/website/{agentId}/{categoryId} lists created website training records @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(180_000);
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 27, 2026: this live E2 training website list route was requested from a curl example; the test creates its own website record before listing the category.',
    });

    const user = await userFactory('aa-train-web-list');
    let agentId: string | undefined;
    let categoryId: string | undefined;
    let unstructuredId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeName('train-website-list'));
      agentId = createdAgent.agentId;

      const createdCategory = await createWebsiteCategory(user.client, agentId, makeName('website-category-list'));
      categoryId = createdCategory.categoryId;

      const createdWebsite = await createTrainingWebsite(user.client, agentId, categoryId);
      unstructuredId = createdWebsite.unstructuredId;

      const listRes = await listTrainingWebsites(user.client, agentId, categoryId);
      user.client.debugResponse(`GET ${AA_PREFIX}/training/website/${agentId}/${categoryId} response`, listRes);

      expectHealthyEnvelope(listRes);
      expect(listRes.success).toBe(true);
      expect(JSON.stringify(listRes.data)).toContain(unstructuredId);
    } finally {
      await cleanupTrainingWebsite(user.client, agentId, categoryId, unstructuredId, testInfo);
      await cleanupCategory(user.client, agentId, categoryId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-TRAINING-WEBSITE-CREATE: POST /ai-agents-automation/training/website/{agentId} adds a website training record @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(180_000);
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 27, 2026: this live E2 training website create route was requested from a curl example; the created website is deleted during cleanup.',
    });

    const user = await userFactory('aa-train-web-create');
    let agentId: string | undefined;
    let categoryId: string | undefined;
    let unstructuredId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeName('train-website-create'));
      agentId = createdAgent.agentId;

      const createdCategory = await createWebsiteCategory(user.client, agentId, makeName('website-category-create'));
      categoryId = createdCategory.categoryId;

      const createdWebsite = await createTrainingWebsite(user.client, agentId, categoryId);
      unstructuredId = createdWebsite.unstructuredId;
      user.client.debugResponse(`POST ${AA_PREFIX}/training/website/${agentId} response`, createdWebsite.envelope);

      expectHealthyEnvelope(createdWebsite.envelope);
      expect(createdWebsite.envelope.success).toBe(true);
      expect(JSON.stringify(createdWebsite.envelope.data)).toContain(unstructuredId);
    } finally {
      await cleanupTrainingWebsite(user.client, agentId, categoryId, unstructuredId, testInfo);
      await cleanupCategory(user.client, agentId, categoryId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-TRAINING-WEBSITE-DELETE: DELETE /ai-agents-automation/training/website/{agentId} removes a created website training record @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(180_000);
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 27, 2026: this live E2 training website delete route was requested from a curl example; the test creates its own website before deleting it.',
    });

    const user = await userFactory('aa-train-web-delete');
    let agentId: string | undefined;
    let categoryId: string | undefined;
    let unstructuredId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeName('train-website-delete'));
      agentId = createdAgent.agentId;

      const createdCategory = await createWebsiteCategory(user.client, agentId, makeName('website-category-delete'));
      categoryId = createdCategory.categoryId;

      const createdWebsite = await createTrainingWebsite(user.client, agentId, categoryId);
      unstructuredId = createdWebsite.unstructuredId;

      const deleteRes = await deleteTrainingWebsite(user.client, agentId, categoryId, unstructuredId);
      user.client.debugResponse(`DELETE ${AA_PREFIX}/training/website/${agentId} response`, deleteRes);

      expectHealthyEnvelope(deleteRes);
      expect(deleteRes.success).toBe(true);
      unstructuredId = undefined;
    } finally {
      await cleanupTrainingWebsite(user.client, agentId, categoryId, unstructuredId, testInfo);
      await cleanupCategory(user.client, agentId, categoryId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-TRAINING-WEBSITE-SYNC-CREATED: POST /ai-agents-automation/training/website/sync/{agentId} syncs a created website training record @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(180_000);
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 27, 2026: this live E2 training website sync route was requested from a curl example; the test syncs the unstructured document id created in its own setup.',
    });

    const user = await userFactory('aa-train-web-sync');
    let agentId: string | undefined;
    let categoryId: string | undefined;
    let unstructuredId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeName('train-website-sync'));
      agentId = createdAgent.agentId;

      const createdCategory = await createWebsiteCategory(user.client, agentId, makeName('website-category-sync'));
      categoryId = createdCategory.categoryId;

      const createdWebsite = await createTrainingWebsite(user.client, agentId, categoryId);
      unstructuredId = createdWebsite.unstructuredId;

      const syncRes = await syncTrainingWebsite(user.client, agentId, unstructuredId);
      user.client.debugResponse(`POST ${AA_PREFIX}/training/website/sync/${agentId} response`, syncRes);

      expectHealthyEnvelope(syncRes);
      expect(syncRes.success).toBe(true);
    } finally {
      await cleanupTrainingWebsite(user.client, agentId, categoryId, unstructuredId, testInfo);
      await cleanupCategory(user.client, agentId, categoryId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });
});
