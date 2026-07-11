/**
 * Scope: Integration service smoke coverage for requested API-request endpoints.
 * Spec source: docs/test-cases/integration-service_test_cases.md
 *
 * Notes:
 * - These smoke cases use the live route namespace provided on July 11, 2026:
 *   /integrations/api-requests/* and /integrations/custom-script-integration/*.
 * - The checked-in manual docs still describe unprefixed routes, so each automated case
 *   records that route drift explicitly.
 */

import { request as pwRequest, type APIRequestContext, type APIResponse } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { test, expect } from '../../../../src/core/fixtures';

interface ErrorEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface QaSession {
  ctx: APIRequestContext;
  token: string;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const FALLBACK_AGENCY_ID = '614c81464774d71b1fad621f';
const API_REQUEST_ID = process.env.QA_INTEGRATION_API_REQUEST_ID ?? '6a522876738e9d82797c97f9';

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Integration smoke tests require ${name} to be set in .env.`);
  }
  return value;
}

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

async function newQaSession(): Promise<QaSession> {
  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: { 'Content-Type': 'application/json' },
  });

  const auth = new AuthHelper(ctx, {
    baseURL: BASE_URL,
    username: requiredEnv('QA_EMAIL'),
    password: requiredEnv('QA_PASSWORD'),
    agencyId: process.env.QA_AGENCY_ID ?? process.env.E2_AGENCY_ID ?? FALLBACK_AGENCY_ID,
  });

  return {
    ctx,
    token: await auth.getAuthToken(),
  };
}

async function invokeCase(
  session: QaSession,
  smokeCase: {
    id: string;
    method: 'GET' | 'POST';
    path: string;
    data?: Record<string, unknown>;
  },
): Promise<{ response: APIResponse; body: ErrorEnvelope }> {
  const requestOptions = {
    headers: {
      Authorization: `Bearer ${session.token}`,
      accept: 'application/json',
      'Content-Type': 'application/json',
    },
    data: smokeCase.data,
  };

  const response = smokeCase.method === 'GET'
    ? await session.ctx.get(smokeCase.path, {
      headers: requestOptions.headers,
    })
    : await session.ctx.post(smokeCase.path, requestOptions);

  console.log(`[API] ${smokeCase.method} ${smokeCase.path} -> ${response.status()}`);

  return {
    response,
    body: await response.json() as ErrorEnvelope,
  };
}

function expectSuccessfulEnvelope(
  response: APIResponse,
  body: ErrorEnvelope,
  opts: {
    requireArray?: boolean;
    requireObject?: boolean;
    allowUndefinedData?: boolean;
  } = {},
): void {
  expect(response.status()).toBe(200);
  expect(body.success).toBe(true);
  expect(typeof body.message).toBe('string');
  expect(response.headers()['content-type'] ?? '').toContain('application/json');
  if (opts.requireArray) {
    expect(Array.isArray(body.data)).toBe(true);
    expect((body.data as unknown[]).length).toBeGreaterThan(0);
  }
  if (opts.requireObject) {
    expect(body.data).toBeTruthy();
    expect(typeof body.data).toBe('object');
    expect(Array.isArray(body.data)).toBe(false);
  }
  if (!opts.allowUndefinedData && !opts.requireArray && !opts.requireObject) {
    expect(body.data).not.toBeUndefined();
  }
  expectNoSensitiveFields(body);
}

async function runSuccessfulCase(
  testInfo: { annotations: Array<{ type: string; description?: string }> },
  smokeCase: {
    id: string;
    method: 'GET' | 'POST';
    path: string;
    data?: Record<string, unknown>;
    expected?: {
      requireArray?: boolean;
      requireObject?: boolean;
      allowUndefinedData?: boolean;
    };
  },
): Promise<void> {
  testInfo.annotations.push({
    type: 'spec-drift',
    description: `Manual case ${smokeCase.id} documents the unprefixed route, but observed E2 happy-path behavior on July 11, 2026 succeeds on ${smokeCase.method} ${smokeCase.path}.`,
  });

  const session = await newQaSession();

  try {
    const { response, body } = await invokeCase(session, smokeCase);
    console.log(`[API DEBUG] ${smokeCase.method} ${smokeCase.path}`);
    console.log(JSON.stringify(body, null, 2));

    expectSuccessfulEnvelope(response, body, smokeCase.expected);
    return;
  } finally {
    await session.ctx.dispose();
  }
}

test.describe('Integration Service - API requests smoke tests', () => {
  test('BP-TC-06809: POST /integrations/api-requests/verify-api-name validates API request name @smoke @functional', async ({ }, testInfo) => {
    await runSuccessfulCase(testInfo, {
      id: 'BP-TC-06809',
      method: 'POST',
      path: '/integrations/api-requests/verify-api-name',
      data: { name: `qa-api-request-${Date.now()}` },
      expected: { allowUndefinedData: true },
    });
  });

  test('BP-TC-06843: POST /integrations/api-requests/verify-request verifies the external request payload @smoke @functional', async ({ }, testInfo) => {
    await runSuccessfulCase(testInfo, {
      id: 'BP-TC-06843',
      method: 'POST',
      path: '/integrations/api-requests/verify-request',
      data: {
        url: 'https://jsonplaceholder.typicode.com/todos/1',
        method: 'GET',
      },
    });
  });

  test('BP-TC-06877: POST /integrations/api-requests/create creates an API request definition @smoke @functional @destructive', async ({ }, testInfo) => {
    await runSuccessfulCase(testInfo, {
      id: 'BP-TC-06877',
      method: 'POST',
      path: '/integrations/api-requests/create',
      data: {
        name: `Create Lead API ${Date.now()}`,
        url: 'https://jsonplaceholder.typicode.com/posts',
        method: 'POST',
      },
      expected: { requireObject: true },
    });
  });

  test('BP-TC-06911: POST /integrations/api-requests/get-requests lists API requests @smoke @functional', async ({ }, testInfo) => {
    await runSuccessfulCase(testInfo, {
      id: 'BP-TC-06911',
      method: 'POST',
      path: '/integrations/api-requests/get-requests',
      data: { page: 1, limit: 50, createdAt: true },
      expected: { requireArray: true },
    });
  });

  test('BP-TC-07047: POST /integrations/api-requests/v2/get-requests lists API requests with projection @smoke @functional', async ({ }, testInfo) => {
    await runSuccessfulCase(testInfo, {
      id: 'BP-TC-07047',
      method: 'POST',
      path: '/integrations/api-requests/v2/get-requests',
      data: {
        page: 1,
        limit: 20,
        projection: {
          name: 1,
          status: 1,
        },
      },
      expected: { requireArray: true },
    });
  });

  test('BP-TC-07081: GET /integrations/api-requests/get-request/{id} returns a valid response for a known API request id @smoke @functional', async ({ }, testInfo) => {
    await runSuccessfulCase(testInfo, {
      id: 'BP-TC-07081',
      method: 'GET',
      path: `/integrations/api-requests/get-request/${API_REQUEST_ID}`,
      expected: { allowUndefinedData: true },
    });
  });

  test('BP-TC-07218: GET /integrations/custom-script-integration/custom-scripts lists custom scripts @smoke @functional', async ({ }, testInfo) => {
    await runSuccessfulCase(testInfo, {
      id: 'BP-TC-07218',
      method: 'GET',
      path: '/integrations/custom-script-integration/custom-scripts',
      expected: { requireArray: true },
    });
  });
});
