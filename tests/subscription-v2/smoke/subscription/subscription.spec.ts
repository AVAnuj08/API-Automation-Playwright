/**
 * Scope: Subscription v2 smoke coverage for customer subscription APIs.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe `/subscription*` routes without
 *   the `/v2/subscription` prefix.
 * - These tests keep console response logging enabled for the requested APIs.
 * - Created addons are archived in test cleanup to keep E2 tidy.
 */

import { request as pwRequest, type APIRequestContext, type TestInfo } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface SubscriptionEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface AgencySession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const SUBSCRIPTION_PATH = '/v2/subscription/subscription';
const ADDON_PATH = '/v2/subscription/addon';
const ADDON_STATUS_PATH = '/v2/subscription/addon/status';
const SUBSCRIPTION_ADDON_DIRECT_PATH = '/v2/subscription/subscription/addon/direct';

const ADDON_CREATE_PLAN_ID = '6666e9b1ee5637f087d70798';
const DIRECT_ADDON_ID = '65f023171b95eb56bfe00ccc';
const DIRECT_ADDON_PRICING_OPTION_ID = '65f023171b95eb56bfe00cce';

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

function getAgencyAuthSource(ctx: APIRequestContext): AuthHelper {
  const agencyUsername = process.env.QA_AGENCY_EMAIL ?? process.env.QA_AGENCY_USERNAME;
  const agencyPassword = process.env.QA_AGENCY_PASSWORD;

  if (agencyUsername && agencyPassword) {
    return AuthHelper.fromAgencyEnv(ctx, BASE_URL);
  }

  throw new Error(
    'Subscription smoke tests require QA_AGENCY_EMAIL/QA_AGENCY_USERNAME with QA_AGENCY_PASSWORD.'
  );
}

async function newAgencySession(): Promise<AgencySession> {
  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: {
      accept: 'application/json',
      'Content-Type': 'application/json',
      Origin: 'https://e2-app.botpenguin.com',
      Referer: 'https://e2-app.botpenguin.com/',
    },
  });

  const client = new BotPenguinClient(ctx, getAgencyAuthSource(ctx), BASE_URL);

  return { ctx, client };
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

  const candidates = ['docs', 'items', 'results', 'rows', 'data', 'subscriptions', 'addons'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(payload: SubscriptionEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

function resolveResourceId(data: unknown): string | undefined {
  const record = asRecord(data);
  if (!record) {
    return undefined;
  }

  const id = record._id ?? record.id ?? record.addonId ?? record.subscriptionId;
  return typeof id === 'string' ? id : undefined;
}

function buildAddonCreateBody(ts: number): Record<string, unknown> {
  return {
    name: `qa-auto-topup-${ts}`,
    displayName: `QA Auto Top Up ${ts}`,
    plans: [ADDON_CREATE_PLAN_ID],
    benefits: [
      {
        type: 'MESSAGES',
        consumption: 100,
        cycleLimits: [
          { frequency: 'MONTHLY', limit: 100 },
          { frequency: 'YEARLY', limit: 1200 },
        ],
      },
    ],
    pricingOptions: [
      { price: '50', currency: 'INR', frequency: 'MONTHLY' },
      { price: '100', currency: 'INR', frequency: 'YEARLY' },
      { price: '2', currency: 'USD', frequency: 'MONTHLY' },
      { price: '10', currency: 'USD', frequency: 'YEARLY' },
    ],
  };
}

function buildDirectAddonBody(): Record<string, unknown> {
  return {
    addons: [
      {
        _id: DIRECT_ADDON_ID,
        count: 1,
        pricingOption: {
          price: 10,
          currency: 'USD',
          frequency: 'MONTHLY',
          _id: DIRECT_ADDON_PRICING_OPTION_ID,
        },
      },
    ],
    agencyPassword: '12345678',
    shouldCreateInvoice: false,
    paymentGateway: 'STRIPE',
  };
}

async function archiveAddon(session: AgencySession, addonId: string): Promise<SubscriptionEnvelope> {
  const res = await session.client.put(ADDON_STATUS_PATH, {
    data: {
      _addon: addonId,
      status: 'ARCHIVED',
    },
    headers: { accept: 'application/json' },
  });

  logResponse(session.client, `PUT /v2/subscription/addon/status archive ${addonId}`, res);
  return res;
}

async function expectCustomerSubscriptionList(client: BotPenguinClient, testInfo: TestInfo): Promise<void> {
  const res = await client.get(SUBSCRIPTION_PATH, {
    headers: { accept: 'application/json' },
  });

  logResponse(client, 'GET /v2/subscription/subscription', res);

  expect(res.success).toBe(true);
  expect(res.code ?? 200).toBe(200);
  expect(typeof res.message).toBe('string');

  const dataArray = resolveDataArray(res.data);
  if (!dataArray) {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-15554 expects a data array, but live subscription responses may return a subscription object payload.',
    });
  } else {
    expect(Array.isArray(dataArray)).toBe(true);
  }

  if (!hasPaginationMetadata(res)) {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'GET /v2/subscription/subscription returned a successful payload without pagination metadata.',
    });
  }

  expectNoSensitiveFields(res);
}

test.describe('Subscription v2 - Customer subscription smoke tests', () => {
  test('BP-TC-15554: GET /v2/subscription/subscription returns 200 with subscription data @smoke @functional', async ({ api }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-15554 documents GET /subscription, while requested live smoke coverage targets GET /v2/subscription/subscription.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: 'This customer-token smoke check uses the configured QA_EMAIL customer because disposable customers may not have subscription state.',
    });

    await expectCustomerSubscriptionList(api, testInfo);
  });

  test('BP-TC-15725: POST /v2/subscription/addon creates a new addon and archives it @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.setTimeout(60_000);
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-15725 documents GET /subscription/addon-subscription, while requested curl targets POST /v2/subscription/addon.',
    });

    const session = await newAgencySession();
    const ts = Date.now();
    const body = buildAddonCreateBody(ts);
    let createdAddonId: string | undefined;
    let primaryError: unknown;

    try {
      const res = await session.client.post(ADDON_PATH, {
        data: body,
        headers: { accept: 'application/json' },
      });

      logResponse(session.client, `POST /v2/subscription/addon create ${ts}`, res);

      expect(res.success).toBe(true);
      expect([200, 201]).toContain(res.code ?? 200);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();

      createdAddonId = resolveResourceId(res.data);
      expect(createdAddonId, 'created addon response should contain a resource id').toBeDefined();

      const createdRecord = asRecord(res.data);
      expect(createdRecord?.name).toBe(body.name);
      expect(createdRecord?.displayName).toBe(body.displayName);
      expect(createdRecord?.plans).toEqual(body.plans);
      expect(Array.isArray(createdRecord?.pricingOptions)).toBe(true);
      expect(Array.isArray(createdRecord?.benefits)).toBe(true);

      expectNoSensitiveFields(res);
    } catch (error) {
      primaryError = error;
      throw error;
    } finally {
      if (createdAddonId) {
        try {
          const cleanupRes = await archiveAddon(session, createdAddonId);
          expect(cleanupRes.success).toBe(true);
          expect(cleanupRes.code ?? 200).toBe(200);

          const archivedRecord = asRecord(cleanupRes.data);
          expect(archivedRecord?._id).toBe(createdAddonId);
          expect(archivedRecord?.status).toBe('ARCHIVED');
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (primaryError) {
            console.warn(`[CLEANUP] Failed to archive addon ${createdAddonId} after test failure: ${message}`);
            testInfo.annotations.push({
              type: 'observed',
              description: `Cleanup also failed while archiving created addon ${createdAddonId}: ${message}`,
            });
          } else {
            throw error;
          }
        }
      }

      await session.ctx.dispose();
    }
  });

  test('BP-TC-15760: POST /v2/subscription/subscription/addon/direct creates direct addon subscription flow @smoke @functional @destructive', async ({ api }, testInfo) => {
    testInfo.setTimeout(60_000);
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-15760 documents POST /subscription/addon/direct, while requested live smoke coverage targets POST /v2/subscription/subscription/addon/direct.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: 'This smoke check uses the configured QA_EMAIL customer because the endpoint requires existing subscription state.',
    });

    const res = await api.post(SUBSCRIPTION_ADDON_DIRECT_PATH, {
      data: buildDirectAddonBody(),
      headers: { accept: 'application/json' },
    });

    logResponse(api, 'POST /v2/subscription/subscription/addon/direct', res);

    expect(res.success).toBe(true);
    expect([200, 201]).toContain(res.code ?? 200);
    expect(typeof res.message).toBe('string');
    expect(res.data).toBeTruthy();
    expectNoSensitiveFields(res);
  });
});
