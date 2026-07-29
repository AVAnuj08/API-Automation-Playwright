/**
 * Scope: Facebook-automation smoke coverage for auto-reply list/create/update/delete APIs.
 * Spec source:
 * - docs/test-cases/facebook-automation-service_test_cases.md
 *   - BP-TC-03993 (GET /auto-reply/bot/{bot})
 *   - BP-TC-04028 (POST /auto-reply/create)
 *   - BP-TC-04132 (PUT /auto-reply/{id})
 *   - BP-TC-04098 (DELETE /auto-reply/{id})
 *
 * Notes:
 * - The user requested these APIs to run specifically with the QA social-bot account.
 * - The checked-in `.env` currently stores the social-bot username and password as two
 *   repeated `QA_SOCIAL_BOT_USER=` lines, so this spec resolves that account directly
 *   from the raw `.env` file before falling back to split env vars.
 * - This lifecycle test creates an auto reply, updates it, and deletes it so the UI
 *   does not keep test-created auto-reply records.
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
const AUTO_REPLY_LIST_ROUTE = `/facebook-automation/auto-reply/bot/${BOT_ID}`;
const AUTO_REPLY_CREATE_ROUTE = '/facebook-automation/auto-reply/create';
const AUTO_REPLY_HEADERS = {
  Accept: '*/*',
  Credentials: 'include',
  Origin: 'https://e2-app.botpenguin.com',
  Referer: 'https://e2-app.botpenguin.com/',
};

type AnnotationSink = { annotations: Array<{ type: string; description?: string }> };

interface AutoReplyBody {
  postName: string;
  applicableOn: 'ALL' | 'POST';
  postId: string;
  replyIn: 'DIRECT_MESSAGE' | 'COMMENT';
  shouldAiReply: boolean;
  message: string;
  shouldRephraseMessage: boolean;
  _flowToTrigger: string;
  _persona?: string;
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
      'Facebook auto-reply smoke tests require QA_SOCIAL_BOT credentials. Expected either duplicated QA_SOCIAL_BOT_USER lines in .env or QA_SOCIAL_BOT_EMAIL/QA_SOCIAL_BOT_PASSWORD env vars.',
    );
  }

  return { username, password };
}

function makeAutoReplyBody(message: string, includePersona = true): AutoReplyBody {
  return {
    postName: '',
    applicableOn: 'ALL',
    postId: '',
    replyIn: 'DIRECT_MESSAGE',
    shouldAiReply: false,
    message,
    shouldRephraseMessage: false,
    _flowToTrigger: FLOW_ID,
    ...(includePersona ? { _persona: '' } : {}),
    _bot: BOT_ID,
  };
}

function extractAutoReplyId(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  for (const key of ['_id', 'id', 'autoReplyId']) {
    const direct = value[key];
    if (typeof direct === 'string' && direct.length > 0) {
      return direct;
    }
  }

  for (const nestedKey of ['data', 'result', 'item', 'autoReply', 'reply']) {
    const nested = extractAutoReplyId(value[nestedKey]);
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

  for (const key of ['data', 'items', 'docs', 'results', 'autoReplies', 'records']) {
    const nested = findNestedArray(value[key]);
    if (nested) {
      return nested;
    }
  }

  return undefined;
}

function collectAutoReplyIds(value: unknown, seen: Set<string> = new Set()): string[] {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectAutoReplyIds(item, seen);
    }
    return [...seen];
  }

  if (!isRecord(value)) {
    return [...seen];
  }

  const directId = extractAutoReplyId(value);
  if (directId) {
    seen.add(directId);
  }

  for (const nested of Object.values(value)) {
    collectAutoReplyIds(nested, seen);
  }

  return [...seen];
}

function findAutoReplyById(value: unknown, id: string): Record<string, unknown> | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findAutoReplyById(item, id);
      if (found) {
        return found;
      }
    }
    return undefined;
  }

  if (!isRecord(value)) {
    return undefined;
  }

  if (extractAutoReplyId(value) === id) {
    return value;
  }

  for (const nested of Object.values(value)) {
    const found = findAutoReplyById(nested, id);
    if (found) {
      return found;
    }
  }

  return undefined;
}

function responseIncludes(value: unknown, expected: string): boolean {
  return JSON.stringify(value).includes(expected);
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

async function createAutoReply(
  client: BotPenguinClient,
  body: AutoReplyBody,
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.post<Record<string, unknown>>(AUTO_REPLY_CREATE_ROUTE, {
    data: body,
    headers: AUTO_REPLY_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect([200, 201]).toContain(res.code);
  }
  expect(extractAutoReplyId(res.data)).toBeTruthy();
  return res;
}

async function updateAutoReply(
  client: BotPenguinClient,
  autoReplyId: string,
  body: AutoReplyBody,
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.put<Record<string, unknown>>(`/facebook-automation/auto-reply/${autoReplyId}`, {
    data: body,
    headers: AUTO_REPLY_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect(res.code).toBe(200);
  }
  return res;
}

async function deleteAutoReply(
  client: BotPenguinClient,
  autoReplyId: string,
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.delete<Record<string, unknown>>(`/facebook-automation/auto-reply/${autoReplyId}`, {
    headers: AUTO_REPLY_HEADERS,
  });
  expect(res.success === true || [200, 204].includes(res.code)).toBe(true);
  return res;
}

async function getAutoRepliesByBot(client: BotPenguinClient): Promise<Envelope<unknown>> {
  const res = await client.get<unknown>(AUTO_REPLY_LIST_ROUTE, {
    headers: AUTO_REPLY_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect(res.code).toBe(200);
  }
  return res;
}

async function cleanupAutoReply(
  client: BotPenguinClient,
  autoReplyId: string | undefined,
  testInfo: AnnotationSink,
): Promise<void> {
  if (!autoReplyId) {
    return;
  }

  try {
    await deleteAutoReply(client, autoReplyId);
    annotate(testInfo, 'observed', `Cleanup deleted facebook auto reply ${autoReplyId}.`);
  } catch (error) {
    annotate(
      testInfo,
      'observed',
      `Best-effort cleanup for facebook auto reply ${autoReplyId} failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    throw error;
  }
}

test.describe('Facebook automation smoke - auto-reply APIs', () => {
  test('BP-TC-03993: GET /auto-reply/bot/{bot} lists created auto reply @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createMessage = `Hi there qa-auto-reply-list-${Date.now()}`;
    let autoReplyId: string | undefined;

    try {
      const createRes = await createAutoReply(session.client, makeAutoReplyBody(createMessage));
      autoReplyId = extractAutoReplyId(createRes.data);
      expect(autoReplyId).toBeTruthy();

      const listAfterCreateRes = await getAutoRepliesByBot(session.client);
      const listAfterCreate = findNestedArray(listAfterCreateRes.data) ?? [];
      expect(Array.isArray(listAfterCreate)).toBe(true);
      expectNoSensitiveFields(listAfterCreateRes);
      expect(collectAutoReplyIds(listAfterCreateRes.data)).toContain(autoReplyId as string);
      expect(responseIncludes(listAfterCreateRes.data, createMessage)).toBe(true);
    } finally {
      await cleanupAutoReply(session.client, autoReplyId, testInfo);
      await session.dispose();
    }
  });

  test('BP-TC-04028: POST /auto-reply/create creates auto reply @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createMessage = `Hi there qa-auto-reply-create-${Date.now()}`;
    let autoReplyId: string | undefined;

    try {
      const createRes = await createAutoReply(session.client, makeAutoReplyBody(createMessage));
      autoReplyId = extractAutoReplyId(createRes.data);
      expect(autoReplyId).toBeTruthy();
      expectNoSensitiveFields(createRes);
      expect(responseIncludes(createRes.data, createMessage)).toBe(true);
      expect(responseIncludes(createRes.data, BOT_ID)).toBe(true);
      expect(responseIncludes(createRes.data, FLOW_ID)).toBe(true);
    } finally {
      await cleanupAutoReply(session.client, autoReplyId, testInfo);
      await session.dispose();
    }
  });

  test('BP-TC-04132: PUT /auto-reply/{id} updates created auto reply @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createMessage = `Hi there qa-auto-reply-update-${Date.now()}`;
    const updatedMessage = `${createMessage} updated`;
    let autoReplyId: string | undefined;

    try {
      const createRes = await createAutoReply(session.client, makeAutoReplyBody(createMessage));
      autoReplyId = extractAutoReplyId(createRes.data);
      expect(autoReplyId).toBeTruthy();

      const updateRes = await updateAutoReply(
        session.client,
        autoReplyId as string,
        makeAutoReplyBody(updatedMessage, false),
      );
      expectNoSensitiveFields(updateRes);
      expect(responseIncludes(updateRes.data, updatedMessage)).toBe(true);

      const listAfterUpdateRes = await getAutoRepliesByBot(session.client);
      const updatedAutoReply = findAutoReplyById(listAfterUpdateRes.data, autoReplyId as string);
      expect(updatedAutoReply).toBeTruthy();
      expect(responseIncludes(updatedAutoReply, updatedMessage)).toBe(true);
    } finally {
      await cleanupAutoReply(session.client, autoReplyId, testInfo);
      await session.dispose();
    }
  });

  test('BP-TC-04098: DELETE /auto-reply/{id} removes created auto reply @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createMessage = `Hi there qa-auto-reply-delete-${Date.now()}`;
    let autoReplyId: string | undefined;

    try {
      const createRes = await createAutoReply(session.client, makeAutoReplyBody(createMessage));
      autoReplyId = extractAutoReplyId(createRes.data);
      expect(autoReplyId).toBeTruthy();

      const deleteRes = await deleteAutoReply(session.client, autoReplyId as string);
      expectNoSensitiveFields(deleteRes);

      const listAfterDeleteRes = await getAutoRepliesByBot(session.client);
      expect(collectAutoReplyIds(listAfterDeleteRes.data)).not.toContain(autoReplyId as string);
      autoReplyId = undefined;
    } finally {
      await cleanupAutoReply(session.client, autoReplyId, testInfo);
      await session.dispose();
    }
  });
});
