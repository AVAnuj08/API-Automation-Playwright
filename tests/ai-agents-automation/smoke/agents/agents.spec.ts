/**
 * Scope: AI agents automation smoke coverage for core agent list/create/delete APIs.
 * Spec source: User-requested live curl examples for E2 on July 17, 2026.
 *
 * Notes:
 * - The checked-in manual/API docs do not currently include these exact smoke routes.
 * - Mutating tests use disposable customer users and delete created agents for cleanup.
 */

import { test, expect } from '../../../../src/core/fixtures';
import {
  AA_PREFIX,
  agentCreateBody,
  createAgent,
  deleteAgent,
} from '../../../../src/helpers/agent-helpers';
import type { BotPenguinClient, Envelope } from '../../../../src/core/client';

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

function logApiResponse(client: BotPenguinClient, label: string, envelope: unknown): void {
  client.debugResponse(label, envelope);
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

function extractAgentId(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const directId = record._id;
  if (typeof directId === 'string' && directId.length > 0) {
    return directId;
  }

  for (const key of ['agent', 'data', 'result', 'item']) {
    const nestedId = extractAgentId(record[key]);
    if (nestedId) {
      return nestedId;
    }
  }

  return undefined;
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

test.describe('AI Agents Automation smoke - agents APIs', () => {
  test('TC-AA-SMOKE-AGENTS-LIST: GET /ai-agents-automation/agents/list?page=1 returns the agent list envelope @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 list route was requested for smoke automation from a curl example and has no matching checked-in manual test-case row.',
    });

    const user = await userFactory('aa-smoke-list');
    let agentId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeAgentName('list'));
      agentId = createdAgent.agentId;

      const res = await user.client.get<Record<string, unknown>>(`${AA_PREFIX}/agents/list`, {
        params: { page: 1 },
      });
      logApiResponse(user.client, `GET ${AA_PREFIX}/agents/list?page=1 response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      expect(res.data).not.toBeUndefined();
      expect(JSON.stringify(res.data)).toContain(agentId);
    } finally {
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-AGENTS-CREATE: POST /ai-agents-automation/agents creates an agent with the live payload contract @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 create route was requested for smoke automation from a curl example; the created agent is deleted during cleanup.',
    });

    const user = await userFactory('aa-smoke-create');
    const agentName = makeAgentName('create');
    let agentId: string | undefined;

    try {
      const res = await user.client.post<Record<string, unknown>>(`${AA_PREFIX}/agents`, {
        data: agentCreateBody(agentName, {
          instruction: 'You are an agent. Just reply to the user queries.',
        }),
      });
      logApiResponse(user.client, `POST ${AA_PREFIX}/agents response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      expect(res.data).not.toBeUndefined();

      agentId = extractAgentId(res.data);
      expect(agentId).toBeTruthy();
      expect(JSON.stringify(res.data)).toContain(agentName);
    } finally {
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });

  test('TC-AA-SMOKE-AGENTS-DELETE: DELETE /ai-agents-automation/agents/{id} deletes a created agent @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 delete route was requested for smoke automation from a curl example; the test creates its own disposable agent before deleting it.',
    });

    const user = await userFactory('aa-smoke-delete');
    let agentId: string | undefined;

    try {
      const createdAgent = await createAgent(user.client, makeAgentName('delete'));
      agentId = createdAgent.agentId;

      const res = await deleteAgent(user.client, agentId);
      logApiResponse(user.client, `DELETE ${AA_PREFIX}/agents/${agentId} response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      agentId = undefined;
    } finally {
      await cleanupAgent(user.client, agentId, testInfo);
    }
  });
});
