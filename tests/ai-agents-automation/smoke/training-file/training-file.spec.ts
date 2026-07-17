/**
 * Scope: AI agents automation smoke coverage for training file APIs.
 * Spec source: User-requested live curl examples for E2 on July 17, 2026.
 *
 * Notes:
 * - The checked-in manual/API docs do not currently include these exact training file routes.
 * - Mutating file tests create a disposable AI agent and delete created training files in cleanup.
 */

import { test, expect } from '../../../../src/core/fixtures';
import {
  AA_PREFIX,
  createAgent,
  deleteAgent,
} from '../../../../src/helpers/agent-helpers';
import type { BotPenguinClient, Envelope } from '../../../../src/core/client';

const PDF_URL = 'https://common-internal.s3.ap-south-1.amazonaws.com/uploads/1784286521913_OOP-NOTES-final.pdf';
const PDF_TYPE = 'application/pdf';

function makeFileName(prefix: string): string {
  return `qa-auto-${prefix}-${Date.now()}-OOP-NOTES-final.pdf`;
}

function makeAgentName(prefix: string): string {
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
  for (const key of ['_id', 'id', 'trainingId', 'fileId', 'documentId']) {
    const directId = record[key];
    if (typeof directId === 'string' && directId.length > 0) {
      return directId;
    }
  }

  for (const key of ['file', 'document', 'training', 'data', 'result', 'item']) {
    const nestedId = extractId(record[key]);
    if (nestedId) {
      return nestedId;
    }
  }

  return undefined;
}

function fileBody(fileName: string): Record<string, unknown> {
  return {
    fileName,
    fileUrl: PDF_URL,
    type: PDF_TYPE,
  };
}

async function createTrainingFile(
  client: BotPenguinClient,
  agentId: string,
  fileName: string,
): Promise<{ envelope: Envelope<Record<string, unknown>>; trainingId: string }> {
  const res = await client.post<Record<string, unknown>>(`${AA_PREFIX}/training/file/${agentId}`, {
    data: fileBody(fileName),
  });
  const trainingId = extractId(res.data);
  if (!(res.success && trainingId)) {
    throw new Error(`createTrainingFile failed: code=${String(res.code)} msg="${String(res.message ?? '').slice(0, 200)}"`);
  }

  return { envelope: res, trainingId };
}

async function deleteTrainingFile(
  client: BotPenguinClient,
  agentId: string,
  trainingId: string,
): Promise<Envelope<unknown>> {
  return client.delete(`${AA_PREFIX}/training/file/${agentId}`, {
    data: {
      trainingIds: [trainingId],
    },
  });
}

async function cleanupTrainingFile(
  client: BotPenguinClient,
  agentId: string | undefined,
  trainingId: string | undefined,
  testInfo: { annotations: Array<{ type: string; description?: string }> },
): Promise<void> {
  if (!agentId || !trainingId) {
    return;
  }

  try {
    await deleteTrainingFile(client, agentId, trainingId);
  } catch (error) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Best-effort cleanup for training file ${trainingId} failed on July 17, 2026: ${error instanceof Error ? error.message : String(error)}`,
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

test.describe('AI Agents Automation smoke - training file APIs', () => {
  test('TC-AA-SMOKE-TRAINING-FILE-CREATE: POST /ai-agents-automation/training/file/{agentId} creates and cleanup deletes a file @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 training file create route was requested for smoke automation from a curl example; the created file is deleted during cleanup.',
    });

    const user = await userFactory('aa-train-file-create');
    const fileName = makeFileName('create');
    let agentId: string | undefined;
    let trainingId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeAgentName('train-file-create'));
      agentId = createdAgent.agentId;

      const { envelope, trainingId: createdTrainingId } = await createTrainingFile(user.client, agentId, fileName);
      trainingId = createdTrainingId;
      user.client.debugResponse(`POST ${AA_PREFIX}/training/file/${agentId} response`, envelope);

      expectHealthyEnvelope(envelope);
      expect(envelope.success).toBe(true);
      expect(envelope.data).not.toBeUndefined();
      expect(JSON.stringify(envelope.data)).toContain(fileName);
    } finally {
      await cleanupTrainingFile(user.client, agentId, trainingId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-TRAINING-FILE-LIST: GET /ai-agents-automation/training/file/{agentId} returns training files @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 training file list route was requested for smoke automation from a curl example and has no matching checked-in manual test-case row.',
    });

    const user = await userFactory('aa-train-file-list');
    const fileName = makeFileName('list');
    let agentId: string | undefined;
    let trainingId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeAgentName('train-file-list'));
      agentId = createdAgent.agentId;
      const createdFile = await createTrainingFile(user.client, agentId, fileName);
      trainingId = createdFile.trainingId;

      const path = `${AA_PREFIX}/training/file/${agentId}`;
      const res = await user.client.get<Record<string, unknown>>(path);
      user.client.debugResponse(`GET ${path} response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      expect(res.data).not.toBeUndefined();
      expect(JSON.stringify(res.data)).toContain(trainingId);
    } finally {
      await cleanupTrainingFile(user.client, agentId, trainingId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-TRAINING-FILE-DELETE: DELETE /ai-agents-automation/training/file/{agentId} deletes a created training file @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 training file delete route was requested for smoke automation from a curl example; the test creates its own file before deleting it.',
    });

    const user = await userFactory('aa-train-file-delete');
    let agentId: string | undefined;
    let trainingId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeAgentName('train-file-delete'));
      agentId = createdAgent.agentId;
      const createdFile = await createTrainingFile(user.client, agentId, makeFileName('delete'));
      trainingId = createdFile.trainingId;

      const res = await deleteTrainingFile(user.client, agentId, trainingId);
      user.client.debugResponse(`DELETE ${AA_PREFIX}/training/file/${agentId} response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      trainingId = undefined;
    } finally {
      await cleanupTrainingFile(user.client, agentId, trainingId, testInfo);
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });
});
