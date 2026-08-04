/**
 * Scope: Telegram-automation smoke coverage for bot list, get-by-id, create, and delete APIs.
 * Spec source:
 * - User-provided live curls for:
 *   - GET /telegram-automation
 *   - GET /telegram-automation/bot/{id}
 *   - POST /telegram-automation/v2/create-telegram-bot
 *   - DELETE /telegram-automation/bot/{id}
 * - docs/api-documentation/api-endpoints.md
 *   - API-0484 (GET /telegram-automation)
 *   - API-0485 (GET /telegram-automation/bot/{id})
 *
 * Notes:
 * - Read-only list/by-id coverage uses the QA social-bot account requested by the curls.
 * - Create/delete coverage uses disposable customer users and deletes every created bot
 *   before teardown so the customer UI remains clean.
 * - The v2 create route and DELETE /telegram-automation/bot/{id} are live curl routes
 *   and do not currently have exact checked-in API documentation rows.
 */

import { expect, request as pwRequest } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import type { Envelope } from '../../../../src/core/client';
import { test } from '../../../../src/core/fixtures';

const DEFAULT_BASE_URL = 'https://e2-api.botpenguin.com';
const SOCIAL_BOT_ENV_KEY = 'QA_SOCIAL_BOT_USER';
const TELEGRAM_AUTOMATION_ROUTE = '/telegram-automation';
const TELEGRAM_BOT_ROUTE = `${TELEGRAM_AUTOMATION_ROUTE}/bot`;
const TELEGRAM_BOT_CREATE_ROUTE = `${TELEGRAM_AUTOMATION_ROUTE}/v2/create-telegram-bot`;
const SEEDED_SOCIAL_BOT_ID = '652640bca15f814f4a34823b';
const TELEGRAM_HEADERS = {
  Accept: '*/*',
  Credentials: 'include',
  Origin: 'https://e2-app.botpenguin.com',
  Referer: 'https://e2-app.botpenguin.com/',
};

type AnnotationSink = { annotations: Array<{ type: string; description?: string }> };

function annotate(testInfo: AnnotationSink, type: string, description: string): void {
  testInfo.annotations.push({ type, description });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readRepeatedEnvValues(key: string): string[] {
  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) {
    return [];
  }

  return readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith(`${key}=`))
    .map((line) => line.slice(key.length + 1).trim())
    .filter((value) => value.length > 0);
}

function resolveSocialBotCredentials(): { username: string; password: string } {
  const repeatedValues = readRepeatedEnvValues(SOCIAL_BOT_ENV_KEY);
  if (repeatedValues.length >= 2) {
    return {
      username: repeatedValues[0],
      password: repeatedValues[1],
    };
  }

  const username = process.env.QA_SOCIAL_BOT_EMAIL
    ?? process.env.QA_SOCIAL_BOT_USERNAME
    ?? process.env.QA_SOCIAL_BOT_USER;
  const password = process.env.QA_SOCIAL_BOT_PASSWORD;

  if (!username || !password) {
    throw new Error(
      'Telegram bot smoke tests require QA_SOCIAL_BOT credentials. Expected either duplicated QA_SOCIAL_BOT_USER lines in .env or QA_SOCIAL_BOT_EMAIL/QA_SOCIAL_BOT_PASSWORD env vars.',
    );
  }

  return { username, password };
}

function makeBotName(prefix: string): string {
  return `qa-${prefix}-${Date.now()}`;
}

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function findNestedArray(value: unknown): unknown[] | undefined {
  if (Array.isArray(value)) {
    return value;
  }

  if (!isRecord(value)) {
    return undefined;
  }

  for (const key of ['data', 'items', 'docs', 'results', 'bots', 'records']) {
    const nested = findNestedArray(value[key]);
    if (nested) {
      return nested;
    }
  }

  return undefined;
}

function extractBotId(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  for (const key of ['_id', 'id', 'botId', '_bot']) {
    const direct = value[key];
    if (typeof direct === 'string' && direct.length > 0) {
      return direct;
    }
  }

  for (const nestedKey of ['bot', 'data', 'result', 'item']) {
    const nested = extractBotId(value[nestedKey]);
    if (nested) {
      return nested;
    }
  }

  return undefined;
}

function collectBotIds(value: unknown, seen: Set<string> = new Set()): string[] {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectBotIds(item, seen);
    }
    return [...seen];
  }

  if (!isRecord(value)) {
    return [...seen];
  }

  const directId = extractBotId(value);
  if (directId) {
    seen.add(directId);
  }

  for (const nested of Object.values(value)) {
    collectBotIds(nested, seen);
  }

  return [...seen];
}

function responseIncludes(value: unknown, expected: string): boolean {
  return JSON.stringify(value).includes(expected);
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

function deleteSucceeded(res: Envelope<unknown>): boolean {
  const message = typeof res.message === 'string' ? res.message.toLowerCase() : '';
  const dataText = JSON.stringify(res.data ?? {}).toLowerCase();

  return res.success === true
    && (
      typeof res.code !== 'number'
      || [200, 204].includes(res.code)
      || message.includes('deleted')
      || dataText.includes('deleted')
    );
}

async function createSocialBotClient(): Promise<{ client: BotPenguinClient; dispose: () => Promise<void> }> {
  const baseURL = process.env.E2_BASE_URL ?? DEFAULT_BASE_URL;
  const ctx = await pwRequest.newContext({
    baseURL,
    extraHTTPHeaders: {
      'Content-Type': 'application/json',
    },
  });

  const creds = resolveSocialBotCredentials();
  const auth = new AuthHelper(ctx, {
    baseURL,
    username: creds.username,
    password: creds.password,
  });

  return {
    client: new BotPenguinClient(ctx, auth, baseURL),
    dispose: async () => {
      await ctx.dispose();
    },
  };
}

async function createTelegramBot(
  client: BotPenguinClient,
  name: string,
  useCase = 'lead-qualification',
): Promise<Envelope<Record<string, unknown>>> {
  return client.post<Record<string, unknown>>(TELEGRAM_BOT_CREATE_ROUTE, {
    headers: TELEGRAM_HEADERS,
    data: { name, useCase },
  });
}

async function deleteTelegramBot(
  client: BotPenguinClient,
  botId: string,
): Promise<Envelope<Record<string, unknown>>> {
  return client.delete<Record<string, unknown>>(`${TELEGRAM_BOT_ROUTE}/${botId}`, {
    headers: TELEGRAM_HEADERS,
    data: { id: botId },
  });
}

async function cleanupTelegramBot(
  client: BotPenguinClient,
  botId: string | undefined,
  testInfo: AnnotationSink,
): Promise<void> {
  if (!botId) {
    return;
  }

  try {
    const deleteRes = await deleteTelegramBot(client, botId);
    if (!deleteSucceeded(deleteRes)) {
      throw new Error(`DELETE ${TELEGRAM_BOT_ROUTE}/${botId} returned code=${deleteRes.code} success=${String(deleteRes.success)} msg="${deleteRes.message}".`);
    }

    const listRes = await client.get<unknown>(TELEGRAM_AUTOMATION_ROUTE, {
      headers: TELEGRAM_HEADERS,
    });
    expect(collectBotIds(listRes.data)).not.toContain(botId);
    annotate(testInfo, 'observed', `Cleanup deleted telegram bot ${botId}.`);
  } catch (error) {
    throw new Error(
      `Cleanup failed for telegram bot ${botId}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

test.describe('Telegram automation smoke - bots APIs', () => {
  test('BP-TC-16652: GET /telegram-automation returns connected bots for the social-bot user @smoke @functional', async ({}) => {
    const session = await createSocialBotClient();

    try {
      const res = await session.client.get<unknown>(TELEGRAM_AUTOMATION_ROUTE, {
        headers: TELEGRAM_HEADERS,
      });

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      // expect(res.code).toBe(200);
      expect(res.data).not.toBeUndefined();
      expect(findNestedArray(res.data)).toBeTruthy();
      expect(collectBotIds(res.data)).toContain(SEEDED_SOCIAL_BOT_ID);
    } finally {
      await session.dispose();
    }
  });

  test('BP-TC-16687: GET /telegram-automation/bot/{id} returns the seeded social-bot telegram bot @smoke @functional', async ({}) => {
    const session = await createSocialBotClient();

    try {
      const res = await session.client.get<Record<string, unknown>>(`${TELEGRAM_BOT_ROUTE}/${SEEDED_SOCIAL_BOT_ID}`, {
        headers: TELEGRAM_HEADERS,
      });

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      // expect(res.code).toBe(200);
      expect(res.data).not.toBeUndefined();
      expect(responseIncludes(res.data, SEEDED_SOCIAL_BOT_ID)).toBe(true);
    } finally {
      await session.dispose();
    }
  });

  test('TC-TG-SMOKE-BOTS-CREATE: POST /telegram-automation/v2/create-telegram-bot creates a bot and cleanup deletes it @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90_000);
    annotate(
      testInfo,
      'observed',
      'Observed on August 3, 2026: this live E2 create route was requested for smoke automation from a curl example; the created bot is deleted during cleanup.',
    );

    const user = await userFactory('tg-bot-create');
    const botName = makeBotName('tg-create');
    let botId: string | undefined;

    try {
      const createRes = await createTelegramBot(user.client, botName);

      expectHealthyEnvelope(createRes);
      expect(createRes.success).toBe(true);
      if (typeof createRes.code === 'number') {
        expect([200, 201]).toContain(createRes.code);
      }
      expect(createRes.data).not.toBeUndefined();
      expect(responseIncludes(createRes.data, botName)).toBe(true);
      expect(responseIncludes(createRes.data, 'lead-qualification')).toBe(true);

      botId = extractBotId(createRes.data);
      expect(botId).toBeTruthy();
    } finally {
      await cleanupTelegramBot(user.client, botId, testInfo);
    }
  });

  test('TC-TG-SMOKE-BOTS-DELETE: DELETE /telegram-automation/bot/{id} removes a created telegram bot @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90_000);
    annotate(
      testInfo,
      'observed',
      'Observed on August 3, 2026: this live E2 delete route was requested for smoke automation from a curl example; the test creates and deletes its own customer bot.',
    );

    const user = await userFactory('tg-bot-delete');
    const botName = makeBotName('tg-delete');
    let botId: string | undefined;

    try {
      const createRes = await createTelegramBot(user.client, botName);
      expectHealthyEnvelope(createRes);
      expect(createRes.success).toBe(true);

      botId = extractBotId(createRes.data);
      expect(botId).toBeTruthy();

      const listAfterCreateRes = await user.client.get<unknown>(TELEGRAM_AUTOMATION_ROUTE, {
        headers: TELEGRAM_HEADERS,
      });
      expect(collectBotIds(listAfterCreateRes.data)).toContain(botId as string);

      const deleteRes = await deleteTelegramBot(user.client, botId as string);
      expectHealthyEnvelope(deleteRes);
      expect(deleteSucceeded(deleteRes)).toBe(true);

      const listAfterDeleteRes = await user.client.get<unknown>(TELEGRAM_AUTOMATION_ROUTE, {
        headers: TELEGRAM_HEADERS,
      });
      expect(collectBotIds(listAfterDeleteRes.data)).not.toContain(botId as string);
      expect(responseIncludes(listAfterDeleteRes.data, botName)).toBe(false);
      botId = undefined;
    } finally {
      await cleanupTelegramBot(user.client, botId, testInfo);
    }
  });
});
