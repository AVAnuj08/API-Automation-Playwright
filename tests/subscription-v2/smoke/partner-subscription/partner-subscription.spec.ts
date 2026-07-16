/**
 * Scope: Subscription v2 smoke coverage for partner subscription APIs.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe `/partner/subscription*` routes without
 *   the `/v2/subscription` prefix.
 * - These tests use QA_WL_AGENCY_TOKEN exactly as requested for WL agency auth.
 * - POST add-on subscription routes may create payment or invoice-side effects in E2.
 */

import { request as pwRequest, type APIRequestContext, type TestInfo } from '@playwright/test';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface PartnerSubscriptionEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface WlAgencySession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const WL_PARTNER_ID = '6a4deac9e7b5ca77199bd71c';
const PARTNER_SUBSCRIPTION_PATH = '/v2/subscription/partner/subscription';
const PARTNER_VIEW_SUBSCRIPTION_PATH = '/v2/subscription/partner/subscription/view-subscription';
const PARTNER_ADDON_SUBSCRIPTION_PATH = '/v2/subscription/partner/subscription/addon-subscription';
const PARTNER_SUBSCRIPTION_ADDON_PATH = '/v2/subscription/partner/subscription/addon';
const PARTNER_SUBSCRIPTION_ADDON_DIRECT_PATH = '/v2/subscription/partner/subscription/addon/direct';

const ADDON_PURCHASE_BODY = {
  addons: [
    {
      _id: '6943b739ebf8e073f8ef5a77',
      count: 1,
      pricingOption: {
        price: 1,
        currency: 'INR',
        frequency: 'MONTHLY',
        _id: '6943b739ebf8e073f8ef5a7d',
      },
    },
  ],
  paymentGateway: 'RAZORPAY',
  paymentMethod: 'card',
};

const ADDON_DIRECT_BODY = {
  addons: [
    {
      _id: '6943b739ebf8e073f8ef5a77',
      count: 1,
      pricingOption: {
        price: 1,
        currency: 'INR',
        frequency: 'MONTHLY',
        _id: '6943b739ebf8e073f8ef5a7d',
      },
    },
  ],
  password: '123456789',
  hash: 'UmQFnwNu',
  shouldCreateInvoice: false,
};

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function skipWhenMissingWlAgencyToken(): void {
  test.skip(!process.env.QA_WL_AGENCY_TOKEN, 'QA_WL_AGENCY_TOKEN is not configured in .env');
}

async function newWlAgencySession(): Promise<WlAgencySession> {
  const token = process.env.QA_WL_AGENCY_TOKEN;
  if (!token) {
    throw new Error('QA_WL_AGENCY_TOKEN is required for partner subscription smoke tests.');
  }

  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: {
      accept: 'application/json',
      'Content-Type': 'application/json',
      Origin: 'https://e2-wl-bp.express-chat.com',
      Referer: 'https://e2-wl-bp.express-chat.com/',
    },
  });

  const client = new BotPenguinClient(ctx, token, BASE_URL);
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

function hasPaginationMetadata(payload: PartnerSubscriptionEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

async function expectPartnerSubscriptionList(
  session: WlAgencySession,
  path: string,
  label: string,
  dataLabel: string,
  testInfo: TestInfo,
  requireDataArray = true,
): Promise<void> {
  const res = await session.client.get(path, {
    headers: { accept: 'application/json' },
  });

  session.client.debugResponse(label, res);

  expect(res.success).toBe(true);
  expect(res.code ?? 200).toBe(200);
  expect(typeof res.message).toBe('string');
  expect(res.data).toBeTruthy();

  const dataArray = resolveDataArray(res.data);
  if (requireDataArray) {
    expect(dataArray, `${dataLabel} response should contain a data array`).toBeDefined();
    expect(Array.isArray(dataArray)).toBe(true);
  } else if (!dataArray) {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: `${label} returned a successful object payload instead of the documented data array.`,
    });
  }

  if (!hasPaginationMetadata(res)) {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: `${label} returned a successful payload without pagination metadata.`,
    });
  }

  expectNoSensitiveFields(res);
}

async function expectPartnerSubscriptionMutation(
  session: WlAgencySession,
  path: string,
  body: Record<string, unknown>,
  label: string,
): Promise<void> {
  const res = await session.client.post(path, {
    data: body,
    headers: { accept: 'application/json' },
  });

  session.client.debugResponse(label, res);

  expect(res.success).toBe(true);
  expect([200, 201]).toContain(res.code ?? 200);
  expect(typeof res.message).toBe('string');
  expect(res.data).toBeTruthy();
  expectNoSensitiveFields(res);
}

test.describe('Subscription v2 - Partner subscription smoke tests', () => {
  test('BP-TC-14142: GET /v2/subscription/partner/subscription/view-subscription returns 200 with subscription data @smoke @functional', async ({ }, testInfo) => {
    skipWhenMissingWlAgencyToken();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-14142 documents GET /partner/subscription/view-subscription, while requested live smoke coverage targets GET /v2/subscription/partner/subscription/view-subscription.',
    });

    const session = await newWlAgencySession();

    try {
      const res = await session.client.get(PARTNER_VIEW_SUBSCRIPTION_PATH, {
        params: { partnerId: WL_PARTNER_ID },
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse(
        `GET /v2/subscription/partner/subscription/view-subscription?partnerId=${WL_PARTNER_ID}`,
        res,
      );

      expect(res.success).toBe(true);
      expect(res.code ?? 200).toBe(200);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();
      expectNoSensitiveFields(res);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-13868: GET /v2/subscription/partner/subscription returns 200 with partner subscription data @smoke @functional', async ({ }, testInfo) => {
    skipWhenMissingWlAgencyToken();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-13868 documents GET /partner/subscription, while requested live smoke coverage targets GET /v2/subscription/partner/subscription.',
    });

    const session = await newWlAgencySession();

    try {
      await expectPartnerSubscriptionList(
        session,
        PARTNER_SUBSCRIPTION_PATH,
        'GET /v2/subscription/partner/subscription',
        'partner subscription',
        testInfo,
        false,
      );
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-13971: GET /v2/subscription/partner/subscription/addon-subscription returns 200 with addon subscription data @smoke @functional', async ({ }, testInfo) => {
    skipWhenMissingWlAgencyToken();
    testInfo.annotations.push({
      type: 'observed',
      description: 'The user request did not include a case ID for this curl; mapped to documented positive smoke case BP-TC-13971.',
    });
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-13971 documents GET /partner/subscription/addon-subscription, while requested live smoke coverage targets GET /v2/subscription/partner/subscription/addon-subscription.',
    });

    const session = await newWlAgencySession();

    try {
      await expectPartnerSubscriptionList(
        session,
        PARTNER_ADDON_SUBSCRIPTION_PATH,
        'GET /v2/subscription/partner/subscription/addon-subscription',
        'partner addon subscription',
        testInfo,
      );
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-13937: POST /v2/subscription/partner/subscription/addon creates addon subscription payment flow @smoke @functional @destructive', async ({ }, testInfo) => {
    skipWhenMissingWlAgencyToken();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-13937 documents POST /partner/subscription/addon, while requested live smoke coverage targets POST /v2/subscription/partner/subscription/addon.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: 'This smoke check uses the provided static addon and pricing option IDs from the requested curl.',
    });

    const session = await newWlAgencySession();

    try {
      await expectPartnerSubscriptionMutation(
        session,
        PARTNER_SUBSCRIPTION_ADDON_PATH,
        ADDON_PURCHASE_BODY,
        'POST /v2/subscription/partner/subscription/addon',
      );
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-14006: POST /v2/subscription/partner/subscription/addon/direct creates direct addon subscription flow @smoke @functional @destructive', async ({ }, testInfo) => {
    skipWhenMissingWlAgencyToken();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-14006 documents POST /partner/subscription/addon/direct, while requested live smoke coverage targets POST /v2/subscription/partner/subscription/addon/direct.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: 'This smoke check uses the provided static addon, pricing option, password, and hash from the requested curl.',
    });

    const session = await newWlAgencySession();

    try {
      await expectPartnerSubscriptionMutation(
        session,
        PARTNER_SUBSCRIPTION_ADDON_DIRECT_PATH,
        ADDON_DIRECT_BODY,
        'POST /v2/subscription/partner/subscription/addon/direct',
      );
    } finally {
      await session.ctx.dispose();
    }
  });
});
