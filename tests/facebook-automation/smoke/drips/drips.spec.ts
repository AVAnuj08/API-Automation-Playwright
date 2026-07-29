/**
 * Scope: Facebook-automation smoke coverage for drip create/delete APIs.
 * Spec source:
 * - User-provided live curls for:
 *   - POST /facebook-automation/drips
 *   - DELETE /facebook-automation/drips
 * - docs/test-cases/facebook-automation-service_test_cases.md
 *   - BP-TC-04166 (DELETE /drips/)
 *   - BP-TC-04199 (POST /drips/)
 * - docs/api-documentation/api-endpoints.md
 *   - API-0234 (DELETE /drips)
 *   - API-0235 (POST /drips)
 *
 * Notes:
 * - The user requested these APIs to run specifically with the QA social-bot account.
 * - The checked-in `.env` currently stores the social-bot username and password as two
 *   repeated `QA_SOCIAL_BOT_USER=` lines, so this spec resolves that account directly
 *   from the raw `.env` file before falling back to split env vars.
 * - Every POST scenario deletes the created drip in finally through DELETE /facebook-automation/drips.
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
const SEGMENT_ID = '68a6b776e68a5c71b6903a3e';
const DRIPS_ROUTE = '/facebook-automation/drips';
const APP_ORIGIN = 'https://e2-app.botpenguin.com';
const DRIP_HEADERS = {
  Accept: '*/*',
  Credentials: 'include',
  Origin: APP_ORIGIN,
  Referer: `${APP_ORIGIN}/`,
};

type AnnotationSink = { annotations: Array<{ type: string; description?: string }> };
type AppliedOn = 'NEW_SUBSCRIBER' | 'SEGMENT' | 'APPOINTMENT_REMINDER';
type ExitRuleType = 'COMPLETION' | 'CUSTOM_RULE';
type ReminderType = 'BEFORE_APPOINTMENT' | 'AFTER_BOOKING';

interface DripStep {
  frequencyType: 'HOURS';
  sentAfter: number;
  _flow: string;
  reminderType?: ReminderType;
}

interface CustomExitRule {
  key: 'name' | 'email';
  value: string;
  condition: 'IS' | 'IS-NOT';
  ruleType: 'NAME' | 'EMAIL';
  andOrCondition: 'AND';
}

interface DripBody {
  name: string;
  appliedOn: AppliedOn;
  appliedSubType?: 'APPOINTMENT' | 'BOOKING';
  startDate?: string;
  _segment?: string;
  exitRuleType: ExitRuleType;
  sendTemplateAfter: DripStep[];
  configuredCustomExitRules?: CustomExitRule[][];
  _bot: string;
}

interface DripScenario {
  title: string;
  buildBody: (ts: number) => DripBody;
  expectedFragments: string[];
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
      'Facebook drips smoke tests require QA_SOCIAL_BOT credentials. Expected either duplicated QA_SOCIAL_BOT_USER lines in .env or QA_SOCIAL_BOT_EMAIL/QA_SOCIAL_BOT_PASSWORD env vars.',
    );
  }

  return { username, password };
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

function dripStep(reminderType?: ReminderType): DripStep {
  return {
    frequencyType: 'HOURS',
    sentAfter: 1,
    _flow: FLOW_ID,
    ...(reminderType ? { reminderType } : {}),
  };
}

function datedStartDate(ts: number): string {
  return new Date(ts + 24 * 60 * 60 * 1000).toISOString();
}

const DRIP_SCENARIOS: DripScenario[] = [
  {
    title: 'NEW_SUBSCRIBER completion drip',
    buildBody: (ts) => ({
      name: `qa-fb-drip-new-subscriber-${ts}`,
      appliedOn: 'NEW_SUBSCRIBER',
      exitRuleType: 'COMPLETION',
      sendTemplateAfter: [dripStep()],
      _bot: BOT_ID,
    }),
    expectedFragments: ['NEW_SUBSCRIBER', 'COMPLETION'],
  },
  {
    title: 'SEGMENT completion drip',
    buildBody: (ts) => ({
      name: `qa-fb-drip-segment-${ts}`,
      appliedOn: 'SEGMENT',
      startDate: datedStartDate(ts),
      _segment: SEGMENT_ID,
      exitRuleType: 'COMPLETION',
      sendTemplateAfter: [dripStep()],
      _bot: BOT_ID,
    }),
    expectedFragments: ['SEGMENT', SEGMENT_ID, 'COMPLETION'],
  },
  {
    title: 'APPOINTMENT reminder completion drip',
    buildBody: (ts) => ({
      name: `qa-fb-drip-appointment-${ts}`,
      appliedOn: 'APPOINTMENT_REMINDER',
      appliedSubType: 'APPOINTMENT',
      exitRuleType: 'COMPLETION',
      sendTemplateAfter: [dripStep('BEFORE_APPOINTMENT')],
      _bot: BOT_ID,
    }),
    expectedFragments: ['APPOINTMENT_REMINDER', 'APPOINTMENT', 'BEFORE_APPOINTMENT'],
  },
  {
    title: 'BOOKING reminder custom-rule drip',
    buildBody: (ts) => ({
      name: `qa-fb-drip-booking-custom-${ts}`,
      appliedOn: 'APPOINTMENT_REMINDER',
      appliedSubType: 'BOOKING',
      exitRuleType: 'CUSTOM_RULE',
      sendTemplateAfter: [dripStep('AFTER_BOOKING')],
      configuredCustomExitRules: [[{
        key: 'name',
        value: 'Okay',
        condition: 'IS',
        ruleType: 'NAME',
        andOrCondition: 'AND',
      }]],
      _bot: BOT_ID,
    }),
    expectedFragments: ['APPOINTMENT_REMINDER', 'BOOKING', 'CUSTOM_RULE', 'AFTER_BOOKING', 'Okay'],
  },
  {
    title: 'NEW_SUBSCRIBER custom-rule drip',
    buildBody: (ts) => ({
      name: `qa-fb-drip-new-subscriber-custom-${ts}`,
      appliedOn: 'NEW_SUBSCRIBER',
      exitRuleType: 'CUSTOM_RULE',
      sendTemplateAfter: [dripStep()],
      configuredCustomExitRules: [[{
        key: 'name',
        value: 'Test',
        condition: 'IS-NOT',
        ruleType: 'NAME',
        andOrCondition: 'AND',
      }]],
      _bot: BOT_ID,
    }),
    expectedFragments: ['NEW_SUBSCRIBER', 'CUSTOM_RULE', 'IS-NOT', 'Test'],
  },
  {
    title: 'SEGMENT custom-rule email drip',
    buildBody: (ts) => ({
      name: `qa-fb-drip-segment-email-custom-${ts}`,
      appliedOn: 'SEGMENT',
      startDate: datedStartDate(ts),
      _segment: SEGMENT_ID,
      exitRuleType: 'CUSTOM_RULE',
      sendTemplateAfter: [dripStep()],
      configuredCustomExitRules: [[{
        key: 'email',
        value: 'Test',
        condition: 'IS-NOT',
        ruleType: 'EMAIL',
        andOrCondition: 'AND',
      }]],
      _bot: BOT_ID,
    }),
    expectedFragments: ['SEGMENT', SEGMENT_ID, 'CUSTOM_RULE', 'EMAIL', 'IS-NOT'],
  },
];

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
    annotate(testInfo, 'observed', `Cleanup deleted facebook drips: ${uniqueIds.join(', ')}.`);
  } catch (error) {
    annotate(
      testInfo,
      'observed',
      `Best-effort cleanup for facebook drips ${uniqueIds.join(', ')} failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    throw error;
  }
}

async function expectCreateScenario(
  scenario: DripScenario,
  testInfo: AnnotationSink,
): Promise<void> {
  const session = await createSocialBotClient();
  const createdDripIds = new Set<string>();

  try {
    const body = scenario.buildBody(Date.now());
    const createRes = await createDrip(session.client, body);
    const dripId = extractDripId(createRes.data);

    expect(dripId).toBeTruthy();
    createdDripIds.add(dripId as string);
    expectNoSensitiveFields(createRes);
    expect(responseIncludes(createRes.data, body.name)).toBe(true);
    expect(responseIncludes(createRes.data, BOT_ID)).toBe(true);
    expect(responseIncludes(createRes.data, FLOW_ID)).toBe(true);
    for (const fragment of scenario.expectedFragments) {
      expect(responseIncludes(createRes.data, fragment)).toBe(true);
    }
  } finally {
    await cleanupDrips(session.client, createdDripIds, testInfo);
    await session.dispose();
  }
}

test.describe.configure({ mode: 'serial' });

test.describe('Facebook automation smoke - drips APIs', () => {
  test('BP-TC-04199: POST /facebook-automation/drips creates NEW_SUBSCRIBER completion drip @smoke @functional @destructive', async ({}, testInfo) => {
    await expectCreateScenario(DRIP_SCENARIOS[0], testInfo);
  });

  test('BP-TC-04199: POST /facebook-automation/drips creates SEGMENT completion drip @smoke @functional @destructive', async ({}, testInfo) => {
    await expectCreateScenario(DRIP_SCENARIOS[1], testInfo);
  });

  test('BP-TC-04199: POST /facebook-automation/drips creates APPOINTMENT reminder completion drip @smoke @functional @destructive', async ({}, testInfo) => {
    await expectCreateScenario(DRIP_SCENARIOS[2], testInfo);
  });

  test('BP-TC-04199: POST /facebook-automation/drips creates BOOKING reminder custom-rule drip @smoke @functional @destructive', async ({}, testInfo) => {
    await expectCreateScenario(DRIP_SCENARIOS[3], testInfo);
  });

  test('BP-TC-04199: POST /facebook-automation/drips creates NEW_SUBSCRIBER custom-rule drip @smoke @functional @destructive', async ({}, testInfo) => {
    await expectCreateScenario(DRIP_SCENARIOS[4], testInfo);
  });

  test('BP-TC-04199: POST /facebook-automation/drips creates SEGMENT custom-rule email drip @smoke @functional @destructive', async ({}, testInfo) => {
    await expectCreateScenario(DRIP_SCENARIOS[5], testInfo);
  });

  test('BP-TC-04166: DELETE /facebook-automation/drips removes a created drip @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createSocialBotClient();
    const createdDripIds = new Set<string>();

    try {
      const body = DRIP_SCENARIOS[0].buildBody(Date.now());
      const createRes = await createDrip(session.client, body);
      const dripId = extractDripId(createRes.data);

      expect(dripId).toBeTruthy();
      createdDripIds.add(dripId as string);

      const deleteRes = await deleteDrips(session.client, [dripId as string]);
      expectNoSensitiveFields(deleteRes);
      createdDripIds.delete(dripId as string);
    } finally {
      await cleanupDrips(session.client, createdDripIds, testInfo);
      await session.dispose();
    }
  });
});
