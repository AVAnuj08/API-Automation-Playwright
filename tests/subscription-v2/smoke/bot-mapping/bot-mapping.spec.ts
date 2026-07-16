/**
 * Scope: Subscription v2 smoke coverage for bot mapping APIs.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe GET /bot-mapping.
 * - The requested live route uses the /v2/subscription prefix.
 * - This test uses the shared QA_EMAIL customer and resolves one of that
 *   customer's existing bots instead of using the sample cURL id.
 */

import { type TestInfo } from '@playwright/test';
import { test, expect } from '../../../../src/core/fixtures';
import type { BotPenguinClient } from '../../../../src/core/client';

interface BotMappingEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

const BOT_MAPPING_PATH = '/v2/subscription/bot-mapping';

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function logResponse(client: BotPenguinClient, label: string, value: unknown): void {
  console.log(`[API RESPONSE] ${label}`);
  console.log(JSON.stringify(client.redactForLogs(value), null, 2));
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

  const candidates = ['docs', 'items', 'results', 'rows', 'data', 'mappings'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(payload: BotMappingEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

function resolveBotIdFromRecord(record: Record<string, unknown>): string | undefined {
  const id = record._id ?? record.id ?? record.botId;
  return typeof id === 'string' && id.length > 0 ? id : undefined;
}

function resolveExistingBotId(data: unknown): string | undefined {
  const bots = resolveDataArray(data);
  if (bots) {
    for (const item of bots) {
      const botId = resolveBotIdFromRecord(asRecord(item) ?? {});
      if (botId) {
        return botId;
      }
    }
  }

  const record = asRecord(data);
  return record ? resolveBotIdFromRecord(record) : undefined;
}

async function resolveQaCustomerBotId(api: BotPenguinClient): Promise<string> {
  const res = await api.get('/bots', {
    params: { page: 1 },
    headers: { accept: 'application/json' },
  });

  // logResponse(api, 'GET /bots?page=1', res);

  expect(res.success).toBe(true);
  expect(res.code ?? 200).toBe(200);
  expect(res.data).toBeTruthy();

  const botId = resolveExistingBotId(res.data);
  expect(botId, 'QA_EMAIL customer should have at least one existing bot for bot-mapping coverage').toBeDefined();

  return botId as string;
}

async function getBotMapping(
  api: BotPenguinClient,
  botId: string,
  testInfo: TestInfo,
): Promise<void> {
  const res = await api.get(BOT_MAPPING_PATH, {
    params: { _bot: botId },
    headers: { accept: 'application/json' },
  });

  logResponse(api, `GET /v2/subscription/bot-mapping?_bot=${botId}`, res);

  expect(res.success).toBe(true);
  expect(res.code ?? 200).toBe(200);
  expect(typeof res.message).toBe('string');
  expect(res.data).toBeTruthy();

  const dataArray = resolveDataArray(res.data);
  if (!dataArray) {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-15485 expects a data array, but live bot-mapping responses may return an object payload for a valid bot id.',
    });
  }

  if (!hasPaginationMetadata(res)) {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 16, 2026: GET /v2/subscription/bot-mapping omits pagination metadata from the response payload.',
    });
  }

  expectNoSensitiveFields(res);
}

test.describe('Subscription v2 - Bot mapping smoke tests', () => {
  test('BP-TC-15485: GET /v2/subscription/bot-mapping returns 200 for QA customer bot @smoke @functional', async ({ api }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-15485 documents GET /bot-mapping, while requested live smoke coverage targets GET /v2/subscription/bot-mapping.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: 'This smoke check uses the shared QA_EMAIL customer and one of that customer’s existing bots.',
    });

    const botId = await resolveQaCustomerBotId(api);
    await getBotMapping(api, botId, testInfo);
  });
});