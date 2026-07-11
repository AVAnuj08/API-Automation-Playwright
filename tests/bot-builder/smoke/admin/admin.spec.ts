import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface AdminEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface SessionBundle {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

function skipWhenMissingSuperAdminAuth(): void {
  const hasToken = Boolean(process.env.QA_SUPER_ADMIN_TOKEN);
  const hasCredentials = Boolean(
    (process.env.QA_SUPER_ADMIN_EMAIL || process.env.QA_SUPER_ADMIN_USERNAME)
      && process.env.QA_SUPER_ADMIN_PASSWORD,
  );

  test.skip(!hasToken && !hasCredentials, 'Super-admin auth is not configured in .env');
}

function expectSuccessfulEnvelope(envelope: AdminEnvelope, expectedCode = 200): void {
  expect(envelope.success).toBe(true);
  expect(envelope.code ?? expectedCode).toBe(expectedCode);
  expect(envelope.data).not.toBeUndefined();
}

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

async function newRawContext(): Promise<APIRequestContext> {
  return pwRequest.newContext({
    baseURL,
    extraHTTPHeaders: { 'Content-Type': 'application/json' },
  });
}

async function newSuperAdminSession(): Promise<SessionBundle> {
  const ctx = await newRawContext();
  const authSource = process.env.QA_SUPER_ADMIN_TOKEN
    ? process.env.QA_SUPER_ADMIN_TOKEN
    : AuthHelper.fromSuperAdminEnv(ctx, baseURL);
  const client = new BotPenguinClient(ctx, authSource, baseURL);

  return { ctx, client };
}

test.describe('Bot Builder Service - Admin smoke tests', () => {
  test('BP-TC-20264: GET /admin/count returns admin count data for a super-admin token @smoke @functional', async ({}, testInfo) => {
    skipWhenMissingSuperAdminAuth();
    testInfo.annotations.push({
      type: 'observed',
      description: 'This smoke check uses QA_SUPER_ADMIN_TOKEN when available; otherwise it falls back to the configured super-admin login flow.',
    });

    const session = await newSuperAdminSession();

    try {
      const res = await session.client.get('/admin/count');
      session.client.debugResponse('GET /admin/count', res);

      expectSuccessfulEnvelope(res, 200);
      expectNoSensitiveFields(res);
    } finally {
      await session.ctx.dispose();
    }
  });
});
