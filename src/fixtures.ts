/**
 * Playwright test fixtures for BotPenguin API testing.
 *
 * Fixtures provided:
 *
 *  api         — BotPenguinClient authenticated with QA_TOKEN (Suraj1 account).
 *                Safe for read-only calls. Never use to change password / disable account.
 *
 *  userFactory — Async factory: `userFactory(purpose)` creates a fresh disposable user
 *                (qa-auto-<purpose>-<timestamp>-<counter>@relinns.com) on each call.
 *                Returns { email, password, userId, token, client }.
 *                All factory-created users are deleted in fixture teardown (tolerate 401/404).
 *
 *  testUser    — Creates a single fresh disposable user via userFactory("fixture");
 *                exposes { userId, email, api } for backwards compatibility with smoke.spec.ts.
 *                Teardown handled by userFactory.
 *
 * ENV VARS required:
 *   QA_TOKEN        — JWT for Suraj1 (type=CUSTOMER); used by the `api` fixture for read-only calls.
 *   QA_AGENCY_TOKEN — JWT for Root Agency (type=AGENCY, agency id 614c81464774d71b1fad621f);
 *                     required by userFactory / testUser to POST /customer. Fail-fast if missing.
 *   QA_AGENCY_ID    — _id of the parent agency (614c81464774d71b1fad621f for E2).
 *                     Preferred over decoding the JWT. Falls back to JWT _parent field.
 *   E2_BASE_URL     — (optional) defaults to https://e2-api.botpenguin.com
 */

import { test as base, request as pwRequest } from '@playwright/test';
import { BotPenguinClient } from './client';

// ------------------------------------------------------------------ types

export interface TestUserInfo {
  /** Canonical Mongo _id of the created test user (= login.data.userId) */
  userId: string;
  /** Email address of the test user */
  email: string;
  /** Plain-text password used at creation */
  password: string;
  /** Bearer token for the test user */
  token: string;
  /** BotPenguinClient authenticated as the test user */
  api: BotPenguinClient;
  /** BotPenguinClient alias — same object as `api`, matches the `client` field contract */
  client: BotPenguinClient;
}

/** Type returned by userFactory */
export type DisposableUser = TestUserInfo;

export interface BotPenguinFixtures {
  /** Authenticated client for the QA_TOKEN (Suraj1) account — read-only bootstrap */
  api: BotPenguinClient;

  /**
   * Factory fixture — call to obtain a fresh disposable user.
   * Each call creates one user; all users are deleted in teardown.
   * Supports cross-tenant test patterns: a single test can call factory twice.
   *
   * @param purpose  Short label for the email prefix (e.g. "auth007", "tenantA").
   *                 Email will be: qa-auto-<purpose>-<timestamp>-<counter>@relinns.com
   */
  userFactory: (purpose?: string) => Promise<DisposableUser>;

  /**
   * Convenience fixture that creates a single test user via userFactory("fixture").
   * Exposes { userId, email, password, token, api, client }.
   * Teardown handled by userFactory.
   */
  testUser: DisposableUser;
}

// ------------------------------------------------------------------ shared helpers

function resolveAgencyId(agencyToken: string): string {
  const envId = process.env.QA_AGENCY_ID;
  if (envId) return envId;
  try {
    const payload = JSON.parse(
      Buffer.from(agencyToken.split('.')[1], 'base64').toString('utf8')
    );
    return (payload._id ?? payload._parent) as string;
  } catch {
    throw new Error(
      'userFactory: QA_AGENCY_ID is not set and could not decode agency id from QA_AGENCY_TOKEN JWT payload.'
    );
  }
}

// ------------------------------------------------------------------ fixture implementation

export const test = base.extend<BotPenguinFixtures>({
  /**
   * "api" fixture — authenticated client using QA_TOKEN from .env
   */
  // eslint-disable-next-line no-empty-pattern
  api: async ({}, use) => {
    const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
    const token = process.env.QA_TOKEN;
    if (!token) {
      throw new Error('QA_TOKEN is not set in .env. Cannot create authenticated API client.');
    }

    const ctx = await pwRequest.newContext({ baseURL });
    const client = new BotPenguinClient(ctx, token, baseURL);

    await use(client);

    await ctx.dispose();
  },

  /**
   * "userFactory" fixture
   *
   * Returns an async factory function. Each invocation creates one disposable user.
   * All created users are deleted during fixture teardown.
   */
  userFactory: async ({}, use) => {
    const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

    const agencyToken = process.env.QA_AGENCY_TOKEN;
    if (!agencyToken) {
      throw new Error(
        'userFactory fixture: QA_AGENCY_TOKEN is not set in .env. ' +
        'This must be a JWT with type=AGENCY (Root Agency 614c81464774d71b1fad621f).'
      );
    }

    const agencyId = resolveAgencyId(agencyToken);

    // Track all created users for teardown
    const createdUsers: DisposableUser[] = [];
    let counter = 0;
    const timestamp = Date.now();

    const factory = async (purpose = 'user'): Promise<DisposableUser> => {
      counter++;
      const email = `qa-auto-${purpose}-${timestamp}-${counter}@relinns.com`;
      const password = `QaAuto#Pass123`;
      const name = `QA Auto ${purpose} ${timestamp}`;

      // Step 1: Create via agency token
      const agencyCtx = await pwRequest.newContext({ baseURL });
      const agencyClient = new BotPenguinClient(agencyCtx, agencyToken, baseURL);

      const createEnvelope = await agencyClient.post<{ _id: string; name: string; status: string }>(
        '/customer',
        { data: { username: email, password, name } }
      );
      await agencyCtx.dispose();

      if (!createEnvelope.success) {
        throw new Error(
          `userFactory: failed to create user "${email}". ` +
          `API message: ${createEnvelope.message} (code: ${createEnvelope.code})`
        );
      }

      // Step 2: Login to get canonical userId and access token
      const userCtx = await pwRequest.newContext({ baseURL });
      const loginRes = await userCtx.post(`${baseURL}/auth/login`, {
        data: { username: email, password, _agency: agencyId },
        headers: { 'Content-Type': 'application/json' },
      });
      const loginEnvelope = await loginRes.json() as {
        success: boolean;
        message: string;
        data: { access_token: string; userId?: string };
      };

      if (!loginEnvelope.success) {
        await userCtx.dispose();
        throw new Error(
          `userFactory: login failed for "${email}". API message: ${loginEnvelope.message}`
        );
      }

      const token = loginEnvelope.data.access_token;
      // NOTE: canonical userId = login.data.userId (POST /customer _id differs — known bug TC-USR-CUST-005)
      const userId = loginEnvelope.data.userId ?? createEnvelope.data._id;
      const client = new BotPenguinClient(userCtx, token, baseURL);

      const user: DisposableUser = { email, password, userId, token, api: client, client };
      createdUsers.push(user);
      return user;
    };

    // Provide factory to test
    await use(factory);

    // Teardown: delete all created users
    for (const user of createdUsers) {
      try {
        const res = await user.client.delete(`/customer/${user.userId}`);
        if (!res.success) {
          // 401 = user already deleted by the test; 404 = already gone — both fine
          if (res.code !== 401 && res.code !== 404) {
            console.warn(
              `[userFactory teardown] DELETE /customer/${user.userId} returned success=false for "${user.email}". ` +
              `message: ${res.message} (code: ${res.code}) — resource may be stranded.`
            );
          }
        }
      } catch (err) {
        console.warn(`[userFactory teardown] Exception deleting "${user.email}":`, err);
      }
    }
  },

  /**
   * "testUser" fixture — convenience wrapper over userFactory for single-user tests.
   * Re-implements on top of userFactory so teardown is handled there.
   */
  testUser: async ({ userFactory }, use) => {
    const user = await userFactory('fixture');
    await use(user);
    // teardown handled by userFactory
  },
});

export { expect } from '@playwright/test';
