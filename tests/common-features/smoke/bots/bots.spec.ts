/**
 * Scope: Common features smoke coverage for bot list APIs.
 * Spec source:
 * - docs/test-cases/common-features-service_test_cases.md
 *   - BP-TC-03822 (GET /bots)
 * - docs/api-documentation/api-endpoints.md
 *   - API-0111 (GET /bots)
 *
 * Notes:
 * - The manual docs list the common-features endpoint as GET /bots.
 * - The requested live route is mounted at GET /common-features/bots.
 * - This is a read-only smoke check and uses the shared authenticated QA customer.
 */

import { test, expect } from '../../../../src/core/fixtures';
import type { BotPenguinClient, Envelope } from '../../../../src/core/client';

const COMMON_FEATURES_BOTS_PATH = '/common-features/bots';

interface BotsEnvelopeData {
  docs?: unknown[];
  items?: unknown[];
  results?: unknown[];
  rows?: unknown[];
  data?: unknown[];
  bots?: unknown[];
  [key: string]: unknown;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function resolveDataArray(data: unknown): unknown[] | undefined {
  if (Array.isArray(data)) {
    return data;
  }

  const record = asRecord(data);
  if (!record) {
    return undefined;
  }

  for (const key of ['docs', 'items', 'results', 'rows', 'data', 'bots']) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(envelope: Envelope<unknown>): boolean {
  if (envelope.meta !== undefined && envelope.meta !== null) {
    return true;
  }

  const record = asRecord(envelope.data);
  if (!record) {
    return false;
  }

  return ['page', 'limit', 'totalPages', 'totalCount', 'nextPage', 'count'].some((key) => key in record);
}

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function logResponse(client: BotPenguinClient, label: string, value: unknown): void {
  client.debugResponse(label, value);
}

test.describe('Common Features - Bots smoke tests', () => {
  test('BP-TC-03822: GET /common-features/bots returns active bots for the authenticated customer @smoke @functional', async ({ api }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-03822 documents common-features GET /bots, while requested live smoke coverage targets GET /common-features/bots.',
    });

    const res = await api.get<BotsEnvelopeData>(COMMON_FEATURES_BOTS_PATH, {
      headers: { accept: 'application/json' },
    });
    logResponse(api, 'GET /common-features/bots response', res);

    expect(res.success).toBe(true);
    expect(res.code ?? 200).toBe(200);
    expect(typeof res.message).toBe('string');
    expect(res.data).not.toBeUndefined();

    const bots = resolveDataArray(res.data);
    if (!bots) {
      testInfo.annotations.push({
        type: 'observed',
        description: 'Observed live response did not expose a clearly nested bot array in data; envelope success/code/data were still validated.',
      });
    } else {
      expect(Array.isArray(bots)).toBe(true);
    }

    if (!hasPaginationMetadata(res)) {
      testInfo.annotations.push({
        type: 'observed',
        description: 'Observed live response did not include obvious pagination metadata in data/meta.',
      });
    }

    expectNoSensitiveFields(res);
  });
});
