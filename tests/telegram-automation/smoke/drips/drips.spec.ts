/**
 * Scope: Telegram-automation smoke coverage for drip create/list/delete APIs.
 * Spec source:
 * - User-provided live curls for:
 *   - POST /telegram-automation/drips
 *   - DELETE /telegram-automation/drips
 * - docs/test-cases/telegram-automation-service_test_cases.md
 *   - BP-TC-16895 (DELETE /telegram-automation/drips)
 *   - BP-TC-16928 (POST /telegram-automation/drips)
 *   - BP-TC-16962 (GET /telegram-automation/drips/{botId})
 * - docs/api-documentation/api-endpoints.md
 *   - API-0491 (DELETE /telegram-automation/drips)
 *   - API-0492 (POST /telegram-automation/drips)
 *   - API-0493 (GET /telegram-automation/drips/{botId})
 *
 * Notes:
 * - The requested curls use the QA social-bot account and seeded Telegram bot data.
 * - Every create flow tracks the returned drip id and deletes it in finally.
 * - DELETE verification uses GET /telegram-automation/drips/{botId} so cleanup is
 *   confirmed against the bot's visible campaign list.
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
const SEGMENT_ID = '68a6b776e68a5c71b6903a3e';
const DRIPS_ROUTE = '/telegram-automation/drips';
const DRIPS_BY_BOT_ROUTE = `${DRIPS_ROUTE}/${BOT_ID}`;
const APP_ORIGIN = 'https://e2-app.botpenguin.com';
const DRIP_HEADERS = {
  Accept: '*/*',
  Credentials: 'include',
  Origin: APP_ORIGIN,
  Referer: `${APP_ORIGIN}/`,
};

type AnnotationSink = { annotations: Array<{ type: string; description?: string }> };
type AppliedOn = 'SEGMENT' | 'NEW_SUBSCRIBER';

interface DripStep {
  frequencyType: 'HOURS';
  sentAfter: number;
  _flow: string;
}

interface DripBody {
  name: string;
  appliedOn: AppliedOn;
  startDate?: string;
  _segment?: string;
  sendTemplateAfter: DripStep[];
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
      'Telegram drips smoke tests require QA_SOCIAL_BOT credentials. Expected either duplicated QA_SOCIAL_BOT_USER lines in .env or QA_SOCIAL_BOT_EMAIL/QA_SOCIAL_BOT_PASSWORD env vars.',
    );
  }

  return { username, password };
}

function makeDripName(prefix: string): string {
  return `qa-${prefix}-${Date.now()}`;
}

function futureStartDate(): string {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
}

function makeDripStep(): DripStep {
  return {
    frequencyType: 'HOURS',
    sentAfter: 1,
    _flow: FLOW_ID,
  };
}

function makeSegmentDripBody(name: string): DripBody {
  return {
    name,
    appliedOn: 'SEGMENT',
    startDate: futureStartDate(),
    _segment: SEGMENT_ID,
    sendTemplateAfter: [makeDripStep()],
    _bot: BOT_ID,
  };
}

function makeNewSubscriberDripBody(name: string): DripBody {
  return {
    name,
    appliedOn: 'NEW_SUBSCRIBER',
    sendTemplateAfter: [makeDripStep()],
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

function findNestedArray(value: unknown): unknown[] | undefined {
  if (Array.isArray(value)) {
    return value;
  }

  if (!isRecord(value)) {
    return undefined;
  }

  for (const key of ['data', 'items', 'docs', 'results', 'drips', 'records']) {
    const nested = findNestedArray(value[key]);
    if (nested) {
      return nested;
    }
  }

  return undefined;
}

function hasPaginationMetadata(value: unknown, meta?: unknown): boolean {
  for (const candidate of [value, meta]) {
    if (!isRecord(candidate)) {
      continue;
    }

    const keys = Object.keys(candidate);
    if (['page', 'totalPages', 'totalCount', 'nextPage', 'limit'].some((key) => keys.includes(key))) {
      return true;
    }
  }

  return false;
}

function extractDripId(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  for (const key of ['_id', 'id', 'dripId']) {
    const direct = value[key];
    if (typeof direct === 'string' && direct.length > 0) {
      return direct;
    }
  }

  for (const nestedKey of ['data', 'result', 'item', 'drip', 'campaign']) {
    const nested = extractDripId(value[nestedKey]);
    if (nested) {
      return nested;
    }
  }

  return undefined;
}

function collectDripIds(value: unknown, seen: Set<string> = new Set()): string[] {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectDripIds(item, seen);
    }
    return [...seen];
  }

  if (!isRecord(value)) {
    return [...seen];
  }

  const directId = extractDripId(value);
  if (directId) {
    seen.add(directId);
  }

  for (const nested of Object.values(value)) {
    collectDripIds(nested, seen);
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

async function getDripsByBot(client: BotPenguinClient): Promise<Envelope<unknown>> {
  const res = await client.get<unknown>(DRIPS_BY_BOT_ROUTE, {
    headers: DRIP_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect(res.code).toBe(200);
  }
  return res;
}

async function createDrip(
  client: BotPenguinClient,
  body: DripBody,
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.post<Record<string, unknown>>(DRIPS_ROUTE, {
    data: body,
    headers: DRIP_HEADERS,
  });

  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect([200, 201]).toContain(res.code);
  }
  expect(extractDripId(res.data)).toBeTruthy();

  return res;
}

async function deleteDrips(
  client: BotPenguinClient,
  ids: string[],
): Promise<Envelope<Record<string, unknown>>> {
  const uniqueIds = [...new Set(ids.filter((id) => id.trim().length > 0))];
  const res = await client.delete<Record<string, unknown>>(DRIPS_ROUTE, {
    data: { ids: uniqueIds },
    headers: DRIP_HEADERS,
  });

  expect(deleteSucceeded(res)).toBe(true);
  return res;
}

async function cleanupDrips(
  client: BotPenguinClient,
  ids: Iterable<string>,
  testInfo: AnnotationSink,
): Promise<void> {
  const uniqueIds = [...new Set([...ids].filter((id) => id.trim().length > 0))];
  if (uniqueIds.length === 0) {
    return;
  }

  try {
    await deleteDrips(client, uniqueIds);
    const listRes = await getDripsByBot(client);
    for (const id of uniqueIds) {
      expect(collectDripIds(listRes.data)).not.toContain(id);
    }
    annotate(testInfo, 'observed', `Cleanup deleted telegram drips: ${uniqueIds.join(', ')}.`);
  } catch (error) {
    annotate(
      testInfo,
      'observed',
      `Best-effort cleanup for telegram drips ${uniqueIds.join(', ')} failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    throw error;
  }
}

test.describe('Telegram automation smoke - drips APIs', () => {
  test('BP-TC-16962: GET /telegram-automation/drips/{botId} returns drip campaigns for the social-bot user @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createdDripIds = new Set<string>();

    try {
      const dripName = makeDripName('tg-drip-list');
      const createRes = await createDrip(session.client, makeNewSubscriberDripBody(dripName));
      const dripId = extractDripId(createRes.data);
      expect(dripId).toBeTruthy();
      createdDripIds.add(dripId as string);

      const res = await getDripsByBot(session.client);
      const list = findNestedArray(res.data) ?? [];

      expectHealthyEnvelope(res);
      expect(res.data).not.toBeUndefined();
      expect(Array.isArray(list)).toBe(true);
      expect(hasPaginationMetadata(res.data, res.meta) || Array.isArray(list)).toBe(true);
      expect(collectDripIds(res.data)).toContain(dripId as string);
      expect(responseIncludes(res.data, dripName)).toBe(true);
    } finally {
      await cleanupDrips(session.client, createdDripIds, testInfo);
      await session.dispose();
    }
  });

  test('BP-TC-16928: POST /telegram-automation/drips creates a SEGMENT drip campaign @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createdDripIds = new Set<string>();

    try {
      const dripName = makeDripName('tg-drip-segment');
      const createRes = await createDrip(session.client, makeSegmentDripBody(dripName));
      const dripId = extractDripId(createRes.data);

      expectHealthyEnvelope(createRes);
      expect(dripId).toBeTruthy();
      createdDripIds.add(dripId as string);
      expect(responseIncludes(createRes.data, dripName)).toBe(true);
      expect(responseIncludes(createRes.data, 'SEGMENT')).toBe(true);
      expect(responseIncludes(createRes.data, SEGMENT_ID)).toBe(true);
      expect(responseIncludes(createRes.data, FLOW_ID)).toBe(true);
      expect(responseIncludes(createRes.data, BOT_ID)).toBe(true);
    } finally {
      await cleanupDrips(session.client, createdDripIds, testInfo);
      await session.dispose();
    }
  });

  test('BP-TC-16928: POST /telegram-automation/drips creates a NEW_SUBSCRIBER drip campaign @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createdDripIds = new Set<string>();

    try {
      const dripName = makeDripName('tg-drip-new-subscriber');
      const createRes = await createDrip(session.client, makeNewSubscriberDripBody(dripName));
      const dripId = extractDripId(createRes.data);

      expectHealthyEnvelope(createRes);
      expect(dripId).toBeTruthy();
      createdDripIds.add(dripId as string);
      expect(responseIncludes(createRes.data, dripName)).toBe(true);
      expect(responseIncludes(createRes.data, 'NEW_SUBSCRIBER')).toBe(true);
      expect(responseIncludes(createRes.data, FLOW_ID)).toBe(true);
      expect(responseIncludes(createRes.data, BOT_ID)).toBe(true);
    } finally {
      await cleanupDrips(session.client, createdDripIds, testInfo);
      await session.dispose();
    }
  });

  test('BP-TC-16895: DELETE /telegram-automation/drips removes the created drip campaign @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createdDripIds = new Set<string>();

    try {
      const dripName = makeDripName('tg-drip-delete');
      const createRes = await createDrip(session.client, makeNewSubscriberDripBody(dripName));
      const dripId = extractDripId(createRes.data);
      expect(dripId).toBeTruthy();
      createdDripIds.add(dripId as string);

      const listAfterCreateRes = await getDripsByBot(session.client);
      expect(collectDripIds(listAfterCreateRes.data)).toContain(dripId as string);

      const deleteRes = await deleteDrips(session.client, [dripId as string]);
      expectHealthyEnvelope(deleteRes);

      const listAfterDeleteRes = await getDripsByBot(session.client);
      expect(collectDripIds(listAfterDeleteRes.data)).not.toContain(dripId as string);
      expect(responseIncludes(listAfterDeleteRes.data, dripName)).toBe(false);
      createdDripIds.delete(dripId as string);
    } finally {
      await cleanupDrips(session.client, createdDripIds, testInfo);
      await session.dispose();
    }
  });
});
