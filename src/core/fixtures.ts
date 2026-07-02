/**
 * Playwright test fixtures for BotPenguin API testing.
 *
 * Fixtures provided:
 *
 *  api         — BotPenguinClient authenticated through AuthHelper using QA_EMAIL/QA_PASSWORD.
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
 *   QA_EMAIL        — Username/email for the shared QA seed account used by the `api` fixture.
 *   QA_PASSWORD     — Password for the shared QA seed account used by the `api` fixture.
 *   QA_AGENCY_EMAIL / QA_AGENCY_USERNAME + QA_AGENCY_PASSWORD
 *                  — Preferred way for userFactory/testUser to log in as an agency user and obtain
 *                    an access token for POST /customer.
 *   QA_AGENCY_TOKEN — Optional fallback JWT for Root Agency (type=AGENCY, agency id
 *                     614c81464774d71b1fad621f) when agency credentials are not configured.
 *   QA_AGENCY_ID    — _id of the parent agency (614c81464774d71b1fad621f for E2).
 *                     Preferred over decoding the JWT. Falls back to JWT _parent field.
 *   E2_BASE_URL     — (optional) defaults to https://e2-api.botpenguin.com
 */

import { test as base, request as pwRequest } from '@playwright/test';
import { AuthHelper } from '../auth/auth-helper';
import { BotPenguinClient } from './client';

const DEFAULT_E2_AGENCY_ID = '614c81464774d71b1fad621f';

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

export interface BotPenguinWorkerFixtures {
  /** Worker-scoped authenticated client for the shared QA seed account — read-only bootstrap */
  api: BotPenguinClient;
}

export interface BotPenguinFixtures {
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

function resolveAgencyId(agencyToken?: string): string {
  const envId = process.env.QA_AGENCY_ID;
  if (envId) return envId;
  if (!agencyToken) {
    return DEFAULT_E2_AGENCY_ID;
  }
  try {
    const payload = JSON.parse(
      Buffer.from(agencyToken.split('.')[1], 'base64').toString('utf8')
    );
    return (payload._id ?? payload._parent) as string;
  } catch {
    return DEFAULT_E2_AGENCY_ID;
  }
}

// ------------------------------------------------------------------ fixture implementation

export const test = base.extend<BotPenguinFixtures, BotPenguinWorkerFixtures>({
  /**
   * "api" fixture — authenticated client using AuthHelper credentials from .env
  */
  // eslint-disable-next-line no-empty-pattern
  api: [async ({}, use) => {
    const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

    const ctx = await pwRequest.newContext({ baseURL });
    const auth = AuthHelper.fromEnv(ctx, baseURL);
    const client = new BotPenguinClient(ctx, auth, baseURL);

    await use(client);

    await ctx.dispose();
  }, { scope: 'worker' }],

  /**
   * "userFactory" fixture
   *
   * Returns an async factory function. Each invocation creates one disposable user.
   * All created users are deleted during fixture teardown.
   */
  userFactory: async ({}, use) => {
    const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

    const agencyToken = process.env.QA_AGENCY_TOKEN;
    const agencyId = resolveAgencyId(agencyToken);
    const agencyUsername = process.env.QA_AGENCY_EMAIL ?? process.env.QA_AGENCY_USERNAME;
    const agencyPassword = process.env.QA_AGENCY_PASSWORD;

    if (!agencyToken && (!agencyUsername || !agencyPassword)) {
      throw new Error(
        'userFactory fixture: configure QA_AGENCY_EMAIL/QA_AGENCY_USERNAME with QA_AGENCY_PASSWORD, ' +
        'or provide QA_AGENCY_TOKEN as a fallback.'
      );
    }

    // Track all created users for teardown
    const createdUsers: DisposableUser[] = [];
    let counter = 0;
    const timestamp = Date.now();

    const factory = async (purpose = 'user'): Promise<DisposableUser> => {
      counter++;
      const email = `qa-auto-${purpose}-${timestamp}-${counter}@relinns.com`;
      const password = `QaAuto#Pass123`;
      const name = `QA Auto ${purpose} ${timestamp}`;

      // Step 1: Create via an authenticated agency session
      const agencyCtx = await pwRequest.newContext({ baseURL });
      const agencyAuth = agencyUsername && agencyPassword
        ? AuthHelper.fromAgencyEnv(agencyCtx, baseURL)
        : agencyToken as string;
      const agencyClient = new BotPenguinClient(agencyCtx, agencyAuth, baseURL);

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

      // Step 2: Login through AuthHelper to get canonical userId and access token
      const userCtx = await pwRequest.newContext({ baseURL });
      const auth = new AuthHelper(userCtx, {
        baseURL,
        username: email,
        password,
        agencyId,
      });
      const loginSession = await auth.getLoginSession();
      const token = loginSession.token;
      // NOTE: canonical userId = login.data.userId (POST /customer _id differs — known bug TC-USR-CUST-005)
      const userId = loginSession.userId ?? createEnvelope.data._id;
      const client = new BotPenguinClient(userCtx, auth, baseURL);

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
