import { request as pwRequest, type APIRequestContext, type APIResponse } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface SessionBundle {
  ctx: APIRequestContext;
  client: BotPenguinClient;
  token: string;
}

const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const REQ_TIMEOUT = 30_000;

function domainBody(suffix: string): Record<string, string> {
  return {
    domain: `qa-auto-domain-${suffix}.example.com`,
  };
}

async function newRawContext(): Promise<APIRequestContext> {
  return pwRequest.newContext({
    baseURL,
    extraHTTPHeaders: { 'Content-Type': 'application/json' },
  });
}

async function newSuperAdminSession(): Promise<SessionBundle> {
  const ctx = await newRawContext();
  const token = process.env.QA_SUPER_ADMIN_TOKEN;
  const authSource = token ? token : AuthHelper.fromSuperAdminEnv(ctx, baseURL);
  const client = new BotPenguinClient(ctx, authSource, baseURL);
  const resolvedToken = token ? token : await (authSource as AuthHelper).getAuthToken();

  return { ctx, client, token: resolvedToken };
}

async function rawGet(
  ctx: APIRequestContext,
  path: string,
  token: string,
  params?: Record<string, string | number | boolean>,
  timeout = REQ_TIMEOUT,
): Promise<APIResponse> {
  return ctx.get(path, {
    headers: { Authorization: `Bearer ${token}` },
    params,
    timeout,
  });
}

async function rawPost(
  ctx: APIRequestContext,
  path: string,
  token: string,
  data?: Record<string, unknown>,
  timeout = REQ_TIMEOUT,
): Promise<APIResponse> {
  return ctx.post(path, {
    headers: { Authorization: `Bearer ${token}` },
    data,
    timeout,
  });
}

test.describe('User Service - Domain management smoke tests', () => {
  test('BP-TC-19954: GET /domains returns the domain list for a super-admin token @smoke @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects HTTP 200, but observed E2 behavior on July 7, 2026 is HTTP 400 for GET /domains with a valid super-admin token.',
    });

    const session = await newSuperAdminSession();

    try {
      const response = await rawGet(session.ctx, '/domains', session.token, { page: 1, limit: 10 });

      expect(response.status()).toBe(200);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-19989: POST /domains returns the create-domain status for a super-admin token @smoke @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects HTTP 201, but observed E2 behavior on July 7, 2026 is HTTP 400 for POST /domains with a valid super-admin token.',
    });

    const session = await newSuperAdminSession();

    try {
      const response = await rawPost(session.ctx, '/domains', session.token, domainBody(Date.now().toString()));

      expect(response.status()).toBe(201);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-20023: POST /domains/delete returns the delete-domain status for a super-admin token @smoke @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects HTTP 201, but observed E2 behavior on July 7, 2026 is HTTP 400 for POST /domains/delete with a valid super-admin token.',
    });

    const session = await newSuperAdminSession();

    try {
      const response = await rawPost(session.ctx, '/domains/delete', session.token, domainBody(Date.now().toString()));

      expect(response.status()).toBe(201);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-20057: POST /domains/fetch-domain returns the fetch-domain status for a super-admin token @smoke @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects HTTP 201, but observed E2 behavior on July 7, 2026 is HTTP 400 for POST /domains/fetch-domain with a valid super-admin token.',
    });

    const session = await newSuperAdminSession();

    try {
      const response = await rawPost(session.ctx, '/domains/fetch-domain', session.token, domainBody(Date.now().toString()));

      expect(response.status()).toBe(201);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-20091: POST /domains/renew returns the renew-domain status for a super-admin token @smoke @functional', async ({}, testInfo) => {
    testInfo.setTimeout(60_000);
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects HTTP 201, but observed E2 behavior on July 7, 2026 is HTTP 400 for POST /domains/renew with a valid super-admin token; the route can also respond slowly on E2.',
    });

    const session = await newSuperAdminSession();

    try {
      const response = await rawPost(session.ctx, '/domains/renew', session.token, domainBody(Date.now().toString()), 45_000);

      expect(response.status()).toBe(201);
    } finally {
      await session.ctx.dispose();
    }
  });
});
