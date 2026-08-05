/**
 * Scope: AI agents automation smoke coverage for installation lookup APIs.
 * Spec source: User-requested live curl examples for E2 on July 17, 2026.
 *
 * Notes:
 * - The checked-in manual/API docs do not currently include these installation routes.
 * - These are read-only GET checks against a known E2 installation/agent id.
 */

import { test, expect } from '../../../../src/core/fixtures';
import { AA_PREFIX } from '../../../../src/helpers/agent-helpers';
import type { BotPenguinClient, Envelope } from '../../../../src/core/client';

const KNOWN_INSTALLATION_ID = '6a59be8c9ad0fb6ee0e24499';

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

function expectHealthyInstallationEnvelope(envelope: Envelope<unknown>): void {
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

test.describe('AI Agents Automation smoke - agent installation APIs', () => {
  test('TC-AA-SMOKE-INSTALLATION-GET: GET /ai-agents-automation/installation/{id} returns the installation envelope @smoke @functional', async ({ api }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 route was requested for smoke automation from a curl example and has no matching checked-in manual test-case row.',
    });

    const path = `${AA_PREFIX}/installation/${KNOWN_INSTALLATION_ID}`;
    const res = await api.get<Record<string, unknown>>(path);
    logApiResponse(api, `GET ${path} response`, res);

    expectHealthyInstallationEnvelope(res);
  });

  test('TC-AA-SMOKE-INSTALLATION-WHATSAPP-PROFILE: GET /ai-agents-automation/installation/whatsapp-profile/{id} returns the WhatsApp profile envelope @smoke @functional', async ({ api }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 17, 2026: this live E2 WhatsApp profile installation route was requested for smoke automation from a curl example and has no matching checked-in manual test-case row.',
    });

    const path = `${AA_PREFIX}/installation/whatsapp-profile/${KNOWN_INSTALLATION_ID}`;
    const res = await api.get<Record<string, unknown>>(path);
    logApiResponse(api, `GET ${path} response`, res);

    expectHealthyInstallationEnvelope(res);
  });
});
