import { request as pwRequest, type APIRequestContext, type APIResponse } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { test, expect } from '../../../../src/core/fixtures';
import { sanitizeForLogs } from '../../../../src/core/redaction';

interface ExtEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface QaCustomerSession {
  ctx: APIRequestContext;
  token: string;
  userId: string;
  email: string;
}

const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const EXT_TYPE = 'CUSTOMER';
const CROSS_USER_EMAIL = 'suraj@relinns.com';
const TOKEN_KEYS = new Set(['tok', 'token', 'accessToken', 'permanentToken']);
const TOKEN_VALUE_KEYS = new Set(['key', 'value', 'tok', 'token', 'accessToken', 'access_token', 'permanentToken', 'permanent_token']);
const TOKEN_MASK_EDGE_CHARS = 6;

async function newRawContext(): Promise<APIRequestContext> {
  return pwRequest.newContext({
    baseURL,
    extraHTTPHeaders: { 'Content-Type': 'application/json' },
  });
}

async function parseJson<T>(response: APIResponse): Promise<T> {
  return await response.json() as T;
}

async function newQaCustomerSession(): Promise<QaCustomerSession> {
  const ctx = await newRawContext();
  const auth = AuthHelper.fromEnv(ctx, baseURL);
  const session = await auth.getLoginSession();
  const email = process.env.QA_EMAIL ?? process.env.QA_USERNAME;

  if (!session.userId || !email) {
    await ctx.dispose();
    throw new Error('BP-TC-20125 requires QA_EMAIL/QA_USERNAME and login response data.userId.');
  }

  return {
    ctx,
    token: session.token,
    userId: session.userId,
    email,
  };
}

async function getUserToken(
  token: string,
  params: { email: string; type: string },
): Promise<{ response: APIResponse; envelope: ExtEnvelope }> {
  const ctx = await newRawContext();
  try {
    const response = await ctx.get('/ext/get-user-token', {
      headers: { Authorization: `Bearer ${token}` },
      params,
    });
    const envelope = await parseJson<ExtEnvelope>(response);
    logApiResponse('GET /ext/get-user-token', response.status(), envelope);

    return { response, envelope };
  } finally {
    await ctx.dispose();
  }
}

function redactExternalTokenFields<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => redactExternalTokenFields(item)) as T;
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  const clone: Record<string, unknown> = {};
  for (const [key, nestedValue] of Object.entries(value as Record<string, unknown>)) {
    clone[key] = TOKEN_KEYS.has(key) ? maskTokenForLogs(nestedValue) : redactExternalTokenFields(nestedValue);
  }

  return clone as T;
}

function maskTokenForLogs(value: unknown): unknown {
  if (typeof value !== 'string' || value.length === 0) {
    if (!value || typeof value !== 'object') {
      return value;
    }

    const clone: Record<string, unknown> = {};
    for (const [key, nestedValue] of Object.entries(value as Record<string, unknown>)) {
      clone[key] = TOKEN_VALUE_KEYS.has(key) ? maskTokenForLogs(nestedValue) : redactExternalTokenFields(nestedValue);
    }

    return clone;
  }

  return {
    value: `${value.slice(0, TOKEN_MASK_EDGE_CHARS)}...${value.slice(-TOKEN_MASK_EDGE_CHARS)}`,
    present: true,
    length: value.length,
  };
}

function logApiResponse(label: string, status: number, envelope: ExtEnvelope): void {
  console.log(`[API] ${label} -> ${status}`);
  console.log(`[API DEBUG] ${label}`);
  console.log(JSON.stringify(redactExternalTokenFields(sanitizeForLogs(envelope)), null, 2));
}

function extractToken(value: unknown): string | undefined {
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }

  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  for (const key of ['tok', 'token', 'accessToken', 'access_token', 'permanentToken', 'permanent_token']) {
    const candidate = record[key];
    if (typeof candidate === 'string' && candidate.length > 0) {
      return candidate;
    }
  }

  for (const candidate of Object.values(record)) {
    const nestedToken = extractToken(candidate);
    if (nestedToken) {
      return nestedToken;
    }
  }

  return undefined;
}

function decodeJwtPayload(token: string | undefined): Record<string, unknown> | undefined {
  if (!token || token.split('.').length !== 3) {
    return undefined;
  }

  try {
    const payload = token.split('.')[1];
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

function expectReturnedTokenForUser(envelope: ExtEnvelope, userId: string): void {
  const token = extractToken(envelope);
  expect(token).toBeTruthy();

  const payload = decodeJwtPayload(token);
  if (payload) {
    const payloadText = JSON.stringify(payload);
    expect(payloadText).toContain(userId);
  }
}

test.describe('User Service - External smoke tests', () => {
  test('BP-TC-20125: GET /ext/get-user-token returns a token for the configured QA customer @smoke @functional', async () => {
    const qaCustomer = await newQaCustomerSession();
    try {
      const { response, envelope } = await getUserToken(qaCustomer.token, {
        email: qaCustomer.email,
        type: EXT_TYPE,
      });

      expect(response.status()).toBe(200);
      expect(envelope.success).toBe(true);
      expect(envelope.code ?? 200).toBe(200);
      expectReturnedTokenForUser(envelope, qaCustomer.userId);
    } finally {
      await qaCustomer.ctx.dispose();
    }
  });

  test('BP-TC-20150: GET /ext/get-user-token must not return another user token when authenticated as QA customer @smoke @functional @security', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'security-finding',
      description:
        `Security issue: authenticated QA customer can request /ext/get-user-token with email=${CROSS_USER_EMAIL} and receive another user's token.`,
    });

    const qaCustomer = await newQaCustomerSession();

    try {
      const { response, envelope } = await getUserToken(qaCustomer.token, {
        email: CROSS_USER_EMAIL,
        type: EXT_TYPE,
      });

      const token = extractToken(envelope);

      console.log('Status:', response.status());
      console.log('Envelope:', JSON.stringify(envelope, null, 2));
      console.log('Extracted token:', token);

      // Secure expected behavior
      expect(response.status()).toBe(403);
      expect(envelope.success).toBe(false);
      expect(token).toBeUndefined();
    } finally {
      await qaCustomer.ctx.dispose();
    }
  });
});