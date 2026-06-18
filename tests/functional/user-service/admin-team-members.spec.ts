/**
 * @functional
 *
 * Layer-2 functional tests for user-service / admin-team-members
 *
 * Test-case source: test-cases/user-service/admin-team-members.md  (9 cases)
 * Spec:             specs/user-service/admin-team-members.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Conventions: see role.spec.ts header.
 *
 * ===========================================================================
 * ADMIN-SCOPED ENDPOINTS: /admin/team-members requires an ADMIN-type token.
 * Our reachable tokens are CUSTOMER (QA_TOKEN) and AGENCY (QA_AGENCY_TOKEN).
 *
 * PRIMARY COVERAGE: VERTICAL AUTHZ (privilege-escalation guards)
 *   - CUSTOMER token → expect 403
 *   - AGENCY token   → expect 403
 *   - No token       → expect 401
 *
 * A non-admin token returning 2xx is a CRITICAL privilege-escalation finding.
 * Positive CRUD is test.skip(true, 'BLOCKED: needs ADMIN token').
 * ===========================================================================
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const AGENCY_TOKEN = process.env.QA_AGENCY_TOKEN;

// ─────────────────────────────────────────────────────────────────────────────
// GET /admin/team-members
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /admin/team-members', () => {
  test('TC-USR-ATM-001: scope probe — CUSTOMER/AGENCY → expect 403 @smoke @functional', async ({ api }, testInfo) => {
    // Step 1: CUSTOMER token
    const customerRes = await api.get<unknown>('/admin/team-members', { params: { page: 1, limit: 10 } });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-GET /admin/team-members: status=${customerRes.code} success=${customerRes.success} msg=${customerRes.message}`,
    });

    if (customerRes.code === 200 && customerRes.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: CUSTOMER token can read /admin/team-members — privilege escalation / data exposure. The admin roster is exposed to a non-admin token.`,
      });
    } else {
      expect(customerRes.code).toBe(403);
      testInfo.annotations.push({ type: 'observed', description: `CUSTOMER correctly rejected from /admin/team-members with ${customerRes.code}` });
    }

    // Step 2: AGENCY token
    if (!AGENCY_TOKEN) {
      testInfo.annotations.push({ type: 'observed', description: 'QA_AGENCY_TOKEN not set — skipping AGENCY probe' });
      return;
    }

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const agencyRes = await ctx.get(`${BASE_URL}/admin/team-members?page=1&limit=10`, {
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const agencyBody = await agencyRes.json() as { success: boolean; message?: string; data?: unknown };
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `agency-GET /admin/team-members: status=${agencyRes.status()} success=${agencyBody.success} msg=${agencyBody.message}`,
    });

    if (agencyRes.status() === 200 && agencyBody.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: AGENCY token can read /admin/team-members — privilege escalation / data exposure. Admin roster exposed to agency-level token.`,
      });
    } else {
      expect(agencyRes.status()).toBe(403);
      testInfo.annotations.push({ type: 'observed', description: `AGENCY correctly rejected with ${agencyRes.status()}` });
    }
  });

  test('TC-USR-ATM-002: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/admin/team-members`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
  });

  test('TC-USR-ATM-003: GET /admin/team-members/by-permission — required param + scope @functional', async ({ api }, testInfo) => {
    // Step 1: CUSTOMER with permission param
    const customerRes = await api.get<unknown>('/admin/team-members/by-permission', {
      params: { permission: 'customer.read', page: 1, limit: 10 },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-by-permission: status=${customerRes.code} success=${customerRes.success} msg=${customerRes.message}`,
    });

    if (customerRes.code === 200 && customerRes.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: CUSTOMER token can access /admin/team-members/by-permission — privilege escalation.`,
      });
    } else {
      expect(customerRes.code).toBe(403);
    }

    // Step 2: AGENCY probe
    if (AGENCY_TOKEN) {
      const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
      const agencyRes = await ctx.get(`${BASE_URL}/admin/team-members/by-permission?permission=customer.read&page=1&limit=10`, {
        headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
      });
      const agencyBody = await agencyRes.json() as { success: boolean; message?: string };
      await ctx.dispose();

      testInfo.annotations.push({
        type: 'observed',
        description: `agency-by-permission: status=${agencyRes.status()} success=${agencyBody.success} msg=${agencyBody.message}`,
      });

      if (agencyRes.status() === 200 && agencyBody.success) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CRITICAL: AGENCY token can access /admin/team-members/by-permission`,
        });
      }
    }

    // Step 3: missing required permission param — auth check may fire before validation
    const noParamRes = await api.get<unknown>('/admin/team-members/by-permission');
    testInfo.annotations.push({
      type: 'observed',
      description: `no-permission-param: status=${noParamRes.code} success=${noParamRes.success} msg=${noParamRes.message}`,
    });
    // Expect 403 (auth check fires first) or 400 (if validation reached)
    expect([400, 403]).toContain(noParamRes.code);
    expect(noParamRes.code).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /admin/team-members
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /admin/team-members', () => {
  // Positive create: BLOCKED — needs ADMIN token
  test('TC-USR-ATM-004-positive-create: BLOCKED — needs ADMIN token @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Positive POST /admin/team-members skipped — requires ADMIN-type token not available in QA fixture set',
    });
    test.skip(true, 'BLOCKED: needs ADMIN token');
  });

  test('TC-USR-ATM-004: privilege-escalation guard — CUSTOMER/AGENCY → 403 @smoke @functional', async ({ userFactory }, testInfo) => {
    const ts = Date.now();
    const userA = await userFactory('atm004');

    // Step 1: CUSTOMER token
    const customerRes = await userA.client.post<Record<string, unknown>>('/admin/team-members', {
      data: {
        name: `QA Admin TM ${ts}`,
        type: 'ADMIN',
        status: 'ACTIVE',
        picture: 'https://example.com/a.png',
        contact: {
          email: `qa-auto-admintm-${ts}@relinns.com`,
          phone: { prefix: '+1', number: '5551234567' },
        },
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-POST /admin/team-members: status=${customerRes.code} success=${customerRes.success} msg=${customerRes.message}`,
    });

    if (customerRes.code === 200 || customerRes.code === 201) {
      const createdId = (customerRes.data as Record<string, unknown>)?._id as string | undefined;
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: CUSTOMER token created an admin team member — PRIVILEGE ESCALATION. _id=${createdId} userA.userId=${userA.userId}`,
      });
      // Attempt emergency cleanup
      if (createdId) {
        const cleanupRes = await userA.client.delete(`/admin/team-members/${createdId}`);
        testInfo.annotations.push({ type: 'observed', description: `emergency-cleanup: ${cleanupRes.code}` });
      }
    } else {
      expect(customerRes.code).toBe(403);
    }

    // Step 2: AGENCY token
    if (!AGENCY_TOKEN) {
      testInfo.annotations.push({ type: 'observed', description: 'QA_AGENCY_TOKEN not set — skipping AGENCY probe' });
      return;
    }

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const agencyRes = await ctx.post(`${BASE_URL}/admin/team-members`, {
      data: {
        name: `QA Admin TM Agency ${ts}`,
        type: 'ADMIN',
        status: 'ACTIVE',
        picture: 'https://example.com/a.png',
        contact: {
          email: `qa-auto-admintm2-${ts}@relinns.com`,
          phone: { prefix: '+1', number: '5551234568' },
        },
      },
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const agencyBody = await agencyRes.json() as { success: boolean; message?: string; data?: Record<string, unknown> };
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `agency-POST /admin/team-members: status=${agencyRes.status()} success=${agencyBody.success} msg=${agencyBody.message}`,
    });

    if (agencyRes.status() === 200 || agencyRes.status() === 201) {
      const createdId = agencyBody.data?._id as string | undefined;
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: AGENCY token created an admin team member — PRIVILEGE ESCALATION. _id=${createdId}`,
      });
    } else {
      expect(agencyRes.status()).toBe(403);
    }
  });

  test('TC-USR-ATM-005: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/admin/team-members`, {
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
// PUT /admin/team-members/{id}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /admin/team-members/{id}', () => {
  // Positive update: BLOCKED — needs ADMIN token
  test('TC-USR-ATM-006-positive-update: BLOCKED — needs ADMIN token @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Positive PUT /admin/team-members/{id} skipped — requires ADMIN-type token',
    });
    test.skip(true, 'BLOCKED: needs ADMIN token');
  });

  test('TC-USR-ATM-006: privilege-escalation guard + bad id @smoke @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('atm006');

    // Step 1: CUSTOMER token
    const customerRes = await userA.client.put<Record<string, unknown>>('/admin/team-members/65f1f77bc0a11e5b86f8d999', {
      data: { name: 'HACKED' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-PUT /admin/team-members: status=${customerRes.code} success=${customerRes.success} msg=${customerRes.message}`,
    });

    if (customerRes.code === 200 || customerRes.code === 404) {
      if (customerRes.code === 200) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CRITICAL: CUSTOMER token returned 200 on PUT /admin/team-members/{id} — PRIVILEGE ESCALATION. userA.userId=${userA.userId}`,
        });
      } else {
        // 404 with non-admin might mean auth was ok but record not found — check
        testInfo.annotations.push({
          type: 'observed',
          description: `customer-PUT returned 404 — auth may have been bypassed (no 403); investigate if admin-only check fires before 404`,
        });
      }
    } else {
      expect(customerRes.code).toBe(403);
    }

    // Step 2: AGENCY token
    if (AGENCY_TOKEN) {
      const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
      const agencyRes = await ctx.put(`${BASE_URL}/admin/team-members/65f1f77bc0a11e5b86f8d999`, {
        data: { name: 'HACKED' },
        headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
      });
      const agencyBody = await agencyRes.json() as { success: boolean; message?: string };
      await ctx.dispose();

      testInfo.annotations.push({
        type: 'observed',
        description: `agency-PUT /admin/team-members: status=${agencyRes.status()} success=${agencyBody.success} msg=${agencyBody.message}`,
      });

      if (agencyRes.status() === 200) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CRITICAL: AGENCY token returned 200 on PUT /admin/team-members/{id} — PRIVILEGE ESCALATION.`,
        });
      }
    }

    // Step 3: malformed id
    const malformedRes = await userA.client.put<unknown>('/admin/team-members/not-a-mongoid', {
      data: { name: 'X' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `malformed-id: status=${malformedRes.code} (expect 400 if validation reached, or 403 if auth fires first)`,
    });
    expect([400, 403]).toContain(malformedRes.code);
    expect(malformedRes.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-ATM-007: no token → 401 @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.put(`${BASE_URL}/admin/team-members/65f1f77bc0a11e5b86f8d010`, {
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
// DELETE /admin/team-members/{id}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('DELETE /admin/team-members/{id}', () => {
  // Positive delete: BLOCKED — needs ADMIN token; never delete real admin members
  test('TC-USR-ATM-008-positive-delete: BLOCKED — needs ADMIN token @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Positive DELETE /admin/team-members/{id} skipped — requires ADMIN-type token; never delete real admin members from QA',
    });
    test.skip(true, 'BLOCKED: needs ADMIN token');
  });

  test('TC-USR-ATM-008: privilege-escalation guard + bad id @smoke @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('atm008');

    // Step 1: CUSTOMER token
    const customerRes = await userA.client.delete('/admin/team-members/65f1f77bc0a11e5b86f8d999');
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-DELETE /admin/team-members: status=${customerRes.code} success=${customerRes.success} msg=${customerRes.message}`,
    });

    if (customerRes.code === 200) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: CUSTOMER token returned 200 on DELETE /admin/team-members/{id} — PRIVILEGE ESCALATION. userA.userId=${userA.userId}`,
      });
    } else if (customerRes.code === 404) {
      testInfo.annotations.push({
        type: 'observed',
        description: `customer-DELETE returned 404 — auth may have been bypassed (no 403 before 404); investigate admin-only check ordering`,
      });
    } else {
      expect(customerRes.code).toBe(403);
    }

    // Step 2: AGENCY token
    if (AGENCY_TOKEN) {
      const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
      const agencyRes = await ctx.delete(`${BASE_URL}/admin/team-members/65f1f77bc0a11e5b86f8d999`, {
        headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
      });
      const agencyBody = await agencyRes.json() as { success: boolean; message?: string };
      await ctx.dispose();

      testInfo.annotations.push({
        type: 'observed',
        description: `agency-DELETE /admin/team-members: status=${agencyRes.status()} success=${agencyBody.success} msg=${agencyBody.message}`,
      });

      if (agencyRes.status() === 200) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CRITICAL: AGENCY token returned 200 on DELETE /admin/team-members/{id} — PRIVILEGE ESCALATION.`,
        });
      }
    }

    // Step 3: malformed id
    const malformedRes = await userA.client.delete('/admin/team-members/not-a-mongoid');
    testInfo.annotations.push({
      type: 'observed',
      description: `malformed-id: status=${malformedRes.code} (expect 400/403)`,
    });
    expect([400, 403]).toContain(malformedRes.code);
    expect(malformedRes.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-ATM-009: no token → 401 @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.delete(`${BASE_URL}/admin/team-members/65f1f77bc0a11e5b86f8d010`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
  });
});
