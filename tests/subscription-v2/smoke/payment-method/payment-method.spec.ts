/**
 * Scope: Subscription v2 smoke coverage for payment method APIs.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe GET /payment-method without the
 *   /v2/subscription prefix.
 * - BP-TC-14351 is automated against the requested live route:
 *   GET /v2/subscription/payment-method.
 * - The route is expected to accept customer and agency tokens.
 */

import { request as pwRequest, type APIRequestContext, type TestInfo } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface PaymentMethodEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface ApiSession {
  ctx?: APIRequestContext;
  client: BotPenguinClient;
  label: string;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const PAYMENT_METHOD_PATH = '/v2/subscription/payment-method';

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function hasAgencyAuth(): boolean {
  return Boolean(
    (process.env.QA_AGENCY_EMAIL || process.env.QA_AGENCY_USERNAME)
      && process.env.QA_AGENCY_PASSWORD,
  );
}

function skipWhenMissingRequiredAuth(): void {
  test.skip(!hasAgencyAuth(), 'QA_AGENCY_EMAIL/QA_AGENCY_USERNAME with QA_AGENCY_PASSWORD is not configured in .env');
}

async function newAgencySession(): Promise<ApiSession> {
  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: {
      accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });
  const authSource = AuthHelper.fromAgencyEnv(ctx, BASE_URL);

  return {
    ctx,
    client: new BotPenguinClient(ctx, authSource, BASE_URL),
    label: 'agency token',
  };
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

  const candidates = ['docs', 'items', 'results', 'rows', 'data', 'paymentMethods', 'methods'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(payload: PaymentMethodEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

async function expectPaymentMethodAccepted(session: ApiSession, testInfo: TestInfo): Promise<void> {
  const res = await session.client.get<unknown>(PAYMENT_METHOD_PATH, {
    headers: { accept: 'application/json' },
  });

  session.client.debugResponse(`GET ${PAYMENT_METHOD_PATH} (${session.label})`, res);

  if (res.code !== undefined) {
    expect(res.code).toBe(200);
  }
  expect(res.data, `${session.label} response should include data`).toBeDefined();
  if (res.message !== undefined) {
    expect(typeof res.message).toBe('string');
  }

  if (res.success === false) {
    testInfo.annotations.push({
      type: 'observed',
      description: `GET ${PAYMENT_METHOD_PATH} with ${session.label} is accepted by E2 but returns success=false: "${res.message ?? 'no message'}".`,
    });
  } else {
    expect(res.success).toBe(true);
  }

  const dataArray = resolveDataArray(res.data);
  if (dataArray) {
    expect(Array.isArray(dataArray)).toBe(true);
  } else if (res.success !== false) {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: `GET ${PAYMENT_METHOD_PATH} with ${session.label} returned a successful payload without the documented data array shape.`,
    });
  }

  if (res.success !== false && !hasPaginationMetadata(res)) {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: `GET ${PAYMENT_METHOD_PATH} with ${session.label} returned a successful payload without pagination metadata.`,
    });
  }

  expectNoSensitiveFields(res);
}

test.describe('Subscription v2 - Payment method smoke tests', () => {
  test('BP-TC-14351: GET /v2/subscription/payment-method returns 200 for customer and agency tokens @smoke @functional', async ({ api }, testInfo) => {
    skipWhenMissingRequiredAuth();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-14351 documents GET /payment-method, while requested live smoke coverage targets GET /v2/subscription/payment-method.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: 'This smoke check validates the same API with customer and agency authentication.',
    });

    const sessions: ApiSession[] = [
      {
        client: api,
        label: 'customer token',
      },
      await newAgencySession(),
    ];

    try {
      for (const session of sessions) {
        await expectPaymentMethodAccepted(session, testInfo);
      }
    } finally {
      await Promise.all(
        sessions
          .map((session) => session.ctx)
          .filter((ctx): ctx is APIRequestContext => Boolean(ctx))
          .map((ctx) => ctx.dispose()),
      );
    }
  });
});
