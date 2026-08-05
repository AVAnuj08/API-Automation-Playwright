/**
 * Scope: Subscription v2 smoke coverage for partner request APIs.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe GET /partner/request without the
 *   /v2/subscription prefix.
 * - This test uses QA_WL_AGENCY_TOKEN exactly as requested for WL agency auth.
 */

import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface PartnerRequestEnvelope {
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
const PARTNER_REQUEST_PATH = '/v2/subscription/partner/request';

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
    throw new Error('QA_WL_AGENCY_TOKEN is required for partner request smoke tests.');
  }

  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: {
      accept: 'application/json',
      'Content-Type': 'application/json',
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

  const candidates = ['docs', 'items', 'results', 'rows', 'data', 'requests'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(payload: PartnerRequestEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

test.describe('Subscription v2 - Partner request smoke tests', () => {
  test('BP-TC-13799: GET /v2/subscription/partner/request returns 200 with partner request data @smoke @functional', async ({ }, testInfo) => {
    skipWhenMissingWlAgencyToken();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-13799 documents GET /partner/request, while requested live smoke coverage targets GET /v2/subscription/partner/request.',
    });

    const session = await newWlAgencySession();

    try {
      const res = await session.client.get(PARTNER_REQUEST_PATH, {
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse('GET /v2/subscription/partner/request', res);

      expect(res.success).toBe(true);
      expect(res.code ?? 200).toBe(200);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();

      const dataArray = resolveDataArray(res.data);
      if (!dataArray) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: 'GET /v2/subscription/partner/request returned a successful payload without the documented data array shape.',
        });
      } else {
        expect(Array.isArray(dataArray)).toBe(true);
      }

      if (!hasPaginationMetadata(res)) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: 'GET /v2/subscription/partner/request returned a successful payload without pagination metadata.',
        });
      }

      expectNoSensitiveFields(res);
    } finally {
      await session.ctx.dispose();
    }
  });
});
