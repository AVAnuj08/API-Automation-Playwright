/**
 * Scope: Telegram-automation smoke coverage for broadcast create/delete and bot-flow list APIs.
 * Spec source:
 * - User-provided live curls for:
 *   - POST /telegram-automation/broadcasts
 *   - DELETE /telegram-automation/broadcasts
 *   - GET /telegram-automation/flows/bot/{id}
 * - docs/api-documentation/api-endpoints.md
 *   - API-0487 (DELETE /telegram-automation/broadcasts)
 *   - API-0488 (POST /telegram-automation/broadcasts)
 *   - API-0494 (GET /telegram-automation/flows/bot/{id})
 *
 * Notes:
 * - The requested curls use the QA social-bot account and seeded Telegram bot data.
 * - Broadcast tests create a fresh broadcast and delete that exact id in teardown.
 * - GET /telegram-automation/broadcasts/{botId} is used only as verification support.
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
const BOT_ID = '667aa799bf2779a0e2c03477';
const FLOW_ID = '667aa79bbf2779a0e2c0347d';
const SEGMENT_IDS = ['68a6b776e68a5c71b6903a3e'];
const BROADCAST_MUTATION_ROUTE = '/telegram-automation/broadcasts';
const BROADCAST_LIST_ROUTE = `${BROADCAST_MUTATION_ROUTE}/${BOT_ID}`;
const FLOWS_BY_BOT_ROUTE = `/telegram-automation/flows/bot/${BOT_ID}`;
const TELEGRAM_HEADERS = {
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
      'Telegram broadcast smoke tests require QA_SOCIAL_BOT credentials. Expected either duplicated QA_SOCIAL_BOT_USER lines in .env or QA_SOCIAL_BOT_EMAIL/QA_SOCIAL_BOT_PASSWORD env vars.',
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

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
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

function extractFlowId(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  for (const key of ['_id', 'id', 'flowId']) {
    const direct = value[key];
    if (typeof direct === 'string' && direct.length > 0) {
      return direct;
    }
  }

  for (const nestedKey of ['data', 'result', 'item', 'flow']) {
    const nested = extractFlowId(value[nestedKey]);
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

  for (const key of ['data', 'items', 'docs', 'results', 'broadcasts', 'flows', 'records']) {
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

function collectFlowIds(value: unknown, seen: Set<string> = new Set()): string[] {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectFlowIds(item, seen);
    }
    return [...seen];
  }

  if (!isRecord(value)) {
    return [...seen];
  }

  const directId = extractFlowId(value);
  if (directId) {
    seen.add(directId);
  }

  for (const nested of Object.values(value)) {
    collectFlowIds(nested, seen);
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
    headers: TELEGRAM_HEADERS,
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
    headers: TELEGRAM_HEADERS,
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
    headers: TELEGRAM_HEADERS,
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
    annotate(testInfo, 'observed', `Cleanup deleted telegram broadcasts: ${uniqueIds.join(', ')}.`);
  } catch (error) {
    annotate(
      testInfo,
      'observed',
      `Best-effort cleanup for telegram broadcasts ${uniqueIds.join(', ')} failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    throw error;
  }
}

async function getFlowsByBot(client: BotPenguinClient): Promise<Envelope<unknown>> {
  const res = await client.get<unknown>(FLOWS_BY_BOT_ROUTE, {
    headers: TELEGRAM_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect(res.code).toBe(200);
  }
  return res;
}

test.describe('Telegram automation smoke - broadcast APIs', () => {
  test('BP-TC-16790: POST /telegram-automation/broadcasts creates a broadcast @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createdBroadcastIds = new Set<string>();
    const broadcastName = makeBroadcastName('tg-broadcast-create');

    try {
      const createRes = await createBroadcast(session.client, makeBroadcastBody(broadcastName));
      const broadcastId = extractBroadcastId(createRes.data);

      expectHealthyEnvelope(createRes);
      expect(broadcastId).toBeTruthy();
      createdBroadcastIds.add(broadcastId as string);
      expect(responseIncludes(createRes.data, broadcastName)).toBe(true);
      expect(responseIncludes(createRes.data, FLOW_ID)).toBe(true);
      expect(responseIncludes(createRes.data, BOT_ID)).toBe(true);
    } finally {
      await cleanupBroadcasts(session.client, createdBroadcastIds, testInfo);
      await session.dispose();
    }
  });

  test('BP-TC-16757: DELETE /telegram-automation/broadcasts removes the created broadcast @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createdBroadcastIds = new Set<string>();
    const broadcastName = makeBroadcastName('tg-broadcast-delete');

    try {
      const createRes = await createBroadcast(session.client, makeBroadcastBody(broadcastName));
      const broadcastId = extractBroadcastId(createRes.data);
      expect(broadcastId).toBeTruthy();
      createdBroadcastIds.add(broadcastId as string);

      const listAfterCreateRes = await getBroadcastsByBot(session.client);
      expect(collectBroadcastIds(listAfterCreateRes.data)).toContain(broadcastId as string);

      const deleteRes = await deleteBroadcasts(session.client, [broadcastId as string]);
      expectHealthyEnvelope(deleteRes);

      const listAfterDeleteRes = await getBroadcastsByBot(session.client);
      expect(collectBroadcastIds(listAfterDeleteRes.data)).not.toContain(broadcastId as string);
      expect(responseIncludes(listAfterDeleteRes.data, broadcastName)).toBe(false);
      createdBroadcastIds.delete(broadcastId as string);
    } finally {
      await cleanupBroadcasts(session.client, createdBroadcastIds, testInfo);
      await session.dispose();
    }
  });

  test('BP-TC-16997: GET /telegram-automation/flows/bot/{id} returns bot flows for the social-bot user @smoke @functional', async ({}) => {
    const session = await createSocialBotClient();

    try {
      const res = await getFlowsByBot(session.client);
      const list = findNestedArray(res.data) ?? [];

      expectHealthyEnvelope(res);
      expect(res.data).not.toBeUndefined();
      expect(Array.isArray(list)).toBe(true);
      expect(JSON.stringify(res.data).length).toBeGreaterThan(2);
      expect(collectFlowIds(res.data)).toContain(FLOW_ID);
      expect(responseIncludes(res.data, BOT_ID)).toBe(true);
    } finally {
      await session.dispose();
    }
  });
});
