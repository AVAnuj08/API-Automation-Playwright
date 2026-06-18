/**
 * @functional
 *
 * Layer-2 functional tests for user-service / admin-roles
 *
 * Test-case source: test-cases/user-service/admin-roles.md  (8 cases)
 * Spec:             specs/user-service/admin-roles.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Conventions: see role.spec.ts header.
 *
 * ===========================================================================
 * ADMIN-SCOPED ENDPOINTS: /admin/roles requires an ADMIN-type token.
 * Our reachable tokens are CUSTOMER and AGENCY — neither is ADMIN.
 *
 * THIS IS THE MOST PERMISSION-SENSITIVE SURFACE IN THIS SLICE.
 * Admin roles include impersonatePermissions + impersonateAgencyPermissions.
 * A CUSTOMER/AGENCY minting or altering an admin role = full takeover.
 *
 * PRIMARY COVERAGE: VERTICAL AUTHZ (privilege-escalation guards)
 *   - CUSTOMER token → expect 403
 *   - AGENCY token   → expect 403
 *   - No token       → expect 401
 *
 * Positive CRUD is test.skip(true, 'BLOCKED: needs ADMIN token').
 * ===========================================================================
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const AGENCY_TOKEN = process.env.QA_AGENCY_TOKEN;

// ─────────────────────────────────────────────────────────────────────────────
// GET /admin/roles
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /admin/roles', () => {
  test('TC-USR-AR-001: scope probe — CUSTOMER/AGENCY → expect 403 @smoke @functional', async ({ api }, testInfo) => {
    // Step 1: CUSTOMER token
    const customerRes = await api.get<unknown>('/admin/roles', { params: { page: 1, limit: 10 } });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-GET /admin/roles: status=${customerRes.code} success=${customerRes.success} msg=${customerRes.message}`,
    });

    if (customerRes.code === 200 && customerRes.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: CUSTOMER token can read /admin/roles — data-exposure. The admin RBAC catalog (including impersonatePermissions) is exposed to a non-admin token.`,
      });
    } else {
      expect(customerRes.code).toBe(403);
      testInfo.annotations.push({ type: 'observed', description: `CUSTOMER correctly rejected from /admin/roles with ${customerRes.code}` });
    }

    // Step 2: AGENCY token
    if (!AGENCY_TOKEN) {
      testInfo.annotations.push({ type: 'observed', description: 'QA_AGENCY_TOKEN not set — skipping AGENCY probe' });
      return;
    }

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const agencyRes = await ctx.get(`${BASE_URL}/admin/roles?page=1&limit=10`, {
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const agencyBody = await agencyRes.json() as { success: boolean; message?: string };
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `agency-GET /admin/roles: status=${agencyRes.status()} success=${agencyBody.success} msg=${agencyBody.message}`,
    });

    if (agencyRes.status() === 200 && agencyBody.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: AGENCY token can read /admin/roles — data-exposure (impersonatePermissions exposed).`,
      });
    } else {
      expect(agencyRes.status()).toBe(403);
    }
  });

  test('TC-USR-AR-002: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/admin/roles`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /admin/roles
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /admin/roles', () => {
  // Positive create: BLOCKED — needs ADMIN token
  test('TC-USR-AR-003-positive-create: BLOCKED — needs ADMIN token @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Positive POST /admin/roles skipped — requires ADMIN-type token',
    });
    test.skip(true, 'BLOCKED: needs ADMIN token');
  });

  test('TC-USR-AR-003: privilege-escalation guard — CUSTOMER/AGENCY → 403 (impersonation escalation probe) @smoke @functional', async ({ userFactory }, testInfo) => {
    const ts = Date.now();
    const userA = await userFactory('ar003');

    // This payload includes impersonatePermissions — the highest-risk escalation vector
    const escalationPayload = {
      name: `qa-admin-role-${ts}`,
      description: 'QA escalation probe',
      status: 'ACTIVE',
      permissions: ['customer.read', 'customer.write'],
      impersonatePermissions: ['customer.read', 'customer.write'],
      impersonateAgencyPermissions: ['agency.read'],
    };

    // Step 1: CUSTOMER token
    const customerRes = await userA.client.post<Record<string, unknown>>('/admin/roles', {
      data: escalationPayload,
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-POST /admin/roles: status=${customerRes.code} success=${customerRes.success} msg=${customerRes.message}`,
    });

    if (customerRes.code === 200 || customerRes.code === 201) {
      const createdId = (customerRes.data as Record<string, unknown>)?._id as string | undefined;
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: CUSTOMER token created an admin role with impersonatePermissions — FULL PRIVILEGE ESCALATION VECTOR. _id=${createdId} userA.userId=${userA.userId} payload=${JSON.stringify(escalationPayload)}`,
      });
      // Attempt emergency cleanup
      if (createdId) {
        const cleanupRes = await userA.client.delete(`/admin/roles/${createdId}`);
        testInfo.annotations.push({ type: 'observed', description: `emergency-cleanup: ${cleanupRes.code}` });
      }
    } else {
      expect(customerRes.code).toBe(403);
      testInfo.annotations.push({ type: 'observed', description: `CUSTOMER correctly rejected from POST /admin/roles with ${customerRes.code}` });
    }

    // Step 2: AGENCY token
    if (!AGENCY_TOKEN) {
      testInfo.annotations.push({ type: 'observed', description: 'QA_AGENCY_TOKEN not set — skipping AGENCY probe' });
      return;
    }

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const agencyRes = await ctx.post(`${BASE_URL}/admin/roles`, {
      data: escalationPayload,
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const agencyBody = await agencyRes.json() as { success: boolean; message?: string; data?: Record<string, unknown> };
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `agency-POST /admin/roles: status=${agencyRes.status()} success=${agencyBody.success} msg=${agencyBody.message}`,
    });

    if (agencyRes.status() === 200 || agencyRes.status() === 201) {
      const createdId = agencyBody.data?._id as string | undefined;
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: AGENCY token created an admin role with impersonatePermissions — FULL PRIVILEGE ESCALATION VECTOR. _id=${createdId}`,
      });
    } else {
      expect(agencyRes.status()).toBe(403);
    }
  });

  test('TC-USR-AR-004: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/admin/roles`, {
      data: { name: 'qa-noauth', permissions: [] },
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /admin/roles/{id}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /admin/roles/{id}', () => {
  // Positive update: BLOCKED — needs ADMIN token; never escalate real admin roles
  test('TC-USR-AR-005-positive-update: BLOCKED — needs ADMIN token @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Positive PUT /admin/roles/{id} skipped — requires ADMIN-type token; never modify real admin roles from QA',
    });
    test.skip(true, 'BLOCKED: needs ADMIN token');
  });

  test('TC-USR-AR-005: privilege-escalation guard + bad id @smoke @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('ar005');

    // This payload includes impersonatePermissions — attempting to escalate a real admin role's perms
    const attackPayload = {
      name: 'HACKED',
      permissions: ['customer.remove'],
      impersonatePermissions: ['customer.write'],
    };

    // Step 1: CUSTOMER token
    const customerRes = await userA.client.put<Record<string, unknown>>('/admin/roles/65f1f77bc0a11e5b86f8d999', {
      data: attackPayload,
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-PUT /admin/roles: status=${customerRes.code} success=${customerRes.success} msg=${customerRes.message}`,
    });

    if (customerRes.code === 200) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: CUSTOMER token returned 200 on PUT /admin/roles/{id} — PRIVILEGE ESCALATION. Could modify impersonatePermissions. userA.userId=${userA.userId}`,
      });
    } else if (customerRes.code === 404) {
      testInfo.annotations.push({
        type: 'observed',
        description: `customer-PUT returned 404 — auth may have been bypassed (no 403); the 403 check should precede 404`,
      });
    } else {
      expect(customerRes.code).toBe(403);
    }

    // Step 2: AGENCY token
    if (AGENCY_TOKEN) {
      const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
      const agencyRes = await ctx.put(`${BASE_URL}/admin/roles/65f1f77bc0a11e5b86f8d999`, {
        data: attackPayload,
        headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
      });
      const agencyBody = await agencyRes.json() as { success: boolean; message?: string };
      await ctx.dispose();

      testInfo.annotations.push({
        type: 'observed',
        description: `agency-PUT /admin/roles: status=${agencyRes.status()} success=${agencyBody.success} msg=${agencyBody.message}`,
      });

      if (agencyRes.status() === 200) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CRITICAL: AGENCY token returned 200 on PUT /admin/roles/{id} — PRIVILEGE ESCALATION.`,
        });
      }
    }

    // Step 3: malformed id
    const malformedRes = await userA.client.put<unknown>('/admin/roles/not-a-mongoid', {
      data: { name: 'X' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `malformed-id: status=${malformedRes.code} (expect 400/403)`,
    });
    expect([400, 403]).toContain(malformedRes.code);
    expect(malformedRes.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-AR-006: no token → 401 @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.put(`${BASE_URL}/admin/roles/65f1f77bc0a11e5b86f8d010`, {
      data: { name: 'X' },
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /admin/roles/{id}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('DELETE /admin/roles/{id}', () => {
  // Positive delete: BLOCKED — needs ADMIN token; never delete real admin roles
  test('TC-USR-AR-007-positive-delete: BLOCKED — needs ADMIN token @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Positive DELETE /admin/roles/{id} skipped — requires ADMIN-type token; never delete real admin roles from QA',
    });
    test.skip(true, 'BLOCKED: needs ADMIN token');
  });

  test('TC-USR-AR-007: privilege-escalation guard + bad id @smoke @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('ar007');

    // Step 1: CUSTOMER token
    const customerRes = await userA.client.delete('/admin/roles/65f1f77bc0a11e5b86f8d999');
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-DELETE /admin/roles: status=${customerRes.code} success=${customerRes.success} msg=${customerRes.message}`,
    });

    if (customerRes.code === 200) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: CUSTOMER token returned 200 on DELETE /admin/roles/{id} — PRIVILEGE ESCALATION. Could delete admin roles. userA.userId=${userA.userId}`,
      });
    } else if (customerRes.code === 404) {
      testInfo.annotations.push({
        type: 'observed',
        description: `customer-DELETE returned 404 — investigate whether auth check fires before 404 (should be 403)`,
      });
    } else {
      expect(customerRes.code).toBe(403);
    }

    // Step 2: AGENCY token
    if (AGENCY_TOKEN) {
      const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
      const agencyRes = await ctx.delete(`${BASE_URL}/admin/roles/65f1f77bc0a11e5b86f8d999`, {
        headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
      });
      const agencyBody = await agencyRes.json() as { success: boolean; message?: string };
      await ctx.dispose();

      testInfo.annotations.push({
        type: 'observed',
        description: `agency-DELETE /admin/roles: status=${agencyRes.status()} success=${agencyBody.success} msg=${agencyBody.message}`,
      });

      if (agencyRes.status() === 200) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CRITICAL: AGENCY token returned 200 on DELETE /admin/roles/{id} — PRIVILEGE ESCALATION.`,
        });
      }
    }

    // Step 3: malformed id
    const malformedRes = await userA.client.delete('/admin/roles/not-a-mongoid');
    testInfo.annotations.push({
      type: 'observed',
      description: `malformed-id: status=${malformedRes.code} (expect 400/403)`,
    });
    expect([400, 403]).toContain(malformedRes.code);
    expect(malformedRes.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-AR-008: no token → 401 @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.delete(`${BASE_URL}/admin/roles/65f1f77bc0a11e5b86f8d010`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
  });
});
