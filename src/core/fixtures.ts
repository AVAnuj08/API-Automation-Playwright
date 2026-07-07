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
 *                Returns { email, password, userId, customerId, createdParentId, token, client }.
 *                All factory-created users are deleted in fixture teardown via an agency-admin client,
 *                using the POST /customer `_id` with follow-up deletion verification.
 *
 *  testUser    — Creates a single fresh disposable user via userFactory("fixture");
 *                exposes { userId, customerId, createdParentId, email, api } for backwards compatibility
 *                with smoke.spec.ts.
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

import type { APIRequestContext } from '@playwright/test';
import { test as base, request as pwRequest } from '@playwright/test';
import { AuthHelper } from '../auth/auth-helper';
import type { AuthTokenProvider } from '../auth/auth-helper';
import { BotPenguinClient } from './client';
import type { Envelope } from './client';

const DEFAULT_E2_AGENCY_ID = '614c81464774d71b1fad621f';

// ------------------------------------------------------------------ types

export interface TestUserInfo {
  /** Canonical Mongo _id of the created test user (= login.data.userId) */
  userId: string;
  /** Canonical Mongo _id returned by POST /customer; used for cleanup */
  customerId: string;
  /** Parent agency id returned by POST /customer */
  createdParentId: string;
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
   * Exposes { userId, customerId, createdParentId, email, password, token, api, client }.
   * Teardown handled by userFactory.
   */
  testUser: DisposableUser;
}

// ------------------------------------------------------------------ shared helpers

interface CreatedCustomerRecord {
  _id: string;
  _parent: string;
  username: string;
  status: string;
  type: string;
}

interface CleanupTrackedUser extends DisposableUser {
  userCtx: APIRequestContext;
}

type AuthSource = string | AuthTokenProvider;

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

function getRequiredStringField(data: Record<string, unknown>, fieldName: string): string {
  const value = data[fieldName];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`userFactory: create response missing required field data.${fieldName}.`);
  }
  return value;
}

export function validateCreatedCustomerEnvelope(
  envelope: Envelope<Record<string, unknown>>,
  expectedEmail: string,
): CreatedCustomerRecord {
  if (envelope.success !== true) {
    throw new Error(
      `userFactory: POST /customer returned success=${String(envelope.success)} for "${expectedEmail}".`
    );
  }

  if (envelope.code !== 201) {
    throw new Error(
      `userFactory: POST /customer expected code 201 for "${expectedEmail}" but got ${String(envelope.code)}.`
    );
  }

  if (!envelope.data || typeof envelope.data !== 'object') {
    throw new Error(`userFactory: POST /customer response missing object data for "${expectedEmail}".`);
  }

  const data = envelope.data as Record<string, unknown>;
  const customerId = getRequiredStringField(data, '_id');
  const parentId = getRequiredStringField(data, '_parent');
  const username = getRequiredStringField(data, 'username');
  const status = getRequiredStringField(data, 'status');
  const type = getRequiredStringField(data, 'type');

  if (status !== 'ACTIVE') {
    throw new Error(`userFactory: expected data.status=ACTIVE for "${expectedEmail}" but got "${status}".`);
  }

  if (type !== 'CUSTOMER') {
    throw new Error(`userFactory: expected data.type=CUSTOMER for "${expectedEmail}" but got "${type}".`);
  }

  if (username !== expectedEmail) {
    throw new Error(
      `userFactory: expected data.username="${expectedEmail}" but got "${username}".`
    );
  }

  return {
    _id: customerId,
    _parent: parentId,
    username,
    status,
    type,
  };
}

export function isCustomerLookupDeleted(status: number, envelope?: Envelope<unknown> | null): boolean {
  if (status === 404) {
    return true;
  }

  if (envelope?.code === 404) {
    return true;
  }

  if (status === 400 && envelope?.message?.trim().toLowerCase() === 'no customer found') {
    return true;
  }

  return hasDeletedStatus(envelope);
}

export function areAllCustomerLookupsDeleted(
  lookups: Array<{ status: number; envelope?: Envelope<unknown> | null }>,
): boolean {
  return lookups.every((lookup) => isCustomerLookupDeleted(lookup.status, lookup.envelope));
}

export function resolveCustomerCleanupIds(customerId: string, userId?: string): string[] {
  const ids = [customerId, userId].filter((value): value is string => typeof value === 'string' && value.length > 0);
  return [...new Set(ids)];
}

function hasDeletedStatus(envelope?: Envelope<unknown> | null): boolean {
  if (!envelope?.data || typeof envelope.data !== 'object') {
    return false;
  }

  const status = (envelope.data as Record<string, unknown>).status;
  return typeof status === 'string' && status.toUpperCase() === 'DELETED';
}

async function getTokenFromSource(authSource: AuthSource): Promise<string> {
  if (typeof authSource === 'string') {
    return authSource;
  }

  return authSource.getAuthToken();
}

async function rawGetWithAuth(
  ctx: APIRequestContext,
  authSource: AuthSource,
  baseURL: string,
  path: string,
): Promise<{ status: number; envelope?: Envelope<unknown> }> {
  const token = await getTokenFromSource(authSource);
  let response = await ctx.get(`${baseURL}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (response.status() === 401 && typeof authSource !== 'string') {
    const refreshedToken = await authSource.refreshAuthToken();
    response = await ctx.get(`${baseURL}${path}`, {
      headers: {
        Authorization: `Bearer ${refreshedToken}`,
        'Content-Type': 'application/json',
      },
    });
  }

  let envelope: Envelope<unknown> | undefined;
  try {
    envelope = await response.json() as Envelope<unknown>;
  } catch {
    envelope = undefined;
  }

  return { status: response.status(), envelope };
}

export async function deleteAndVerifyCustomer(
  agencyClient: BotPenguinClient,
  agencyCtx: APIRequestContext,
  agencyAuth: AuthSource,
  baseURL: string,
  id: string,
): Promise<{ deleteRes: Envelope<unknown>; deleted: boolean; verifyRes: { status: number; envelope?: Envelope<unknown> } }> {
  let deleteRes = await agencyClient.delete(`/customer/${id}`);
  let verifyRes = await rawGetWithAuth(agencyCtx, agencyAuth, baseURL, `/customer/${id}`);
  let deleted = isCustomerLookupDeleted(verifyRes.status, verifyRes.envelope);

  if (!deleted && hasDeletedStatus(verifyRes.envelope)) {
    deleteRes = await agencyClient.delete(`/customer/delete/${id}`);
    verifyRes = await rawGetWithAuth(agencyCtx, agencyAuth, baseURL, `/customer/${id}`);
    deleted = isCustomerLookupDeleted(verifyRes.status, verifyRes.envelope);
  }

  return {
    deleteRes,
    deleted,
    verifyRes,
  };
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

    const agencyCtx = await pwRequest.newContext({ baseURL });
    const agencyAuth: AuthSource = agencyUsername && agencyPassword
      ? AuthHelper.fromAgencyEnv(agencyCtx, baseURL)
      : agencyToken as string;
    const agencyClient = new BotPenguinClient(agencyCtx, agencyAuth, baseURL);

    // Track all created users for teardown
    const createdUsers: CleanupTrackedUser[] = [];
    let counter = 0;
    const timestamp = Date.now();

    const factory = async (purpose = 'user'): Promise<DisposableUser> => {
      counter++;
      const email = `qa-auto-${purpose}-${timestamp}-${counter}@relinns.com`;
      const password = `QaAuto#Pass123`;
      const name = `QA Auto ${purpose} ${timestamp}`;

      const createEnvelope = await agencyClient.post<Record<string, unknown>>(
        '/customer',
        { data: { username: email, password, name } }
      );
      const createdCustomer = validateCreatedCustomerEnvelope(createEnvelope, email);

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
      const userId = loginSession.userId ?? createdCustomer._id;
      const client = new BotPenguinClient(userCtx, auth, baseURL);

      const user: CleanupTrackedUser = {
        userId,
        customerId: createdCustomer._id,
        createdParentId: createdCustomer._parent,
        email,
        password,
        token,
        api: client,
        client,
        userCtx,
      };
      createdUsers.push(user);
      return user;
    };

    // Provide factory to test
    await use(factory);

    // Teardown: delete all created users using the agency-admin client
    for (const user of createdUsers) {
      try {
        for (const trackedId of resolveCustomerCleanupIds(user.customerId, user.userId)) {
          const cleanup = await deleteAndVerifyCustomer(agencyClient, agencyCtx, agencyAuth, baseURL, trackedId);

          if (!cleanup.deleted) {
            console.warn(
              `[userFactory teardown] Customer "${user.email}" still present after cleanup. ` +
              `trackedId=${trackedId} customerId=${user.customerId} userId=${user.userId} ` +
              `deleteCode=${String(cleanup.deleteRes.code)} verifyStatus=${cleanup.verifyRes.status} ` +
              `deleteResponse=${JSON.stringify(agencyClient.redactForLogs(cleanup.deleteRes))} ` +
              `verifyResponse=${JSON.stringify(agencyClient.redactForLogs(cleanup.verifyRes.envelope ?? null))}`
            );
          }
        }
      } catch (err) {
        console.warn(`[userFactory teardown] Exception deleting "${user.email}" (customerId=${user.customerId}):`, err);
      } finally {
        await user.userCtx.dispose();
      }
    }

    await agencyCtx.dispose();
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
