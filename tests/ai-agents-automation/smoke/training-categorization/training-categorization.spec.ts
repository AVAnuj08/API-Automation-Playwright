/**
 * Scope: AI agents automation smoke coverage for training categorization lookup APIs.
 * Spec source: User-requested live curl example for E2 on July 17, 2026.
 *
 * Notes:
 * - The checked-in manual/API docs do not currently include this exact training categorization route.
 * - This is a read-only GET check against a known E2 agent id.
 */

import { test, expect } from '../../../../src/core/fixtures';
import { AA_PREFIX } from '../../../../src/helpers/agent-helpers';
import type { BotPenguinClient, Envelope } from '../../../../src/core/client';

const KNOWN_AGENT_ID = '6a59be8c9ad0fb6ee0e24499';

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

function expectHealthyCategorizationEnvelope(envelope: Envelope<unknown>): void {
  expect(typeof envelope.success).toBe('boolean');
  if (typeof envelope.code === 'number') {
    expect(envelope.code).not.toBeGreaterThanOrEqual(500);
  }
  if (typeof envelope.message !== 'undefined') {
    expect(typeof envelope.message).toBe('string');
  }
  expectNoSensitiveFields(envelope);

  if (envelope.success) {
    expect(envelope.data).not.toBeUndefined();
  }
}

test.describe('AI Agents Automation smoke - training categorization APIs', () => {
  test('TC-AA-SMOKE-TRAINING-CATEGORIZATION-GET: GET /ai-agents-automation/training/categorization/{agentId} returns the categorization envelope @smoke @functional', async ({ api }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 training categorization route was requested for smoke automation from a curl example and has no matching checked-in manual test-case row.',
    });

    const path = `${AA_PREFIX}/training/categorization/${KNOWN_AGENT_ID}`;
    const res = await api.get<Record<string, unknown>>(path);
    logApiResponse(api, `GET ${path} response`, res);

    expectHealthyCategorizationEnvelope(res);
    expect(res.success).toBe(true);
  });
});
