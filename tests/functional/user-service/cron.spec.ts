/**
 * @functional
 *
 * Layer-2 functional tests for user-service / cron
 *
 * Test-case source: test-cases/user-service/cron.md  (3 cases)
 * Spec:             specs/user-service/cron.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: SERVICE/SCHEDULER-SCOPED triggers (3 GET endpoints, all declared WITHOUT
 * a security block). Calling these kicks off REAL side-effecting batch jobs.
 *
 * HARD SAFETY: Only single-shot unauthenticated reachability/authz probes per endpoint.
 * NO execution assertions, NO repeated calls. Per safety guard #1 — if a call would actually
 * fire a job (2xx), record as security-finding and STOP. Never loop or automate in CI.
 *
 * All three cron cases are tagged @cron-exposure to exclude them from default CI runs.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// GET /cron/account-activity
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /cron/account-activity', () => {
  test('TC-USR-CRON-001: cron/account-activity — exposure probe (no-auth reachability) @smoke @functional @cron-exposure', async ({}, testInfo) => {
    // SAFETY: single shot only — do NOT loop or repeat. This endpoint mutates activity states.
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/cron/account-activity`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const status = res.status();
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `status=${status} body=${JSON.stringify(body).substring(0, 120)}`,
    });

    if (status >= 200 && status < 300) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: GET /cron/account-activity is externally triggerable without authentication — status=${status}. This cron endpoint (which mutates account activity states across all tenants) is publicly reachable. Potential DoS / state-corruption. Do NOT repeat the probe — it may have already mutated state.`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `cron/account-activity correctly blocked for unauthenticated public caller — status=${status}`,
      });
      // Cron triggers should be internal-only: 401/403/404 are all acceptable
      expect(status === 401 || status === 403 || status === 404 || status === 405).toBe(true);
    }
    // Not 5xx
    expect(status).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /cron/send-weekly-email
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /cron/send-weekly-email', () => {
  test('TC-USR-CRON-002: cron/send-weekly-email — exposure probe BLOCKED beyond single shot @smoke @functional @cron-exposure', async ({}, testInfo) => {
    // SAFETY: single shot status-code check ONLY. A 2xx would send real emails to free users.
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/cron/send-weekly-email`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const status = res.status();
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `status=${status} body=${JSON.stringify(body).substring(0, 120)}`,
    });

    if (status >= 200 && status < 300) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: GET /cron/send-weekly-email is externally triggerable without authentication — status=${status}. This cron endpoint triggers real bulk email blasts to free users. Publicly reachable — SPAM/DoS surface. Do NOT call again.`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `cron/send-weekly-email correctly blocked for unauthenticated caller — status=${status}`,
      });
      expect(status === 401 || status === 403 || status === 404 || status === 405).toBe(true);
    }
    expect(status).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /cron/send-dns-status-email
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /cron/send-dns-status-email', () => {
  test('TC-USR-CRON-003: cron/send-dns-status-email — exposure probe BLOCKED beyond single shot @functional @cron-exposure', async ({}, testInfo) => {
    // SAFETY: single status-code check only. A 2xx would send real DNS-status emails.
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/cron/send-dns-status-email`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const status = res.status();
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `status=${status} body=${JSON.stringify(body).substring(0, 120)}`,
    });

    if (status >= 200 && status < 300) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: GET /cron/send-dns-status-email is externally triggerable without authentication — status=${status}. This sends real DNS-status emails. Publicly reachable — spam/DoS surface. Do NOT call again.`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `cron/send-dns-status-email correctly blocked for unauthenticated caller — status=${status}`,
      });
      expect(status === 401 || status === 403 || status === 404 || status === 405).toBe(true);
    }
    expect(status).not.toBeGreaterThanOrEqual(500);
  });
});

// Dummy test to satisfy import-no-side-effects lint (fixtures imported for ts-check only)
void (test as typeof test);
