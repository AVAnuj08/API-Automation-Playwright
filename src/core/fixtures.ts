/**
 * - Author: Anuj
 * - Date: 27 July 2026
 *
 * - Summary: Shared Playwright fixtures for BotPenguin API automation.
 *
 * - Description:
 * - This module defines the framework's safety boundary between shared read-only
 * - access and destructive test execution. It provides an authenticated api fixture
 * - for read-only calls, a userFactory fixture for disposable customer users, and a
 * - testUser convenience fixture for tests that need one isolated user.
 *
 * - Usage:
 * - Use api only for read-only calls against the shared QA seed account.
 * - Use userFactory or testUser for any mutation, security probe, or tenant-isolated flow.
 * - Created users are tracked and cleaned up through agency-authenticated teardown.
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

type AuthSource = AuthTokenProvider;

/**
 * - Author: Anuj
 * - Date: 27 July 2026
 *
 * - Summary: Resolve the agency id used for disposable customer creation.
 *
 * - Description:
 * - This helper reads QA_AGENCY_ID or E2_AGENCY_ID from the environment and falls
 * - back to the known E2 agency id when no explicit value is configured.
 *
 * - Usage:
 * - Used by userFactory before creating test customers.
 * - Keep this centralized so agency-scoped login behavior stays consistent.
 */
function resolveAgencyId(): string {
  const envId = process.env.QA_AGENCY_ID ?? process.env.E2_AGENCY_ID;
  if (envId) return envId;
  return DEFAULT_E2_AGENCY_ID;
}

function getRequiredStringField(data: Record<string, unknown>, fieldName: string): string {
  const value = data[fieldName];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`userFactory: create response missing required field data.${fieldName}.`);
  }
  return value;
}

/**
 * - Author: Anuj
 * - Date: 27 July 2026
 *
 * - Summary: Validate the POST /customer response used by disposable-user setup.
 *
 * - Description:
 * - This function checks that customer creation returned a successful envelope,
 * - validates the expected 201 code, and extracts the required customer fields.
 * - It also guards against unexpected username, status, or type drift.
 *
 * - Usage:
 * - Called immediately after userFactory creates a customer.
 * - Throws descriptive setup errors so tests do not continue with unsafe state.
 */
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

/**
 * - Author: Anuj
 * - Date: 27 July 2026
 *
 * - Summary: Determine whether a customer lookup represents a deleted user.
 *
 * - Description:
 * - This helper normalizes multiple live E2 deletion signals, including 404,
 * - envelope code 404, "No customer found", and data.status=DELETED.
 *
 * - Usage:
 * - Used by teardown verification after customer delete requests.
 * - Allows cleanup to handle service drift without hiding failed cleanup.
 */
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

/**
 * - Author: Anuj
 * - Date: 27 July 2026
 *
 * - Summary: Build the unique customer identifiers attempted during teardown.
 *
 * - Description:
 * - The live service can return different identifiers from POST /customer and
 * - login.data.userId. This helper keeps both ids available for cleanup while
 * - removing duplicates.
 *
 * - Usage:
 * - Used by userFactory teardown before deleteAndVerifyCustomer.
 * - Preserves cleanup coverage for the known customer-id/user-id mismatch.
 */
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

  if (response.status() === 401) {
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

/**
 * - Author: Anuj
 * - Date: 27 July 2026
 *
 * - Summary: Delete a customer and verify the record is no longer active.
 *
 * - Description:
 * - This helper performs customer deletion through the agency client and then
 * - verifies the result with an authenticated lookup. If the normal delete path
 * - does not remove the customer, it tries the alternate hard-delete route used
 * - by the live E2 service and verifies again.
 *
 * - Usage:
 * - Used by userFactory teardown for every disposable user id.
 * - Return values are logged by teardown when cleanup cannot be confirmed.
 */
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
   * - Author: Anuj
   * - Date: 27 July 2026
   *
   * - Summary: Worker-scoped shared QA authenticated API client.
   *
   * - Description:
   * - This fixture creates one APIRequestContext per worker and authenticates it
   * - through AuthHelper using QA seed credentials from the environment.
   *
   * - Usage:
   * - Use for read-only bootstrap and safe list/read assertions.
   * - Do not use this fixture for destructive tests or account mutations.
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
   * - Author: Anuj
   * - Date: 27 July 2026
   *
   * - Summary: Create disposable customer users for isolated API tests.
   *
   * - Description:
   * - This fixture authenticates as an agency user, creates test customers with
   * - timestamped emails, logs in each created user, and returns a user-scoped
   * - BotPenguinClient. All created users are cleaned up after the test.
   *
   * - Usage:
   * - Use for destructive tests, cross-tenant tests, and mutation flows.
   * - Call userFactory more than once in the same test for attacker/victim scenarios.
   */
  userFactory: async ({}, use) => {
    const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

    const agencyId = resolveAgencyId();
    const agencyUsername = process.env.QA_AGENCY_EMAIL ?? process.env.QA_AGENCY_USERNAME;
    const agencyPassword = process.env.QA_AGENCY_PASSWORD;

    if (!agencyUsername || !agencyPassword) {
      throw new Error(
        'userFactory fixture: configure QA_AGENCY_EMAIL/QA_AGENCY_USERNAME with QA_AGENCY_PASSWORD.'
      );
    }

    const agencyCtx = await pwRequest.newContext({ baseURL });
    const agencyAuth: AuthSource = AuthHelper.fromAgencyEnv(agencyCtx, baseURL);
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
              `deleteResponse=${JSON.stringify(cleanup.deleteRes)} ` +
              `verifyResponse=${JSON.stringify(cleanup.verifyRes.envelope ?? null)}`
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
   * - Author: Anuj
   * - Date: 27 July 2026
   *
   * - Summary: Convenience disposable user fixture for single-user tests.
   *
   * - Description:
   * - This fixture creates one disposable user by calling userFactory("fixture").
   * - It delegates teardown to userFactory so cleanup remains centralized.
   *
   * - Usage:
   * - Use when a test needs exactly one mutable customer account.
   * - Use userFactory directly when a test needs multiple users.
   */
  testUser: async ({ userFactory }, use) => {
    const user = await userFactory('fixture');
    await use(user);
    // teardown handled by userFactory
  },
});

export { expect } from '@playwright/test';
