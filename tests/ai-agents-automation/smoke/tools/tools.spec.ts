/**
 * Scope: AI agents automation smoke coverage for tools list APIs.
 * Spec source: User-requested live curl example for E2 on July 17, 2026.
 *
 * Notes:
 * - The checked-in manual/API docs do not currently include this tools route.
 * - This is a read-only GET check using the shared customer token fixture.
 */

import { test, expect } from '../../../../src/core/fixtures';
import { AA_PREFIX } from '../../../../src/helpers/agent-helpers';
import type { Envelope } from '../../../../src/core/client';

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function expectHealthyToolsEnvelope(envelope: Envelope<unknown>): void {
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

test.describe('AI Agents Automation smoke - tools APIs', () => {
  test('TC-AA-SMOKE-TOOLS-LIST: GET /ai-agents-automation/tools?page=1&limit=50 returns the tools envelope @smoke @functional', async ({ api }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 tools route was requested for smoke automation from a curl example and has no matching checked-in manual test-case row.',
    });

    const res = await api.get<Record<string, unknown>>(`${AA_PREFIX}/tools`, {
      params: {
        page: 1,
        limit: 50,
      },
    });
    api.debugResponse(`GET ${AA_PREFIX}/tools?page=1&limit=50 response`, res);

    expectHealthyToolsEnvelope(res);
    expect(res.success).toBe(true);
    expect(res.data).not.toBeUndefined();
  });
});
