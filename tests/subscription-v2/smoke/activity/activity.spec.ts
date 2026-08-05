/**
 * Scope: Subscription v2 smoke coverage for subscription activity listing.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe GET /subscription-activity.
 * - The requested live route for this automation is GET /v2/subscription/subscription-activity.
 * - This spec records that route drift explicitly and keeps console response logging enabled.
 */

import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface SubscriptionActivityEnvelope {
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
const ACTIVITY_PATH = '/v2/subscription/subscription-activity';

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function getAgencyAuthSource(ctx: APIRequestContext): string | AuthHelper {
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

  const candidates = ['docs', 'items', 'results', 'rows', 'data'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(payload: SubscriptionActivityEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

test.describe('Subscription v2 - Activity smoke tests', () => {
  test('BP-TC-12215: GET /v2/subscription/subscription-activity returns 200 with subscription activity data @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-12215 documents GET /subscription-activity, while requested live smoke coverage targets GET /v2/subscription/subscription-activity.',
    });

    const session = await newAgencySession();

    try {
      const res = await session.client.get(ACTIVITY_PATH, {
        params: { page: 1 },
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse('GET /v2/subscription/subscription-activity?page=1', res);

      expect(res.success).toBe(true);
      expect(res.code ?? 200).toBe(200);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();

      const dataArray = resolveDataArray(res.data);
      expect(dataArray, 'subscription activity response should contain a data array').toBeDefined();
      expect(Array.isArray(dataArray)).toBe(true);
      expect(dataArray?.length ?? 0).toBeGreaterThan(0);

      if (!hasPaginationMetadata(res)) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: 'Observed on July 14, 2026: GET /v2/subscription/subscription-activity returns a top-level data array without pagination metadata, even when page=1 is supplied.',
        });
      }

      expectNoSensitiveFields(res);
    } finally {
      await session.ctx.dispose();
    }
  });
});
