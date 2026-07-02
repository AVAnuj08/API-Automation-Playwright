import { test, expect } from '@playwright/test';
import type { APIRequestContext, APIResponse } from '@playwright/test';
import { AuthHelper } from '../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../src/core/client';

class FakeResponse {
  constructor(
    private readonly statusCode: number,
    private readonly body: unknown,
  ) {}

  status(): number {
    return this.statusCode;
  }

  ok(): boolean {
    return this.statusCode >= 200 && this.statusCode < 300;
  }

  async json(): Promise<unknown> {
    return this.body;
  }
}

interface RecordedRequest {
  url: string;
  headers?: Record<string, string>;
  data?: unknown;
}

class FakeRequestContext {
  readonly posts: RecordedRequest[] = [];
  readonly gets: RecordedRequest[] = [];
  private postResponses: FakeResponse[] = [];
  private getResponses: FakeResponse[] = [];

  queuePost(status: number, body: unknown): void {
    this.postResponses.push(new FakeResponse(status, body));
  }

  queueGet(status: number, body: unknown): void {
    this.getResponses.push(new FakeResponse(status, body));
  }

  async post(url: string, options: { headers?: Record<string, string>; data?: unknown } = {}): Promise<APIResponse> {
    this.posts.push({ url, headers: options.headers, data: options.data });
    const response = this.postResponses.shift();
    if (!response) throw new Error(`No fake POST response queued for ${url}`);
    return response as unknown as APIResponse;
  }

  async get(url: string, options: { headers?: Record<string, string> } = {}): Promise<APIResponse> {
    this.gets.push({ url, headers: options.headers });
    const response = this.getResponses.shift();
    if (!response) throw new Error(`No fake GET response queued for ${url}`);
    return response as unknown as APIResponse;
  }
}

test.describe('centralized authentication framework', () => {
  test('TC-FW-AUTH-001: caches login token and deduplicates concurrent requests @functional', async () => {
    const ctx = new FakeRequestContext();
    ctx.queuePost(200, {
      success: true,
      data: { access_token: 'token-one' },
    });

    const auth = new AuthHelper(ctx as unknown as APIRequestContext, {
      baseURL: 'https://e2-api.botpenguin.com',
      username: 'qa@example.com',
      password: 'secret',
      agencyId: 'agency-id',
    });

    const [first, second, third] = await Promise.all([
      auth.getAuthToken(),
      auth.getAuthToken(),
      auth.getAuthToken(),
    ]);

    expect(first).toBe('token-one');
    expect(second).toBe('token-one');
    expect(third).toBe('token-one');
    expect(ctx.posts).toHaveLength(1);
    expect(ctx.posts[0].url).toBe('https://e2-api.botpenguin.com/auth/login');
    expect(ctx.posts[0].data).toEqual({
      username: 'qa@example.com',
      password: 'secret',
      _agency: 'agency-id',
    });

    await auth.getAuthToken();
    expect(ctx.posts).toHaveLength(1);
  });

  test('TC-FW-AUTH-002: injects token, refreshes on 401, and retries once @functional', async () => {
    const ctx = new FakeRequestContext();
    ctx.queuePost(200, { success: true, data: { access_token: 'expired-token' } });
    ctx.queueGet(401, { success: false, message: 'Unauthorized', code: 401, data: null });
    ctx.queuePost(200, { success: true, data: { access_token: 'fresh-token' } });
    ctx.queueGet(200, { success: true, message: 'OK', code: 200, data: { value: 1 } });

    const auth = new AuthHelper(ctx as unknown as APIRequestContext, {
      baseURL: 'https://e2-api.botpenguin.com',
      username: 'qa@example.com',
      password: 'secret',
      agencyId: 'agency-id',
    });
    const client = new BotPenguinClient(ctx as unknown as APIRequestContext, auth, 'https://e2-api.botpenguin.com');

    const envelope = await client.get<{ value: number }>('/secure-resource');

    expect(envelope.success).toBe(true);
    expect(envelope.data.value).toBe(1);
    expect(ctx.posts).toHaveLength(2);
    expect(ctx.gets).toHaveLength(2);
    expect(ctx.gets[0].headers?.Authorization).toBe('Bearer expired-token');
    expect(ctx.gets[1].headers?.Authorization).toBe('Bearer fresh-token');
  });

  test('TC-FW-AUTH-003: fails clearly when login succeeds without a token @functional', async () => {
    const ctx = new FakeRequestContext();
    ctx.queuePost(200, { success: true, data: {} });

    const auth = new AuthHelper(ctx as unknown as APIRequestContext, {
      baseURL: 'https://e2-api.botpenguin.com',
      username: 'qa@example.com',
      password: 'secret',
    });

    await expect(auth.getAuthToken()).rejects.toThrow(/Login response did not include an auth token/);
  });

  test('TC-FW-AUTH-004: exposes cached login session data without another login @functional', async () => {
    const ctx = new FakeRequestContext();
    ctx.queuePost(200, {
      success: true,
      data: { access_token: 'token-with-user', userId: 'user-123' },
    });

    const auth = new AuthHelper(ctx as unknown as APIRequestContext, {
      baseURL: 'https://e2-api.botpenguin.com',
      username: 'qa@example.com',
      password: 'secret',
    });

    const session = await auth.getLoginSession();

    expect(session.token).toBe('token-with-user');
    expect(session.userId).toBe('user-123');
    expect(await auth.getAuthToken()).toBe('token-with-user');
    expect(ctx.posts).toHaveLength(1);
  });

  test('TC-FW-AUTH-005: loads agency-user credentials from env and caches agency login session @functional', async () => {
    const ctx = new FakeRequestContext();
    ctx.queuePost(200, {
      success: true,
      data: { access_token: 'agency-token', userId: 'agency-user-123' },
    });

    const originalEnv = {
      QA_AGENCY_USERNAME: process.env.QA_AGENCY_USERNAME,
      QA_AGENCY_EMAIL: process.env.QA_AGENCY_EMAIL,
      QA_AGENCY_PASSWORD: process.env.QA_AGENCY_PASSWORD,
      QA_AGENCY_ID: process.env.QA_AGENCY_ID,
      QA_AGENCY_LOGIN_PATH: process.env.QA_AGENCY_LOGIN_PATH,
    };

    process.env.QA_AGENCY_USERNAME = 'agency@example.com';
    process.env.QA_AGENCY_EMAIL = '';
    process.env.QA_AGENCY_PASSWORD = 'agency-secret';
    process.env.QA_AGENCY_ID = 'agency-root-id';
    process.env.QA_AGENCY_LOGIN_PATH = '/auth/agency-login';

    try {
      const auth = AuthHelper.fromAgencyEnv(
        ctx as unknown as APIRequestContext,
        'https://e2-api.botpenguin.com',
      );

      const session = await auth.getLoginSession();

      expect(session.token).toBe('agency-token');
      expect(session.userId).toBe('agency-user-123');
      expect(await auth.getAuthToken()).toBe('agency-token');
      expect(ctx.posts).toHaveLength(1);
      expect(ctx.posts[0].url).toBe('https://e2-api.botpenguin.com/auth/agency-login');
      expect(ctx.posts[0].data).toEqual({
        username: 'agency@example.com',
        password: 'agency-secret',
        _agency: 'agency-root-id',
      });
    } finally {
      process.env.QA_AGENCY_USERNAME = originalEnv.QA_AGENCY_USERNAME;
      process.env.QA_AGENCY_EMAIL = originalEnv.QA_AGENCY_EMAIL;
      process.env.QA_AGENCY_PASSWORD = originalEnv.QA_AGENCY_PASSWORD;
      process.env.QA_AGENCY_ID = originalEnv.QA_AGENCY_ID;
      process.env.QA_AGENCY_LOGIN_PATH = originalEnv.QA_AGENCY_LOGIN_PATH;
    }
  });

  test('TC-FW-AUTH-006: loads super-admin credentials from env and caches super-admin login session @functional', async () => {
    const ctx = new FakeRequestContext();
    ctx.queuePost(200, {
      success: true,
      data: { access_token: 'super-admin-token', userId: 'super-admin-user-123' },
    });

    const originalEnv = {
      QA_SUPER_ADMIN_EMAIL: process.env.QA_SUPER_ADMIN_EMAIL,
      QA_SUPER_ADMIN_USERNAME: process.env.QA_SUPER_ADMIN_USERNAME,
      QA_SUPER_ADMIN_PASSWORD: process.env.QA_SUPER_ADMIN_PASSWORD,
      QA_SUPER_ADMIN_LOGIN_PATH: process.env.QA_SUPER_ADMIN_LOGIN_PATH,
    };

    process.env.QA_SUPER_ADMIN_EMAIL = 'super-admin@example.com';
    process.env.QA_SUPER_ADMIN_USERNAME = '';
    process.env.QA_SUPER_ADMIN_PASSWORD = 'super-admin-secret';
    process.env.QA_SUPER_ADMIN_LOGIN_PATH = '/auth/login/super-admin';

    try {
      const auth = AuthHelper.fromSuperAdminEnv(
        ctx as unknown as APIRequestContext,
        'https://e2-api.botpenguin.com',
      );

      const session = await auth.getLoginSession();

      expect(session.token).toBe('super-admin-token');
      expect(session.userId).toBe('super-admin-user-123');
      expect(await auth.getAuthToken()).toBe('super-admin-token');
      expect(ctx.posts).toHaveLength(1);
      expect(ctx.posts[0].url).toBe('https://e2-api.botpenguin.com/auth/login/super-admin');
      expect(ctx.posts[0].data).toEqual({
        username: 'super-admin@example.com',
        password: 'super-admin-secret',
      });
    } finally {
      process.env.QA_SUPER_ADMIN_EMAIL = originalEnv.QA_SUPER_ADMIN_EMAIL;
      process.env.QA_SUPER_ADMIN_USERNAME = originalEnv.QA_SUPER_ADMIN_USERNAME;
      process.env.QA_SUPER_ADMIN_PASSWORD = originalEnv.QA_SUPER_ADMIN_PASSWORD;
      process.env.QA_SUPER_ADMIN_LOGIN_PATH = originalEnv.QA_SUPER_ADMIN_LOGIN_PATH;
    }
  });
});
