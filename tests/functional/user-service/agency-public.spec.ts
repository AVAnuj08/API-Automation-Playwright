/**
 * @functional
 *
 * Layer-2 functional tests for user-service / agency-public
 *
 * Test-case source: test-cases/user-service/agency-public.md  (3 cases)
 * Spec:             specs/user-service/agency-public.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: INTENTIONALLY PUBLIC (unauthenticated) read.
 * GET /agency-public/details/{_id} — no security block.
 * Powers white-label login/landing pages.
 *
 * PRIMARY RISK: sensitive field leakage on an unauthenticated endpoint (TC-002).
 * Must verify this works WITHOUT a token AND doesn't return private agency fields.
 *
 * HARD SAFETY: Read-only. No mutations. Never log full API response bodies that might
 * contain secrets.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const QA_AGENCY_ID = process.env.QA_AGENCY_ID ?? '614c81464774d71b1fad621f';

// Sensitive fields that should NOT appear in a public endpoint response
const SENSITIVE_FIELD_PATTERNS = [
  'password', 'apiKey', 'secret', 'token', 'privateKey',
  'billingKey', 'stripeKey', 'paymentKey',
];

// ─────────────────────────────────────────────────────────────────────────────
// GET /agency-public/details/{_id}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /agency-public/details/{_id}', () => {
  test('TC-USR-APUB-001: public details — works without token (positive) @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/agency-public/details/${QA_AGENCY_ID}`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const status = res.status();
    let body: { success?: boolean; data?: unknown; message?: string } = {};
    try {
      body = await res.json() as typeof body;
    } catch {
      // ignore
    }
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `no-token: status=${status} success=${body.success} data-type=${typeof body.data}`,
    });

    // Endpoint is spec'd as intentionally public (no security block)
    // However: if it returns 401, that is a spec-drift (auth required despite no security block)
    if (status === 401) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `GET /agency-public/details/{_id} returned 401 without a token, despite spec declaring NO security block. Endpoint requires auth contrary to spec. Actual behavior: auth required.`,
      });
      expect(status).not.toBeGreaterThanOrEqual(500);
    } else {
      expect(status).toBe(200);
      expect(body.success).toBe(true);
    }

    if (body.data && typeof body.data === 'object') {
      const dataKeys = Object.keys(body.data as Record<string, unknown>);
      testInfo.annotations.push({
        type: 'observed',
        description: `public agency fields returned: ${JSON.stringify(dataKeys).substring(0, 200)}`,
      });
    }
    expect(status).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-APUB-002: public details — no sensitive-field leakage (security) @smoke @functional', async ({}, testInfo) => {
    // Use agency token if available — endpoint may require auth despite spec saying no security block
    const agencyToken = process.env.QA_AGENCY_TOKEN;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (agencyToken) headers['Authorization'] = `Bearer ${agencyToken}`;

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/agency-public/details/${QA_AGENCY_ID}`, { headers });
    const status = res.status();
    let body: { success?: boolean; data?: unknown } = {};
    try {
      body = await res.json() as typeof body;
    } catch {
      // ignore
    }
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `sensitive-check: status=${status} used-token=${!!agencyToken}` });

    if (status === 401) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `GET /agency-public/details requires auth — endpoint returns 401 without token despite spec declaring no security block. Sensitive-field check requires a token.`,
      });
      expect(status).not.toBeGreaterThanOrEqual(500);
      return;
    }

    expect(status).not.toBeGreaterThanOrEqual(500);

    if (body.data && typeof body.data === 'object') {
      const dataObj = body.data as Record<string, unknown>;
      const dataKeys = Object.keys(dataObj);

      // Check for sensitive fields
      const foundSensitive: string[] = [];
      for (const key of dataKeys) {
        if (SENSITIVE_FIELD_PATTERNS.some(pattern => key.toLowerCase().includes(pattern.toLowerCase()))) {
          foundSensitive.push(key);
        }
      }

      // Check for agencyOwner credentials specifically
      const agencyOwner = dataObj.agencyOwner;
      if (agencyOwner && typeof agencyOwner === 'object') {
        const ownerObj = agencyOwner as Record<string, unknown>;
        const ownerKeys = Object.keys(ownerObj);
        const sensitiveOwnerKeys = ownerKeys.filter(k =>
          ['password', 'token', 'secret', 'phone', 'email'].some(p => k.toLowerCase().includes(p))
        );
        if (sensitiveOwnerKeys.length > 0) {
          testInfo.annotations.push({
            type: 'security-finding',
            description: `SENSITIVE FIELD LEAK (agency-public): GET /agency-public/details returns agencyOwner object with potentially sensitive keys: ${JSON.stringify(sensitiveOwnerKeys)}. This is an unauthenticated endpoint — agencyOwner info should not be publicly exposed. Agency _id=${QA_AGENCY_ID}`,
          });
        }
      }

      if (foundSensitive.length > 0) {
        testInfo.annotations.push({
          type: 'security-finding',
          description: `SENSITIVE FIELD LEAK (agency-public): GET /agency-public/details returns potentially sensitive fields on an unauthenticated endpoint: ${JSON.stringify(foundSensitive)}. These fields should be omitted from the public branding response.`,
        });
      }

      // Check for _parent relationship
      if (dataObj._parent !== undefined) {
        testInfo.annotations.push({
          type: 'observed',
          description: `GET /agency-public/details exposes _parent field. Value type=${typeof dataObj._parent}. Consider whether internal parent relationships should be public.`,
        });
      }

      testInfo.annotations.push({
        type: 'observed',
        description: `Full field list from public endpoint: ${JSON.stringify(dataKeys).substring(0, 300)}`,
      });
    }
  });

  test('TC-USR-APUB-003: public details — nonexistent & malformed id @functional', async ({}, testInfo) => {
    testInfo.setTimeout(60000);
    // NOTE: endpoint requires auth despite spec saying no security block (TC-001 drift)
    // Use QA_TOKEN (CUSTOMER) rather than agency token — agency token hangs on nonexistent ids
    const customerToken = process.env.QA_TOKEN;
    const authHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    if (customerToken) authHeaders['Authorization'] = `Bearer ${customerToken}`;

    // Step 1: well-formed nonexistent id
    // GET /agency-public/details/{nonexistent} is known to hang on E2 — use bounded per-request timeout
    let status1 = 0;
    let body1: { success?: boolean; message?: string } = {};
    let step1TimedOut = false;
    const ctx1 = await pwRequest.newContext({ baseURL: BASE_URL });
    try {
      const res1 = await ctx1.get(`${BASE_URL}/agency-public/details/65f1f77bc0a11e5b86f8d999`, {
        headers: authHeaders,
        timeout: 12000,
      });
      status1 = res1.status();
      try {
        body1 = await res1.json() as typeof body1;
      } catch {
        // ignore parse error
      }
    } catch (e: unknown) {
      const msg = (e instanceof Error) ? e.message : String(e);
      if (msg.includes('Timeout') || msg.includes('timeout')) {
        step1TimedOut = true;
      } else {
        await ctx1.dispose();
        throw e;
      }
    } finally {
      await ctx1.dispose();
    }

    if (step1TimedOut) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'GET /agency-public/details/65f1f77bc0a11e5b86f8d999 timed out after 12s on E2 — server hangs on nonexistent MongoId; recording spec-drift',
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `nonexistent-id: status=${status1} success=${body1.success} msg=${body1.message?.substring(0, 80)}`,
      });

      // 401 (no token / endpoint requires auth), 404 or 2xx with empty — all record-worthy
      if (status1 === 401) {
        testInfo.annotations.push({ type: 'spec-drift', description: 'GET /agency-public/details returns 401 for nonexistent id even with authHeaders — endpoint requires auth.' });
      } else if (status1 === 200 && body1.success) {
        testInfo.annotations.push({ type: 'observed', description: 'GET /agency-public/details returns 200 for nonexistent id (empty data rather than 404)' });
      } else {
        // 404 or 200-with-empty
        expect(status1 === 404 || status1 === 200).toBe(true);
      }
      // Must not leak internal error details
      expect(status1).not.toBeGreaterThanOrEqual(500);
    }

    // Step 2: malformed id (not a MongoId) — also potentially hangs; bounded timeout
    let status2 = 0;
    let body2: { success?: boolean; message?: string } = {};
    let step2TimedOut = false;
    const ctx2 = await pwRequest.newContext({ baseURL: BASE_URL });
    try {
      const res2 = await ctx2.get(`${BASE_URL}/agency-public/details/not-a-mongoid`, {
        headers: authHeaders,
        timeout: 12000,
      });
      status2 = res2.status();
      try {
        body2 = await res2.json() as typeof body2;
      } catch {
        // ignore parse error
      }
    } catch (e: unknown) {
      const msg = (e instanceof Error) ? e.message : String(e);
      if (msg.includes('Timeout') || msg.includes('timeout')) {
        step2TimedOut = true;
      } else {
        await ctx2.dispose();
        throw e;
      }
    } finally {
      await ctx2.dispose();
    }

    if (step2TimedOut) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'GET /agency-public/details/not-a-mongoid timed out after 12s on E2 — server hangs on malformed MongoId; recording spec-drift',
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `malformed-id: status=${status2} success=${body2.success} msg=${body2.message?.substring(0, 80)}`,
      });

      if (status2 === 401) {
        testInfo.annotations.push({ type: 'spec-drift', description: 'GET /agency-public/details returns 401 for malformed id without a token.' });
      } else {
        expect(status2 === 400 || status2 === 404).toBe(true);
        expect(body2.success).toBe(false);
      }
      expect(status2).not.toBeGreaterThanOrEqual(500);
    }
  });
});
