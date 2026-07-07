import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface ChatGptEnvelope {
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

function expectSuccessfulEnvelope(envelope: ChatGptEnvelope, expectedCode = 200): void {
  expect(envelope.success).toBe(true);
  expect(envelope.code ?? 200).toBe(expectedCode);
  expect(envelope.data).not.toBeUndefined();
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value;
  }

  if (value && typeof value === 'object') {
    const data = value as Record<string, unknown>;
    if (Array.isArray(data.docs)) {
      return data.docs as unknown[];
    }
    if (Array.isArray(data.items)) {
      return data.items as unknown[];
    }
    if (Array.isArray(data.data)) {
      return data.data as unknown[];
    }
    if (Array.isArray(data.results)) {
      return data.results as unknown[];
    }
  }

  return [];
}

function hasPaginationMetadata(envelope: ChatGptEnvelope): boolean {
  const candidates = [envelope.meta, envelope.data];

  return candidates.some((candidate) => {
    if (!candidate || typeof candidate !== 'object') {
      return false;
    }

    const record = candidate as Record<string, unknown>;
    return ['page', 'limit', 'totalPages', 'totalCount', 'nextPage'].some((key) => key in record);
  });
}

async function newRawContext(): Promise<APIRequestContext> {
  return pwRequest.newContext({
    baseURL,
    extraHTTPHeaders: { 'Content-Type': 'application/json' },
  });
}

async function newCustomerSession(): Promise<SessionBundle> {
  const ctx = await newRawContext();
  const client = new BotPenguinClient(ctx, AuthHelper.fromEnv(ctx, baseURL), baseURL);

  return { ctx, client };
}

async function newAgencySession(): Promise<SessionBundle> {
  const ctx = await newRawContext();
  const client = new BotPenguinClient(ctx, AuthHelper.fromAgencyEnv(ctx, baseURL), baseURL);

  return { ctx, client };
}

async function newSuperAdminSession(): Promise<SessionBundle> {
  const ctx = await newRawContext();
  const token = process.env.QA_SUPER_ADMIN_TOKEN;
  const authSource = token ? token : AuthHelper.fromSuperAdminEnv(ctx, baseURL);
  const client = new BotPenguinClient(ctx, authSource, baseURL);

  return { ctx, client };
}

async function assertChatGptHappyPath(session: SessionBundle): Promise<void> {
  const res = await session.client.get('/chatGPT', {
    params: { page: 1, limit: 10 },
  });

  session.client.debugResponse('GET /chatGPT', res);
  expectSuccessfulEnvelope(res, 200);

  const items = asArray(res.data);
  expect(items.length).toBeGreaterThan(0);
  expect(hasPaginationMetadata(res)).toBe(true);
}

test.describe('User Service - ChatGPT smoke tests', () => {
  test('BP-TC-18719: GET /chatGPT returns 200 for a customer token @smoke @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 200 OK with response data, but observed E2 behavior is success=false and code=403 for a valid customer-authenticated request.',
    });

    const session = await newCustomerSession();

    try {
      await assertChatGptHappyPath(session);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-18719: GET /chatGPT returns 200 for an agency token @smoke @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 200 OK with response data, but observed E2 behavior is success=false and code=403 for a valid agency-authenticated request.',
    });

    const session = await newAgencySession();

    try {
      await assertChatGptHappyPath(session);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-18719: GET /chatGPT returns 200 for a super-admin token @smoke @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Super-admin coverage requires a reusable token. If QA_SUPER_ADMIN_TOKEN is absent, the fallback login path may stop at OTP challenge instead of returning an API token.',
    });

    const session = await newSuperAdminSession();

    try {
      await assertChatGptHappyPath(session);
    } finally {
      await session.ctx.dispose();
    }
  });
});
