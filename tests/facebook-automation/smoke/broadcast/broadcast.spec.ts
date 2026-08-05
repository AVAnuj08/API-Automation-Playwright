/**
 * Scope: Facebook-automation smoke coverage for broadcast list/create/delete APIs.
 * Spec source:
 * - User-provided live curls for:
 *   - GET /facebook-automation/broadcasts/{botId}
 *   - POST /facebook-automation/broadcasts
 *   - DELETE /facebook-automation/broadcasts
 * - docs/api-documentation/api-endpoints.md
 *   - API-0230 (DELETE /broadcasts)
 *   - API-0231 (POST /broadcasts)
 *   - API-0233 (GET /broadcasts/{botId})
 *
 * Notes:
 * - The user requested these APIs to run specifically with the QA social-bot account.
 * - The checked-in `.env` currently stores the social-bot username and password as two
 *   repeated `QA_SOCIAL_BOT_USER=` lines, so this spec resolves that account directly
 *   from the raw `.env` file before falling back to split env vars.
 * - Delete coverage creates a fresh broadcast, deletes that exact broadcast id through
 *   the bulk delete API, and verifies the id is absent from the bot's broadcast list.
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
const BOT_ID = '6a58833ede28812270d8e2bc';
const FLOW_ID = '6a58833ede28812270d8e2cc';
const SEGMENT_IDS = ['68a6b776e68a5c71b6903a3e'];
const BROADCAST_LIST_ROUTE = `/facebook-automation/broadcasts/${BOT_ID}`;
const BROADCAST_MUTATION_ROUTE = '/facebook-automation/broadcasts';
const BROADCAST_HEADERS = {
  Accept: '*/*',
  Credentials: 'include',
  Origin: 'https://e2-app.botpenguin.com',
  Referer: 'https://e2-app.botpenguin.com/',
};

type AnnotationSink = { annotations: Array<{ type: string; description?: string }> };

interface BroadcastBody {
  name: string;
  _flow: string;
  _segments: string[];
  whenToSend: 'NOW';
  _bot: string;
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
      'Facebook broadcast smoke tests require QA_SOCIAL_BOT credentials. Expected either duplicated QA_SOCIAL_BOT_USER lines in .env or QA_SOCIAL_BOT_EMAIL/QA_SOCIAL_BOT_PASSWORD env vars.',
    );
  }

  return { username, password };
}

function makeBroadcastName(prefix: string): string {
  return `qa-${prefix}-${Date.now()}`;
}

function makeBroadcastBody(name: string): BroadcastBody {
  return {
    name,
    _flow: FLOW_ID,
    _segments: SEGMENT_IDS,
    whenToSend: 'NOW',
    _bot: BOT_ID,
  };
}

function extractBroadcastId(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  for (const key of ['_id', 'id', 'broadcastId']) {
    const direct = value[key];
    if (typeof direct === 'string' && direct.length > 0) {
      return direct;
    }
  }

  for (const nestedKey of ['data', 'result', 'item', 'broadcast']) {
    const nested = extractBroadcastId(value[nestedKey]);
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

  for (const key of ['data', 'items', 'docs', 'results', 'broadcasts', 'records']) {
    const nested = findNestedArray(value[key]);
    if (nested) {
      return nested;
    }
  }

  return undefined;
}

function collectBroadcastIds(value: unknown, seen: Set<string> = new Set()): string[] {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectBroadcastIds(item, seen);
    }
    return [...seen];
  }

  if (!isRecord(value)) {
    return [...seen];
  }

  const directId = extractBroadcastId(value);
  if (directId) {
    seen.add(directId);
  }

  for (const nested of Object.values(value)) {
    collectBroadcastIds(nested, seen);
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

async function getBroadcastsByBot(client: BotPenguinClient): Promise<Envelope<unknown>> {
  const res = await client.get<unknown>(BROADCAST_LIST_ROUTE, {
    headers: BROADCAST_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect(res.code).toBe(200);
  }
  return res;
}

async function createBroadcast(
  client: BotPenguinClient,
  body: BroadcastBody,
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.post<Record<string, unknown>>(BROADCAST_MUTATION_ROUTE, {
    data: body,
    headers: BROADCAST_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect([200, 201]).toContain(res.code);
  }
  expect(extractBroadcastId(res.data)).toBeTruthy();
  return res;
}

async function deleteBroadcasts(
  client: BotPenguinClient,
  ids: string[],
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.delete<Record<string, unknown>>(BROADCAST_MUTATION_ROUTE, {
    data: { ids },
    headers: BROADCAST_HEADERS,
  });
  expect(deleteSucceeded(res)).toBe(true);
  return res;
}

async function cleanupBroadcasts(
  client: BotPenguinClient,
  ids: Iterable<string>,
  testInfo: AnnotationSink,
): Promise<void> {
  const uniqueIds = [...new Set([...ids].filter((id) => id.trim().length > 0))];
  if (uniqueIds.length === 0) {
    return;
  }

  try {
    await deleteBroadcasts(client, uniqueIds);
    annotate(testInfo, 'observed', `Cleanup deleted facebook broadcasts: ${uniqueIds.join(', ')}.`);
  } catch (error) {
    annotate(
      testInfo,
      'observed',
      `Best-effort cleanup for facebook broadcasts ${uniqueIds.join(', ')} failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    throw error;
  }
}

test.describe('Facebook automation smoke - broadcast APIs', () => {
  test('API-0233: GET /facebook-automation/broadcasts/{botId} returns broadcasts for the social-bot user @smoke @functional', async ({}) => {
    const session = await createSocialBotClient();

    try {
      const res = await getBroadcastsByBot(session.client);
      const list = findNestedArray(res.data) ?? [];

      expect(res.data).not.toBeUndefined();
      expect(Array.isArray(list)).toBe(true);
      expectNoSensitiveFields(res);
    } finally {
      await session.dispose();
    }
  });

  test('API-0231: POST /facebook-automation/broadcasts creates a broadcast @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createdBroadcastIds = new Set<string>();
    const broadcastName = makeBroadcastName('fb-broadcast-create');

    try {
      const createRes = await createBroadcast(session.client, makeBroadcastBody(broadcastName));
      const broadcastId = extractBroadcastId(createRes.data);

      expect(broadcastId).toBeTruthy();
      createdBroadcastIds.add(broadcastId as string);
      expectNoSensitiveFields(createRes);
      expect(responseIncludes(createRes.data, broadcastName)).toBe(true);
      expect(responseIncludes(createRes.data, FLOW_ID)).toBe(true);
      expect(responseIncludes(createRes.data, BOT_ID)).toBe(true);
    } finally {
      await cleanupBroadcasts(session.client, createdBroadcastIds, testInfo);
      await session.dispose();
    }
  });

  test('API-0230: DELETE /facebook-automation/broadcasts removes the created broadcast @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createdBroadcastIds = new Set<string>();
    const broadcastName = makeBroadcastName('fb-broadcast-delete');

    try {
      const createRes = await createBroadcast(session.client, makeBroadcastBody(broadcastName));
      const broadcastId = extractBroadcastId(createRes.data);
      expect(broadcastId).toBeTruthy();
      createdBroadcastIds.add(broadcastId as string);

      const listAfterCreateRes = await getBroadcastsByBot(session.client);
      expect(collectBroadcastIds(listAfterCreateRes.data)).toContain(broadcastId as string);

      const deleteRes = await deleteBroadcasts(session.client, [broadcastId as string]);
      expectNoSensitiveFields(deleteRes);

      const listAfterDeleteRes = await getBroadcastsByBot(session.client);
      expect(collectBroadcastIds(listAfterDeleteRes.data)).not.toContain(broadcastId as string);
      expect(responseIncludes(listAfterDeleteRes.data, broadcastName)).toBe(false);
      createdBroadcastIds.delete(broadcastId as string);
    } finally {
      await cleanupBroadcasts(session.client, createdBroadcastIds, testInfo);
      await session.dispose();
    }
  });
});
