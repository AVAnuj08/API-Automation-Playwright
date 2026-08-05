/**
 * Scope: Facebook-automation smoke coverage for bot list/by-id/create/delete APIs.
 * Spec source:
 * - User-provided live curls for:
 *   - GET /facebook-automation/bots
 *   - GET /facebook-automation/bots/bot/{id}
 *   - POST /facebook-automation/bot/v2
 *   - DELETE /facebook-automation/bots/bot/{id}
 *
 * Notes:
 * - The user requested these APIs to run specifically with the QA social-bot account.
 * - The checked-in `.env` currently stores the social-bot username and password as two
 *   repeated `QA_SOCIAL_BOT_USER=` lines, so this spec resolves that account directly
 *   from the raw `.env` file before falling back to split env vars.
 * - Create and delete coverage use a freshly-created bot and delete that same bot so
 *   the UI does not keep test-created Facebook bot records.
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
const SEEDED_BOT_ID = '6a58833ede28812270d8e2bc';
const BOTS_LIST_ROUTE = '/facebook-automation/bots';
const BOT_BY_ID_ROUTE = '/facebook-automation/bots/bot';
const BOT_CREATE_ROUTE = '/facebook-automation/bot/v2';
const BOT_HEADERS = {
  Accept: '*/*',
  Credentials: 'include',
  Origin: 'https://e2-app.botpenguin.com',
  Referer: 'https://e2-app.botpenguin.com/',
};
const DELETE_REASON_BODY = {
  rating: 'string',
  reason: 'string',
  description: 'string',
};

type AnnotationSink = { annotations: Array<{ type: string; description?: string }> };

interface FacebookBotCreateBody {
  name: string;
  useCase: string;
  trainBotDetails: {
    domain: string;
    fileUrl: string;
    fileName: string;
  };
  generalSettings: {
    revisitTriggerKeywords: string[];
    sessionExpiry: {
      onEndChat: boolean;
      expirationWindow: string;
      postEndChatSessionMessage: string;
    };
    unavailabilityMessage: string;
  };
}

function annotate(testInfo: AnnotationSink, type: string, description: string): void {
  testInfo.annotations.push({ type, description });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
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
      'Facebook bots smoke tests require QA_SOCIAL_BOT credentials. Expected either duplicated QA_SOCIAL_BOT_USER lines in .env or QA_SOCIAL_BOT_EMAIL/QA_SOCIAL_BOT_PASSWORD env vars.',
    );
  }

  return { username, password };
}

function makeBotName(prefix: string): string {
  return `qa-${prefix}-${Date.now()}`;
}

function makeFacebookBotCreateBody(name: string): FacebookBotCreateBody {
  return {
    name,
    useCase: 'customer-support',
    trainBotDetails: {
      domain: '',
      fileUrl: '',
      fileName: '',
    },
    generalSettings: {
      revisitTriggerKeywords: ['start using bot'],
      sessionExpiry: {
        onEndChat: false,
        expirationWindow: '1',
        postEndChatSessionMessage: "If you have more questions or need assistance, here's what you can do next: \n\n To *restart the chat*, simply type 'start using bot' and hit enter. This will take you back to the beginning of our conversation flow.",
      },
      unavailabilityMessage: 'Sorry, no team members are online now. Please contact back after sometime.',
    },
  };
}

function extractBotId(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  for (const key of ['_id', 'id', 'botId']) {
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

async function getBots(client: BotPenguinClient): Promise<Envelope<unknown>> {
  const res = await client.get<unknown>(BOTS_LIST_ROUTE, {
    headers: BOT_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect(res.code).toBe(200);
  }
  return res;
}

async function getBotById(client: BotPenguinClient, botId: string): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.get<Record<string, unknown>>(`${BOT_BY_ID_ROUTE}/${botId}`, {
    headers: { ...BOT_HEADERS, Accept: 'application/json' },
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect(res.code).toBe(200);
  }
  return res;
}

async function createFacebookBot(
  client: BotPenguinClient,
  name: string,
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.post<Record<string, unknown>>(BOT_CREATE_ROUTE, {
    data: makeFacebookBotCreateBody(name),
    headers: BOT_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect([200, 201]).toContain(res.code);
  }
  expect(extractBotId(res.data)).toBeTruthy();
  return res;
}

async function deleteFacebookBot(
  client: BotPenguinClient,
  botId: string,
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.delete<Record<string, unknown>>(`${BOT_BY_ID_ROUTE}/${botId}`, {
    data: DELETE_REASON_BODY,
    headers: { ...BOT_HEADERS, Accept: 'application/json' },
  });
  expect(deleteSucceeded(res)).toBe(true);
  return res;
}

async function cleanupFacebookBot(
  client: BotPenguinClient,
  botId: string | undefined,
  testInfo: AnnotationSink,
): Promise<void> {
  if (!botId) {
    return;
  }

  try {
    await deleteFacebookBot(client, botId);
    annotate(testInfo, 'observed', `Cleanup deleted facebook bot ${botId}.`);
  } catch (error) {
    annotate(
      testInfo,
      'observed',
      `Best-effort cleanup for facebook bot ${botId} failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    throw error;
  }
}

test.describe('Facebook automation smoke - bots APIs', () => {
  test('TC-FB-BOTS-LIST: GET /facebook-automation/bots returns bots for the social-bot user @smoke @functional', async ({}) => {
    const session = await createSocialBotClient();

    try {
      const res = await getBots(session.client);
      const list = findNestedArray(res.data) ?? [];

      expect(res.data).not.toBeUndefined();
      expect(Array.isArray(list)).toBe(true);
      expect(JSON.stringify(res.data).length).toBeGreaterThan(2);
      expectNoSensitiveFields(res);
      expect(collectBotIds(res.data)).toContain(SEEDED_BOT_ID);
    } finally {
      await session.dispose();
    }
  });

  test('TC-FB-BOTS-GET-BY-ID: GET /facebook-automation/bots/bot/{id} returns the seeded bot @smoke @functional', async ({}) => {
    const session = await createSocialBotClient();

    try {
      const res = await getBotById(session.client, SEEDED_BOT_ID);

      expect(res.data).not.toBeUndefined();
      expectNoSensitiveFields(res);
      expect(extractBotId(res.data) ?? JSON.stringify(res.data)).toContain(SEEDED_BOT_ID);
    } finally {
      await session.dispose();
    }
  });

  test('TC-FB-BOTS-CREATE: POST /facebook-automation/bot/v2 creates a Facebook bot @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const botName = makeBotName('fb-bot-create');
    let botId: string | undefined;

    try {
      const res = await createFacebookBot(session.client, botName);
      botId = extractBotId(res.data);

      expect(botId).toBeTruthy();
      expectNoSensitiveFields(res);
      expect(responseIncludes(res.data, botName)).toBe(true);
      expect(responseIncludes(res.data, 'customer-support')).toBe(true);
    } finally {
      await cleanupFacebookBot(session.client, botId, testInfo);
      await session.dispose();
    }
  });

  test('TC-FB-BOTS-DELETE: DELETE /facebook-automation/bots/bot/{id} removes the created Facebook bot @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const botName = makeBotName('fb-bot-delete');
    let botId: string | undefined;

    try {
      const createRes = await createFacebookBot(session.client, botName);
      botId = extractBotId(createRes.data);
      expect(botId).toBeTruthy();

      const deleteRes = await deleteFacebookBot(session.client, botId as string);
      expectNoSensitiveFields(deleteRes);

      const listAfterDeleteRes = await getBots(session.client);
      expect(collectBotIds(listAfterDeleteRes.data)).not.toContain(botId as string);
      botId = undefined;
    } finally {
      await cleanupFacebookBot(session.client, botId, testInfo);
      await session.dispose();
    }
  });
});
