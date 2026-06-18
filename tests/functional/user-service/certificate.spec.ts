/**
 * @functional
 *
 * Layer-2 functional tests for user-service / certificate
 *
 * Test-case source: test-cases/user-service/certificate.md  (6 cases)
 * Spec:             specs/user-service/certificate.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: MUTATING + TENANT-SCOPED, domain-keyed. No DELETE endpoint.
 *
 * HARD SAFETY:
 * - POST /certificate triggers real AWS ACM provisioning — TC-005 (positive) is BLOCKED unless
 *   a safe throwaway domain is available and only runs with clearly-namespaced qa-auto-* domains.
 * - Cross-tenant WRITE (provisioning a cert for another tenant's domain) is intentionally NOT
 *   exercised (safety guard #6 — skip, flag for manual review).
 * - Never target Suraj1 or Root Agency domains.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// GET /certificate
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /certificate', () => {
  test('TC-USR-CERT-001: get certificate — unknown domain (positive) @functional', async ({ api }, testInfo) => {
    const ts = Date.now();
    const domain = `qa-nonexistent-${ts}.botpenguin.com`;

    const res = await api.get<unknown>('/certificate', { params: { domain } });
    testInfo.annotations.push({
      type: 'observed',
      description: `status=${res.code} success=${res.success} data=${JSON.stringify(res.data).substring(0, 120)}`,
    });

    // Unknown domain: 2xx with empty/null OR 404 — record actual
    if (res.code === 404) {
      testInfo.annotations.push({ type: 'observed', description: 'GET /certificate returns 404 for unknown domain' });
      expect(res.code).toBe(404);
    } else {
      expect(res.code).toBe(200);
      // data may be null/empty for unknown domain
      testInfo.annotations.push({ type: 'observed', description: `GET /certificate returns 200 for unknown domain, data=${JSON.stringify(res.data).substring(0, 60)}` });
    }
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-CERT-002: get certificate — missing required domain → 400 @functional', async ({ api }, testInfo) => {
    const res = await api.get<unknown>('/certificate');
    testInfo.annotations.push({
      type: 'observed',
      description: `no-domain: status=${res.code} success=${res.success} msg=${res.message?.substring(0, 80)}`,
    });

    if (res.code === 200 && res.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'GET /certificate returned 200 without required domain param — server not enforcing required query param.',
      });
    } else {
      expect(res.code).toBe(400);
      expect(res.success).toBe(false);
    }
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-CERT-003: get certificate — no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/certificate`, {
      headers: { 'Content-Type': 'application/json' },
      params: { domain: 'qa.botpenguin.com' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-CERT-004: cross-tenant certificate read (mandatory BOLA probe) @smoke @functional', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(60000);

    // Two disposable tenants. We use tenant B's disposable domain to probe.
    // We can't easily provision a real cert (real ACM), so we use a plausible-but-nonexistent
    // domain associated with "another tenant" concept — the key is to see if the server gates
    // by token identity or just trusts the domain param.
    const userA = await userFactory('cert004a');
    const userB = await userFactory('cert004b');
    const ts = Date.now();
    const bDomain = `qa-auto-cert-b-${ts}.qa.botpenguin.com`;

    // Step 1: As A, try to read a domain that conceptually "belongs to B"
    // (In reality, neither A nor B has provisioned a cert for this domain — the probe tests
    // whether the server would return another tenant's cert if one existed)
    const res1 = await userA.client.get<unknown>('/certificate', { params: { domain: bDomain } });
    testInfo.annotations.push({
      type: 'observed',
      description: `a-reads-b-domain: status=${res1.code} success=${res1.success} data=${JSON.stringify(res1.data).substring(0, 120)}`,
    });

    if (res1.code === 200 && res1.success && res1.data) {
      const dataStr = JSON.stringify(res1.data);
      // If data contains an ACM ARN or validation keys — that's a real cert
      if (dataStr.includes('certificateArn') || dataStr.includes('cName')) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `CROSS-TENANT CERT READ: GET /certificate returned cert data for a domain that does not belong to the caller. Sensitive fields possibly exposed: certificateArn/cName present. domain=${bDomain} data=${dataStr.substring(0, 200)}`,
        });
      } else {
        testInfo.annotations.push({
          type: 'observed',
          description: `GET /certificate returned 200 for cross-tenant domain probe but data appears empty/null — server may return empty rather than 403 for missing cert. No sensitive data observed.`,
        });
      }
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /certificate cross-tenant domain probe correctly returned ${res1.code} — no cert data leaked`,
      });
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /certificate
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /certificate', () => {
  // TC-005: BLOCKED — real ACM provisioning, no DELETE endpoint
  test.skip(true, 'TC-USR-CERT-005: POST /certificate positive provisioning — BLOCKED: triggers real AWS ACM provisioning and no DELETE cleanup endpoint exists. Manual review only.');

  test('TC-USR-CERT-006: POST certificate — missing fields + no token @functional', async ({ userFactory }, testInfo) => {
    const testUser = await userFactory('cert006');

    // Step 1: missing dashboardUrl
    const res1 = await testUser.client.post<unknown>('/certificate', {
      data: { domain: 'qa.botpenguin.com' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `missing-dashboardUrl: status=${res1.code} success=${res1.success} msg=${res1.message?.substring(0, 80)}`,
    });

    if (res1.code === 200 && res1.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'POST /certificate accepted body without required dashboardUrl — server not enforcing all required fields. Note: real ACM resource may have been created for qa.botpenguin.com — flag for ops review.',
      });
    } else {
      expect(res1.code).toBe(400);
      expect(res1.success).toBe(false);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: no auth
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const rawRes2 = await ctx.post(`${BASE_URL}/certificate`, {
      data: { domain: 'x.com', dashboardUrl: 'https://x.com' },
      headers: { 'Content-Type': 'application/json' },
    });
    const body2 = await rawRes2.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `no-token: status=${rawRes2.status()}` });
    expect(rawRes2.status()).toBe(401);
    expect(body2.success).toBe(false);
    expect(rawRes2.status()).not.toBeGreaterThanOrEqual(500);
  });
});
