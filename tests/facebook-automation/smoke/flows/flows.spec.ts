/**
 * Scope: Facebook-automation smoke coverage for flow list/by-id/create/update-name/delete APIs.
 * Spec source:
 * - User-provided live curls for:
 *   - GET /facebook-automation/flows/bot/{botId}
 *   - GET /facebook-automation/flows/flow/{flowId}
 *   - POST /facebook-automation/flows/flow
 *   - PUT /facebook-automation/flows/update-flowname
 *   - DELETE /facebook-automation/flows/flow/{flowId}
 *
 * Notes:
 * - The user requested these APIs to run specifically with the QA social-bot account.
 * - The checked-in `.env` currently stores the social-bot username and password as two
 *   repeated `QA_SOCIAL_BOT_USER=` lines, so this spec resolves that account directly
 *   from the raw `.env` file before falling back to split env vars.
 * - The lifecycle test creates a flow, updates that same flow name, and deletes that
 *   same flow in teardown so the UI does not keep test-created chatflow records.
 */

import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, request as pwRequest } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import type { Envelope } from '../../../../src/core/client';
import { test } from '../../../../src/core/fixtures';

const DEFAULT_BASE_URL = 'https://e2-api.botpenguin.com';
const SOCIAL_BOT_ENV_KEY = 'QA_SOCIAL_BOT_USER';
const BOT_ID = '6a58833ede28812270d8e2bc';
const SEEDED_FLOW_ID = '6a58833ede28812270d8e2cc';
const FLOWS_BY_BOT_ROUTE = `/facebook-automation/flows/bot/${BOT_ID}`;
const FLOW_ROUTE = '/facebook-automation/flows/flow';
const FLOW_NAME_UPDATE_ROUTE = '/facebook-automation/flows/update-flowname';
const APP_HEADERS = {
  Accept: '*/*',
  Credentials: 'include',
  Origin: 'https://e2-app.botpenguin.com',
  Referer: 'https://e2-app.botpenguin.com/',
};
const CANVAS_HEADERS = {
  Accept: '*/*',
  Origin: 'https://e2-canvas.botpenguin.com',
  Referer: 'https://e2-canvas.botpenguin.com/',
};

type AnnotationSink = { annotations: Array<{ type: string; description?: string }> };

interface FlowBody {
  name: string;
  _bot: string;
  questions: Array<{
    id: string;
    type: 'statement';
    name: 'statement';
    label: string;
    required: false;
    skip: false;
    back: false;
    delay: 1;
    validation: false;
    next: Record<string, never>;
  }>;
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
      'Facebook flows smoke tests require QA_SOCIAL_BOT credentials. Expected either duplicated QA_SOCIAL_BOT_USER lines in .env or QA_SOCIAL_BOT_EMAIL/QA_SOCIAL_BOT_PASSWORD env vars.',
    );
  }

  return { username, password };
}

function makeFlowName(prefix: string): string {
  return `qa-${prefix}-${Date.now()}`;
}

function makeFlowBody(name: string): FlowBody {
  return {
    name,
    _bot: BOT_ID,
    questions: [
      {
        id: randomUUID(),
        type: 'statement',
        name: 'statement',
        label: 'Welcome to the new chatflow',
        required: false,
        skip: false,
        back: false,
        delay: 1,
        validation: false,
        next: {},
      },
    ],
  };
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

  for (const key of ['data', 'items', 'docs', 'results', 'flows', 'records']) {
    const nested = findNestedArray(value[key]);
    if (nested) {
      return nested;
    }
  }

  return undefined;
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

function isDeleteLikeEnvelope(envelope: Envelope<unknown>): boolean {
  const message = typeof envelope.message === 'string' ? envelope.message.toLowerCase() : '';
  const dataText = JSON.stringify(envelope.data ?? {}).toLowerCase();

  return envelope.success === true
    && (
      typeof envelope.code !== 'number'
      || [200, 204].includes(envelope.code)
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

async function getFlowsByBot(client: BotPenguinClient): Promise<Envelope<unknown>> {
  const res = await client.get<unknown>(FLOWS_BY_BOT_ROUTE, {
    headers: APP_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect(res.code).toBe(200);
  }
  return res;
}

async function getFlowById(
  client: BotPenguinClient,
  flowId: string,
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.get<Record<string, unknown>>(`${FLOW_ROUTE}/${flowId}`, {
    headers: CANVAS_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect(res.code).toBe(200);
  }
  return res;
}

async function createFlow(
  client: BotPenguinClient,
  name: string,
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.post<Record<string, unknown>>(FLOW_ROUTE, {
    data: makeFlowBody(name),
    headers: APP_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect([200, 201]).toContain(res.code);
  }
  expect(extractFlowId(res.data)).toBeTruthy();
  return res;
}

async function updateFlowName(
  client: BotPenguinClient,
  flowId: string,
  name: string,
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.put<Record<string, unknown>>(FLOW_NAME_UPDATE_ROUTE, {
    data: { name, _id: flowId },
    headers: APP_HEADERS,
  });
  expect(res.success).toBe(true);
  if (typeof res.code === 'number') {
    expect(res.code).toBe(200);
  }
  return res;
}

async function deleteFlow(
  client: BotPenguinClient,
  flowId: string,
): Promise<Envelope<Record<string, unknown>>> {
  const res = await client.delete<Record<string, unknown>>(`${FLOW_ROUTE}/${flowId}`, {
    data: { id: flowId },
    headers: APP_HEADERS,
  });
  expect(isDeleteLikeEnvelope(res)).toBe(true);
  return res;
}

async function cleanupFlow(
  client: BotPenguinClient,
  flowId: string | undefined,
  testInfo: AnnotationSink,
): Promise<void> {
  if (!flowId) {
    return;
  }

  try {
    await deleteFlow(client, flowId);
    annotate(testInfo, 'observed', `Cleanup deleted facebook flow ${flowId}.`);
  } catch (error) {
    annotate(
      testInfo,
      'observed',
      `Best-effort cleanup for facebook flow ${flowId} failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    throw error;
  }
}

test.describe('Facebook automation smoke - flows APIs', () => {
  test('TC-FB-FLOWS-LIST: GET /facebook-automation/flows/bot/{botId} returns flows for the social-bot user @smoke @functional', async ({}) => {
    const session = await createSocialBotClient();

    try {
      const res = await getFlowsByBot(session.client);
      const list = findNestedArray(res.data) ?? [];

      expect(res.data).not.toBeUndefined();
      expect(Array.isArray(list)).toBe(true);
      expect(JSON.stringify(res.data).length).toBeGreaterThan(2);
      expectNoSensitiveFields(res);
      expect(collectFlowIds(res.data)).toContain(SEEDED_FLOW_ID);
    } finally {
      await session.dispose();
    }
  });

  test('TC-FB-FLOWS-GET-BY-ID: GET /facebook-automation/flows/flow/{flowId} returns the seeded flow @smoke @functional', async ({}) => {
    const session = await createSocialBotClient();

    try {
      const res = await getFlowById(session.client, SEEDED_FLOW_ID);

      expect(res.data).not.toBeUndefined();
      expectNoSensitiveFields(res);
      expect(extractFlowId(res.data) ?? JSON.stringify(res.data)).toContain(SEEDED_FLOW_ID);
    } finally {
      await session.dispose();
    }
  });

  test('TC-FB-FLOWS-CREATE: POST /facebook-automation/flows/flow creates a flow @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const flowName = makeFlowName('fb-flow-create');
    let flowId: string | undefined;

    try {
      const createRes = await createFlow(session.client, flowName);
      flowId = extractFlowId(createRes.data);

      expect(flowId).toBeTruthy();
      expectNoSensitiveFields(createRes);
      expect(responseIncludes(createRes.data, flowName)).toBe(true);
      expect(responseIncludes(createRes.data, BOT_ID)).toBe(true);
    } finally {
      await cleanupFlow(session.client, flowId, testInfo);
      await session.dispose();
    }
  });

  test('TC-FB-FLOWS-LIFECYCLE: create, update name, and delete the same Facebook flow @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const flowName = makeFlowName('fb-flow-lifecycle');
    const updatedFlowName = `${flowName}-updated`;
    let flowId: string | undefined;

    try {
      const createRes = await createFlow(session.client, flowName);
      flowId = extractFlowId(createRes.data);
      expect(flowId).toBeTruthy();

      const updateRes = await updateFlowName(session.client, flowId as string, updatedFlowName);
      expectNoSensitiveFields(updateRes);
      if (!responseIncludes(updateRes.data, updatedFlowName)) {
        annotate(
          testInfo,
          'observed',
          'PUT /facebook-automation/flows/update-flowname returns success on E2 without echoing the updated name in its response payload.',
        );
      }

      const getUpdatedRes = await getFlowById(session.client, flowId as string);
      expect(responseIncludes(getUpdatedRes.data, updatedFlowName)).toBe(true);

      const deleteRes = await deleteFlow(session.client, flowId as string);
      expectNoSensitiveFields(deleteRes);

      const listAfterDeleteRes = await getFlowsByBot(session.client);
      expect(collectFlowIds(listAfterDeleteRes.data)).not.toContain(flowId as string);
      flowId = undefined;
    } finally {
      await cleanupFlow(session.client, flowId, testInfo);
      await session.dispose();
    }
  });
});
