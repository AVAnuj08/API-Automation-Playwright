/**
 * Scope: Subscription v2 smoke coverage for partner transaction APIs.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe `/partner/transaction*` routes without
 *   the `/v2/subscription` prefix.
 * - Invoice list and download use QA_WL_AGENCY_TOKEN as requested.
 * - Agencies listing uses super-admin auth as requested by the supplied curl.
 */

import { request as pwRequest, type APIRequestContext, type APIResponse, type TestInfo } from '@playwright/test';
import { AuthHelper, type AuthTokenProvider } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface PartnerTransactionEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface ApiSession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const PARTNER_TRANSACTION_INVOICE_PATH = '/v2/subscription/partner/transaction/invoice';
const PARTNER_TRANSACTION_AGENCIES_PATH = '/v2/subscription/partner/transaction/agencies';
const DOWNLOAD_INVOICE_ID = '696f2a5cd905ba1858f7041c';
const DOWNLOAD_INVOICE_PATH = `/v2/subscription/partner/transaction/download-invoice/${DOWNLOAD_INVOICE_ID}`;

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

function skipWhenMissingSuperAdminAuth(): void {
  const hasToken = Boolean(process.env.QA_SUPER_ADMIN_TOKEN);
  const hasCredentials = Boolean(
    (process.env.QA_SUPER_ADMIN_EMAIL || process.env.QA_SUPER_ADMIN_USERNAME)
      && process.env.QA_SUPER_ADMIN_PASSWORD,
  );

  test.skip(!hasToken && !hasCredentials, 'Super-admin auth is not configured in .env');
}

async function newWlAgencySession(): Promise<ApiSession> {
  const token = process.env.QA_WL_AGENCY_TOKEN;
  if (!token) {
    throw new Error('QA_WL_AGENCY_TOKEN is required for partner transaction smoke tests.');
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

async function newSuperAdminSession(): Promise<ApiSession> {
  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: {
      accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });

  const authSource: string | AuthTokenProvider = process.env.QA_SUPER_ADMIN_TOKEN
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

  const candidates = ['docs', 'items', 'results', 'rows', 'data', 'transactions', 'agencies', 'invoices'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(payload: PartnerTransactionEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

async function expectTransactionList(
  session: ApiSession,
  path: string,
  label: string,
  dataLabel: string,
  testInfo: TestInfo,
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
  expect(dataArray, `${dataLabel} response should contain a data array`).toBeDefined();
  expect(Array.isArray(dataArray)).toBe(true);

  if (!hasPaginationMetadata(res)) {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: `${label} returned a successful payload without pagination metadata.`,
    });
  }

  expectNoSensitiveFields(res);
}

async function parseOptionalJson(response: APIResponse): Promise<unknown | undefined> {
  const text = await response.text();
  if (!text.trim()) {
    return undefined;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

test.describe('Subscription v2 - Partner transaction smoke tests', () => {
  test('BP-TC-14247: GET /v2/subscription/partner/transaction/invoice returns 200 with invoice data @smoke @functional', async ({ }, testInfo) => {
    skipWhenMissingWlAgencyToken();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-14247 documents GET /partner/transaction/invoice, while requested live smoke coverage targets GET /v2/subscription/partner/transaction/invoice.',
    });

    const session = await newWlAgencySession();

    try {
      await expectTransactionList(
        session,
        PARTNER_TRANSACTION_INVOICE_PATH,
        'GET /v2/subscription/partner/transaction/invoice',
        'partner transaction invoice',
        testInfo,
      );
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-14212: GET /v2/subscription/partner/transaction/download-invoice/{transactionId} returns downloadable invoice response @smoke @functional', async ({ }, testInfo) => {
    skipWhenMissingWlAgencyToken();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-14212 documents GET /partner/transaction/download-invoice/{transactionId}, while requested live smoke coverage targets GET /v2/subscription/partner/transaction/download-invoice/{transactionId}.',
    });

    const session = await newWlAgencySession();
    const token = process.env.QA_WL_AGENCY_TOKEN;

    try {
      const response = await session.ctx.get(`${BASE_URL}${DOWNLOAD_INVOICE_PATH}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          accept: 'application/json',
        },
      });
      const contentType = response.headers()['content-type'] ?? '';
      const body = await parseOptionalJson(response);

      console.log(`[API] GET ${DOWNLOAD_INVOICE_PATH} -> ${response.status()}`);
      session.client.debugResponse(`GET ${DOWNLOAD_INVOICE_PATH}`, body);

      expect(response.status()).toBe(200);
      expect(body, 'download invoice response should not be empty').toBeDefined();

      if (contentType.includes('application/json')) {
        const envelope = asRecord(body);
        expect(envelope, 'JSON download response should be an object envelope').toBeDefined();
        expect(envelope?.success).toBe(true);
        expect(envelope?.data, 'JSON download response should contain data').toBeTruthy();
        expectNoSensitiveFields(envelope);
      } else {
        expect(String(body).length).toBeGreaterThan(0);
        testInfo.annotations.push({
          type: 'observed',
          description: `GET ${DOWNLOAD_INVOICE_PATH} returned non-JSON content type "${contentType}".`,
        });
      }
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-14177: GET /v2/subscription/partner/transaction/agencies returns 200 with agency transaction data @smoke @functional', async ({ }, testInfo) => {
    skipWhenMissingSuperAdminAuth();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-14177 documents GET /partner/transaction/agencies, while requested live smoke coverage targets GET /v2/subscription/partner/transaction/agencies.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: 'This smoke check uses QA_SUPER_ADMIN_TOKEN when available; otherwise it falls back to configured super-admin login.',
    });

    const session = await newSuperAdminSession();

    try {
      await expectTransactionList(
        session,
        PARTNER_TRANSACTION_AGENCIES_PATH,
        'GET /v2/subscription/partner/transaction/agencies',
        'partner transaction agencies',
        testInfo,
      );
    } finally {
      await session.ctx.dispose();
    }
  });
});
