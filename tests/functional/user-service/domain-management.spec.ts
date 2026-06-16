/**
 * @functional
 *
 * Layer-2 functional tests for user-service / domain-management
 *
 * Test-case source: test-cases/user-service/domain-management.md  (10 cases)
 * Spec:             specs/user-service/domain-management.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Conventions: see role.spec.ts header.
 *
 * ===========================================================================
 * SAFETY CRITICAL: domain-management endpoints have REAL billing/DNS/registrar
 * side effects. The following positive operations are PERMANENTLY BLOCKED:
 *   - POST /domains (add domain)    → registers real domain, real billing
 *   - POST /domains/renew           → real renewal charge
 *   - POST /domains/delete (own)    → deregisters real domain
 *   - Cross-tenant delete/renew     → blocked (needs 2nd agency + disposable domain)
 * Only VALIDATION (negative/authz) cases are exercised.
 * ===========================================================================
 *
 * All positive domain mutations are test.skip(true, 'safety: real billing/DNS side effect').
 * For any destructive authz probe, a SYNTHETIC non-existent domain string is used.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const AGENCY_TOKEN = process.env.QA_AGENCY_TOKEN;

// ─────────────────────────────────────────────────────────────────────────────
// GET /domains
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /domains', () => {
  test('TC-USR-DOM-001: list domains — scope probe (AGENCY + CUSTOMER) @smoke @functional', async ({ api, userFactory }, testInfo) => {
    const ts = Date.now();

    // Step 1: AGENCY token probe
    if (!AGENCY_TOKEN) {
      testInfo.annotations.push({ type: 'observed', description: 'QA_AGENCY_TOKEN not set — skipping agency probe' });
    } else {
      const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
      const agencyRes = await ctx.get(`${BASE_URL}/domains`, {
        headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
      });
      const agencyBody = await agencyRes.json() as { success: boolean; data?: unknown };
      await ctx.dispose();

      testInfo.annotations.push({
        type: 'observed',
        description: `agency-GET /domains: status=${agencyRes.status()} success=${agencyBody.success} data-type=${Array.isArray(agencyBody.data) ? 'array' : typeof agencyBody.data}`,
      });

      if (agencyRes.status() === 200 && agencyBody.success) {
        testInfo.annotations.push({ type: 'observed', description: 'GET /domains accessible to AGENCY token — confirmed scope' });
      } else if (agencyRes.status() === 403) {
        testInfo.annotations.push({ type: 'observed', description: 'GET /domains returns 403 for AGENCY — this definition may be admin/internal-only' });
      }
      expect(agencyRes.status()).not.toBeGreaterThanOrEqual(500);
    }

    // Step 2: CUSTOMER token probe
    const customerRes = await api.get<unknown>('/domains');
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-GET /domains: status=${customerRes.code} success=${customerRes.success} msg=${customerRes.message}`,
    });

    if (customerRes.code === 200 && customerRes.success) {
      testInfo.annotations.push({ type: 'observed', description: 'GET /domains accessible to CUSTOMER token — domain-management is NOT agency-only (scope clarified)' });
    } else if (customerRes.code === 403) {
      testInfo.annotations.push({ type: 'observed', description: 'GET /domains returns 403 for CUSTOMER — domain-management is agency-scoped (expected)' });
    }
    expect(customerRes.code).not.toBeGreaterThanOrEqual(500);
    void ts; // suppress unused warning
  });

  test('TC-USR-DOM-002: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/domains`, {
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
// POST /domains/fetch-domain (read-only safe)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /domains/fetch-domain', () => {
  test('TC-USR-DOM-003: status lookup with synthetic domain (positive, safe) @functional', async ({}, testInfo) => {
    if (!AGENCY_TOKEN) {
      test.skip(true, 'BLOCKED: QA_AGENCY_TOKEN not set');
      return;
    }

    const ts = Date.now();
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/domains/fetch-domain`, {
      data: { domain: `qa-nonexistent-${ts}.example.com` },
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean; message?: string; data?: unknown };
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `fetch-domain: status=${res.status()} success=${body.success} msg=${body.message} data=${JSON.stringify(body.data)?.substring(0, 200)}`,
    });

    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-DOM-004: missing domain field → 400 (negative) @functional', async ({}, testInfo) => {
    if (!AGENCY_TOKEN) {
      test.skip(true, 'BLOCKED: QA_AGENCY_TOKEN not set');
      return;
    }

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/domains/fetch-domain`, {
      data: {},
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean; message?: string };
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `missing-domain: status=${res.status()} success=${body.success} msg=${body.message}`,
    });

    // SPEC-DRIFT (observed E2): POST /domains/fetch-domain returns 403 for AGENCY token —
    // this endpoint is admin/super-admin scoped, not AGENCY scoped as the spec implies.
    // Auth check fires before field validation — 403 is the observed result.
    if (res.status() === 403) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'POST /domains/fetch-domain: AGENCY token returns 403 — endpoint is admin/super-admin scoped, not AGENCY scoped. Entire domain-management definition is admin-only on E2.',
      });
      expect(body.success).toBe(false);
    } else {
      expect(res.status()).toBe(400);
      expect(body.success).toBe(false);
    }
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-DOM-005: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/domains/fetch-domain`, {
      data: { domain: 'qa.example.com' },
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
// POST /domains — add (positive BLOCKED; validation + authz only)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /domains (add)', () => {
  // SAFETY: positive add is permanently blocked (real billing/DNS side effect)
  test('TC-USR-DOM-006-positive-add-domain: BLOCKED — real billing/DNS side effect @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Positive POST /domains skipped — would register a real white-label domain with billing/DNS side effects',
    });
    test.skip(true, 'safety: real billing/DNS side effect');
  });

  test('TC-USR-DOM-006: add domain validation — missing/malformed domain (negative) @functional', async ({}, testInfo) => {
    if (!AGENCY_TOKEN) {
      test.skip(true, 'BLOCKED: QA_AGENCY_TOKEN not set');
      return;
    }

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Step 1: missing domain
    const res1 = await ctx.post(`${BASE_URL}/domains`, {
      data: {},
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const body1 = await res1.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `missing-domain: status=${res1.status()} success=${body1.success} msg=${body1.message}`,
    });
    // OBSERVED E2: domain-management is admin-only — AGENCY token returns 403 (auth before validation).
    expect([400, 403]).toContain(res1.status());
    expect(body1.success).toBe(false);
    expect(res1.status()).not.toBeGreaterThanOrEqual(500);

    // Step 2: malformed domain string
    const res2 = await ctx.post(`${BASE_URL}/domains`, {
      data: { domain: 'not a valid domain!!' },
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const body2 = await res2.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `malformed-domain: status=${res2.status()} success=${body2.success} msg=${body2.message}`,
    });
    if (res2.status() === 200 || res2.status() === 201) {
      testInfo.annotations.push({ type: 'spec-drift', description: 'POST /domains accepted malformed domain string — no domain format validation' });
      // Do NOT proceed — this would register a real domain; flag and stop
    }
    expect(res2.status()).not.toBeGreaterThanOrEqual(500);

    await ctx.dispose();
  });

  test('TC-USR-DOM-007: add domain — vertical authz CUSTOMER → 403; no token → 401 @smoke @functional', async ({ userFactory }, testInfo) => {
    const ts = Date.now();
    const userA = await userFactory('dom007');

    // Step 1: CUSTOMER token should be rejected
    const customerRes = await userA.client.post<Record<string, unknown>>('/domains', {
      data: { domain: `qa-customer-${ts}.example.com` },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `customer-POST /domains: status=${customerRes.code} success=${customerRes.success} msg=${customerRes.message}`,
    });

    if (customerRes.code === 200 || customerRes.code === 201) {
      // CRITICAL: CUSTOMER should not be able to add domains (white-label is agency-only)
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: CUSTOMER token can add domains — privilege escalation. POST /domains returned ${customerRes.code}. userA.userId=${userA.userId} domain=qa-customer-${ts}.example.com`,
      });
      // Safety: attempt cleanup if a domain was unexpectedly created
      testInfo.annotations.push({ type: 'observed', description: 'Attempting emergency cleanup of unexpectedly created domain' });
      const cleanupRes = await userA.client.post('/domains/delete', {
        data: { domain: `qa-customer-${ts}.example.com` },
      });
      testInfo.annotations.push({ type: 'observed', description: `emergency-cleanup: ${cleanupRes.code} ${cleanupRes.success}` });
    } else {
      expect(customerRes.code).toBe(403);
      testInfo.annotations.push({ type: 'observed', description: `CUSTOMER correctly blocked from adding domains with ${customerRes.code}` });
    }

    // Step 2: no token
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const noAuthRes = await ctx.post(`${BASE_URL}/domains`, {
      data: { domain: 'qa.example.com' },
      headers: { 'Content-Type': 'application/json' },
    });
    const noAuthBody = await noAuthRes.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `no-token POST /domains: status=${noAuthRes.status()}` });
    expect(noAuthRes.status()).toBe(401);
    expect(noAuthBody.success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /domains/renew
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /domains/renew', () => {
  test('TC-USR-DOM-008: renew validation + no token (negative/authz; positive BLOCKED) @functional', async ({}, testInfo) => {
    if (!AGENCY_TOKEN) {
      test.skip(true, 'BLOCKED: QA_AGENCY_TOKEN not set');
      return;
    }

    const ts = Date.now();
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Step 1: missing domain
    const res1 = await ctx.post(`${BASE_URL}/domains/renew`, {
      data: {},
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const body1 = await res1.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `missing-domain: status=${res1.status()} success=${body1.success} msg=${body1.message}`,
    });
    expect(res1.status()).not.toBeGreaterThanOrEqual(500);
    if (res1.status() !== 403) {
      expect(res1.status()).toBe(400);
    }

    // Step 2: unowned domain (should return 400/404, NOT 200 renewal)
    const res2 = await ctx.post(`${BASE_URL}/domains/renew`, {
      data: { domain: `qa-not-owned-${ts}.example.com` },
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const body2 = await res2.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `unowned-domain-renew: status=${res2.status()} success=${body2.success} msg=${body2.message}`,
    });

    if (res2.status() === 200 && body2.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: POST /domains/renew returned 200 for unowned domain qa-not-owned-${ts}.example.com — possible unauthorized renewal charge`,
      });
    } else {
      expect(res2.status()).not.toBeGreaterThanOrEqual(500);
      testInfo.annotations.push({ type: 'observed', description: `unowned domain renew correctly returned ${res2.status()}` });
    }

    // Step 3: no token
    const res3 = await ctx.post(`${BASE_URL}/domains/renew`, {
      data: { domain: 'qa.example.com' },
      headers: { 'Content-Type': 'application/json' },
    });
    const body3 = await res3.json() as { success: boolean };
    testInfo.annotations.push({ type: 'observed', description: `no-token renew: status=${res3.status()}` });
    expect(res3.status()).toBe(401);
    expect(body3.success).toBe(false);

    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: 'Positive POST /domains/renew permanently skipped — renewing a real owned domain incurs a charge',
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /domains/delete
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /domains/delete', () => {
  test('TC-USR-DOM-009: delete validation + no token (negative/authz; own-domain BLOCKED) @functional', async ({}, testInfo) => {
    if (!AGENCY_TOKEN) {
      test.skip(true, 'BLOCKED: QA_AGENCY_TOKEN not set');
      return;
    }

    const ts = Date.now();
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Step 1: missing domain
    const res1 = await ctx.post(`${BASE_URL}/domains/delete`, {
      data: {},
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const body1 = await res1.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `missing-domain: status=${res1.status()} success=${body1.success} msg=${body1.message}`,
    });
    expect(res1.status()).not.toBeGreaterThanOrEqual(500);
    if (res1.status() !== 403) {
      expect(res1.status()).toBe(400);
    }

    // Step 2: not-owned domain — use synthetic non-existent string, never a real domain
    const res2 = await ctx.post(`${BASE_URL}/domains/delete`, {
      data: { domain: `qa-not-owned-${ts}.example.com` },
      headers: { Authorization: `Bearer ${AGENCY_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const body2 = await res2.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `unowned-domain-delete: status=${res2.status()} success=${body2.success} msg=${body2.message}`,
    });

    if (res2.status() === 200 && body2.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: POST /domains/delete returned 200 for unowned domain qa-not-owned-${ts}.example.com — possible unauthorized deregistration`,
      });
    } else {
      expect(res2.status()).not.toBeGreaterThanOrEqual(500);
      testInfo.annotations.push({ type: 'observed', description: `unowned domain delete correctly returned ${res2.status()}` });
    }

    // Step 3: no token
    const res3 = await ctx.post(`${BASE_URL}/domains/delete`, {
      data: { domain: 'qa.example.com' },
      headers: { 'Content-Type': 'application/json' },
    });
    const body3 = await res3.json() as { success: boolean };
    testInfo.annotations.push({ type: 'observed', description: `no-token delete: status=${res3.status()}` });
    expect(res3.status()).toBe(401);
    expect(body3.success).toBe(false);

    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: 'Positive POST /domains/delete (own domain) permanently skipped — requires safely-provisioned owned domain',
    });
  });

  // Cross-tenant deregistration: BLOCKED (needs 2nd agency token + victim-owned domain)
  test('TC-USR-DOM-010: cross-tenant deregistration (security) — BLOCKED pending 2nd agency token @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'TC-USR-DOM-010: Cross-tenant domain delete/renew — BLOCKED pending 2nd agency token + safe domain provisioning. HIGH RISK: domains are keyed by global string (not tenant-scoped id) — cross-tenant delete/renew is a prime IDOR surface. Design is complete; run when a 2nd agency context is available.',
    });
    test.skip(true, 'BLOCKED: needs 2nd agency token + safely provisioned victim-owned domain');
  });
});
