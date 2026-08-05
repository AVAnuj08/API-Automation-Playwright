/**
 * Scope: Subscription v2 smoke coverage for partner subscription activity listing.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe GET /partner/activity.
 * - The requested live route for this automation is GET /v2/subscription/partner/activity.
 * - This is read-only smoke coverage for BP-TC-13111.
 */

import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface PartnerActivityEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface SuperAdminSession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const PARTNER_ACTIVITY_PATH = '/v2/subscription/partner/activity';

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function skipWhenMissingSuperAdminAuth(): void {
  const hasToken = Boolean(process.env.QA_SUPER_ADMIN_TOKEN);
  const hasCredentials = Boolean(
    (process.env.QA_SUPER_ADMIN_EMAIL || process.env.QA_SUPER_ADMIN_USERNAME)
      && process.env.QA_SUPER_ADMIN_PASSWORD,
  );

  test.skip(!hasToken && !hasCredentials, 'Super-admin auth is not configured in .env');
}

async function newSuperAdminSession(): Promise<SuperAdminSession> {
  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: {
      accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });

  const authSource = process.env.QA_SUPER_ADMIN_TOKEN
    ? process.env.QA_SUPER_ADMIN_TOKEN
    : AuthHelper.fromSuperAdminEnv(ctx, BASE_URL);
  const client = new BotPenguinClient(ctx, authSource, BASE_URL);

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

function hasPaginationMetadata(payload: PartnerActivityEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

test.describe('Subscription v2 - Partner activity smoke tests', () => {
  test('BP-TC-13111: GET /v2/subscription/partner/activity returns 200 with partner activity data @smoke @functional', async ({ }, testInfo) => {
    skipWhenMissingSuperAdminAuth();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-13111 documents GET /partner/activity, while requested live smoke coverage targets GET /v2/subscription/partner/activity.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: 'This smoke check uses QA_SUPER_ADMIN_TOKEN when available; otherwise it falls back to the configured super-admin login flow.',
    });

    const session = await newSuperAdminSession();

    try {
      const res = await session.client.get(PARTNER_ACTIVITY_PATH, {
        params: { page: 1, limit: 10 },
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse('GET /v2/subscription/partner/activity?page=1&limit=10', res);

      expect(res.success).toBe(true);
      expect(res.code ?? 200).toBe(200);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();

      const dataArray = resolveDataArray(res.data);
      expect(dataArray, 'partner activity response should contain a data array').toBeDefined();
      expect(Array.isArray(dataArray)).toBe(true);
      expect(dataArray?.length ?? 0).toBeGreaterThan(0);

      if (!hasPaginationMetadata(res)) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: 'Observed on July 14, 2026: GET /v2/subscription/partner/activity returns partner activity data without pagination metadata, even when page=1 and limit=10 are supplied.',
        });
      }

      expectNoSensitiveFields(res);
    } finally {
      await session.ctx.dispose();
    }
  });
});
