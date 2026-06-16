/**
 * @smoke @functional
 *
 * Smoke tests for the user-service — basic health checks against E2.
 *
 * Endpoints exercised:
 *  (a) GET /role        — specs/user-service/role.openapi.json  (operationId: listRoles)
 *  (b) GET /role        — unauthenticated, expects 401
 *  (c) GET /customer    — specs/user-service/customer.openapi.json (operationId: getCustomerProfile)
 *  (d) testUser fixture — full lifecycle: create → login → GET /customer as test user → teardown → verify deletion
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

// ------------------------------------------------------------------ (a) GET /role → 200, success=true, array data

test('GET /role returns 200 with success=true and array data @smoke @functional', async ({ api }) => {
  const envelope = await api.get<unknown[]>('/role');

  // Envelope-level assertions
  expect(envelope.success, `Expected success=true, got message="${envelope.message}"`).toBe(true);

  // The spec says data is an array of roles (or a paginated wrapper).
  // Accept either: a plain array, or an object with a docs/data/roles array.
  const isArray = Array.isArray(envelope.data);
  const isObjectWithArray =
    envelope.data !== null &&
    typeof envelope.data === 'object' &&
    (Array.isArray((envelope.data as Record<string, unknown>)['docs']) ||
      Array.isArray((envelope.data as Record<string, unknown>)['data']) ||
      Array.isArray((envelope.data as Record<string, unknown>)['roles']));

  expect(
    isArray || isObjectWithArray,
    `Expected data to be an array or paginated object, got: ${JSON.stringify(envelope.data).slice(0, 200)}`
  ).toBe(true);
});

// ------------------------------------------------------------------ (b) Unauthenticated GET /role → 401

test('GET /role without token returns 401 @smoke @functional', async () => {
  const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

  // Create a fresh context with NO auth header
  const ctx = await pwRequest.newContext({ baseURL });
  const response = await ctx.get(`${baseURL}/role`, {
    headers: { 'Content-Type': 'application/json' },
  });

  expect(
    response.status(),
    `Expected HTTP 401 for unauthenticated request, got ${response.status()}`
  ).toBe(401);

  await ctx.dispose();
});

// ------------------------------------------------------------------ (c) GET /customer → 200, success=true, profile object

test('GET /customer returns authenticated profile with success=true @smoke @functional', async ({ api }) => {
  // spec: specs/user-service/customer.openapi.json, operationId: getCustomerProfile
  // Returns the authenticated customer/agent/custom-user/agency profile
  const envelope = await api.get<Record<string, unknown>>('/customer');

  expect(envelope.success, `Expected success=true, got message="${envelope.message}"`).toBe(true);

  // Profile should be an object with at least _id
  expect(typeof envelope.data, 'Expected data to be an object').toBe('object');
  expect(envelope.data).not.toBeNull();
  expect(
    typeof (envelope.data as Record<string, unknown>)['_id'],
    'Expected profile to have _id field'
  ).toBe('string');
});

// ------------------------------------------------------------------ (d) testUser fixture — full user lifecycle @smoke @functional @destructive

test(
  'testUser fixture creates and tears down a fresh test user @smoke @functional @destructive',
  async ({ testUser }) => {
    // The fixture (src/fixtures.ts) has already:
    //   1. Created qa-auto-fixture-<timestamp>@relinns.com via POST /customer (QA_AGENCY_TOKEN)
    //   2. Logged in via POST /auth/login and stored the user's own token in testUser.api

    // Basic fixture sanity assertions
    expect(typeof testUser.userId, 'userId should be a string').toBe('string');
    expect(testUser.userId.length, 'userId should be non-empty').toBeGreaterThan(0);

    // Email follows qa-auto-fixture-<timestamp>[-<counter>]@relinns.com convention
    // (userFactory appends a per-call counter suffix when one test creates multiple users)
    expect(testUser.email).toMatch(/^qa-auto-fixture-\d+(-\d+)?@relinns\.com$/);

    // ---- Step 1: Authenticated GET /customer as the test user ----
    // The test user can fetch their own profile using their own token
    const profile = await testUser.api.get<Record<string, unknown>>('/customer');
    expect(
      profile.success,
      `GET /customer as test user failed: ${profile.message}`
    ).toBe(true);
    expect(profile.data).not.toBeNull();
    expect(
      (profile.data as Record<string, unknown>)['_id'],
      'Profile _id should match testUser.userId'
    ).toBe(testUser.userId);

    // ---- Step 2: Explicit DELETE /customer/{userId} as the test user ----
    // DELETE /customer (no param) returns 404 for agency-created sub-customers on E2.
    // The correct path is DELETE /customer/{userId} — confirmed by manual probe (HTTP 200).
    // The fixture teardown will also call this path; if the user is already gone it logs
    // a warning but does not throw (graceful idempotency).
    const deleteEnvelope = await testUser.api.delete<Record<string, unknown>>(
      `/customer/${testUser.userId}`
    );
    expect(
      deleteEnvelope.success,
      `DELETE /customer/${testUser.userId} failed: ${deleteEnvelope.message}`
    ).toBe(true);

    // ---- Step 3: Verify the user is gone ----
    // Observed behaviour on E2 (2026-06-10): after DELETE, GET /customer with the old
    // token returns HTTP 401 with success=false (token invalidated by deletion).
    const profileAfterDelete = await testUser.api.get<Record<string, unknown>>('/customer');
    expect(
      profileAfterDelete.success,
      'Expected GET /customer to fail after user deletion, but success=true was returned'
    ).toBe(false);
  }
);
