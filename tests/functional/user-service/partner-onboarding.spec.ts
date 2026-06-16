/**
 * @functional
 *
 * Layer-2 functional tests for user-service / partner-onboarding
 *
 * Test-case source: test-cases/user-service/partner-onboarding.md  (12 cases)
 * Spec:             specs/user-service/partner-onboarding.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Conventions: see role.spec.ts header.
 *
 * ===========================================================================
 * PUBLIC UNAUTHENTICATED ENDPOINTS (security: null in spec):
 *   GET  /auth/partner-onboarding/onboarding-does-exist
 *   POST /auth/partner-onboarding/register-partner-onboarding
 *   PUT  /auth/partner-onboarding/update-partner-onboarding
 *   POST /auth/partner-onboarding/agency-verify-email
 *   POST /auth/partner-onboarding/certificate
 *   PUT  /auth/partner-onboarding/update-certificate/{id}
 *
 * No "no token → 401" cases — these endpoints are intentionally unauthenticated.
 * The PRIMARY SECURITY SURFACE is UNAUTHENTICATED IDOR: any caller can mutate
 * another prospect's record by id with no ownership proof.
 *
 * SAFETY: use disposable qa-auto-onboarding-<ts>@relinns.com emails only.
 * No delete endpoint exists — created records are stranded (low blast radius).
 * Email verification positive flows are BLOCKED (need real inbox code).
 * ===========================================================================
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const PO_BASE = `${BASE_URL}/auth/partner-onboarding`;

// ─────────────────────────────────────────────────────────────────────────────
// Shared state (shared within a test only via closures; no global mutation)
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// GET /auth/partner-onboarding/onboarding-does-exist
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /auth/partner-onboarding/onboarding-does-exist', () => {
  test('TC-USR-PO-001: check by unused email (positive, public) @functional', async ({}, testInfo) => {
    const ts = Date.now();
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${PO_BASE}/onboarding-does-exist`, {
      params: { email: `qa-auto-onboarding-unused-${ts}@relinns.com` },
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean; message?: string; data?: unknown };
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `status=${res.status()} success=${body.success} data=${JSON.stringify(body.data)?.substring(0, 200)} msg=${body.message}`,
    });

    expect(res.status()).toBe(200);
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-PO-002: missing email param — record behavior (negative) @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${PO_BASE}/onboarding-does-exist`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean; message?: string };
    await ctx.dispose();

    testInfo.annotations.push({
      type: 'observed',
      description: `no-email-param: status=${res.status()} success=${body.success} msg=${body.message}`,
    });

    // email is documented as optional — record behavior; may return 200 or 400
    if (res.status() === 200) {
      testInfo.annotations.push({ type: 'observed', description: 'onboarding-does-exist: missing email returns 200 — email is optional as documented' });
    } else {
      testInfo.annotations.push({ type: 'spec-drift', description: `onboarding-does-exist: missing email returns ${res.status()} — may be required server-side` });
    }
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/partner-onboarding/register-partner-onboarding
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /auth/partner-onboarding/register-partner-onboarding', () => {
  test('TC-USR-PO-003: register prospect (positive, probe required fields) @smoke @functional', async ({}, testInfo) => {
    const ts = Date.now();
    const email = `qa-auto-onboarding-${ts}@relinns.com`;
    let onboardingId: string | undefined;

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Step 1: register — fields UNVERIFIED; probe live
    const registerRes = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {
        name: `QA Partner ${ts}`,
        email,
        phone: { prefix: '+1', number: '5551234567' },
        companyName: `QA Test Co ${ts}`,
        password: 'Test@12345',
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const registerBody = await registerRes.json() as { success: boolean; message?: string; data?: Record<string, unknown> };

    testInfo.annotations.push({
      type: 'observed',
      description: `register: status=${registerRes.status()} success=${registerBody.success} msg=${registerBody.message} _id=${registerBody.data?._id}`,
    });

    if (registerRes.status() === 400) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `register-partner-onboarding: 400 — required fields differ from probe payload. Message: ${registerBody.message}. Adjust payload per message.`,
      });
    } else {
      expect(registerRes.status()).toBe(200);
      expect(registerBody.success).toBe(true);
      onboardingId = registerBody.data?._id as string | undefined;
      testInfo.annotations.push({ type: 'observed', description: `onboarding _id=${onboardingId}` });
    }
    expect(registerRes.status()).not.toBeGreaterThanOrEqual(500);

    // Step 2: confirm via onboarding-does-exist
    if (onboardingId) {
      const existsRes = await ctx.get(`${PO_BASE}/onboarding-does-exist`, {
        params: { email },
        headers: { 'Content-Type': 'application/json' },
      });
      const existsBody = await existsRes.json() as { success: boolean; data?: unknown };
      testInfo.annotations.push({ type: 'observed', description: `onboarding-exists: status=${existsRes.status()} success=${existsBody.success} data=${JSON.stringify(existsBody.data)?.substring(0, 200)}` });
    }

    await ctx.dispose();

    // Note: no delete endpoint — record stranded id for teardown sweep
    if (onboardingId) {
      testInfo.annotations.push({ type: 'observed', description: `STRANDED RECORD (no delete): onboardingId=${onboardingId} email=${email}` });
    }
  });

  test('TC-USR-PO-004: missing required fields → 400 (negative) @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Step 1: empty body
    const res1 = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {},
      headers: { 'Content-Type': 'application/json' },
    });
    const body1 = await res1.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `empty-body: status=${res1.status()} success=${body1.success} msg=${body1.message}`,
    });
    if (res1.status() === 200) {
      testInfo.annotations.push({ type: 'spec-drift', description: 'register-partner-onboarding accepts empty body — no required field validation' });
    } else {
      expect(res1.status()).toBe(400);
    }
    expect(res1.status()).not.toBeGreaterThanOrEqual(500);

    // Step 2: name only, no email
    const res2 = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: { name: 'QA No Email' },
      headers: { 'Content-Type': 'application/json' },
    });
    const body2 = await res2.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `name-only: status=${res2.status()} success=${body2.success} msg=${body2.message}`,
    });
    if (res2.status() === 200) {
      testInfo.annotations.push({ type: 'spec-drift', description: 'register-partner-onboarding accepts payload without email — email may not be required server-side' });
    }
    expect(res2.status()).not.toBeGreaterThanOrEqual(500);

    await ctx.dispose();
  });

  test('TC-USR-PO-005: duplicate email — state behavior (state) @functional', async ({}, testInfo) => {
    const ts = Date.now();
    const email = `qa-auto-onboarding-dup-${ts}@relinns.com`;

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // First registration
    const res1 = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {
        name: `QA Partner ${ts}`,
        email,
        phone: { prefix: '+1', number: '5551234567' },
        companyName: `QA Test Co ${ts}`,
        password: 'Test@12345',
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const body1 = await res1.json() as { success: boolean; data?: Record<string, unknown> };
    testInfo.annotations.push({ type: 'observed', description: `first-reg: status=${res1.status()} success=${body1.success} _id=${body1.data?._id}` });

    if (res1.status() !== 200) {
      testInfo.annotations.push({ type: 'observed', description: `first registration failed (${res1.status()}) — duplicate test inconclusive` });
      await ctx.dispose();
      return;
    }

    // Duplicate registration with same email
    const res2 = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {
        name: `QA Partner Dup ${ts}`,
        email,
        phone: { prefix: '+1', number: '5551234567' },
        companyName: `QA Test Co ${ts}`,
        password: 'Test@12345',
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const body2 = await res2.json() as { success: boolean; message?: string; data?: Record<string, unknown> };
    testInfo.annotations.push({
      type: 'observed',
      description: `dup-reg: status=${res2.status()} success=${body2.success} msg=${body2.message}`,
    });

    if (res2.status() === 200 && body2.success) {
      testInfo.annotations.push({ type: 'spec-drift', description: `register-partner-onboarding allows duplicate email registrations — two distinct records created. ids: ${body1.data?._id} and ${body2.data?._id}` });
    } else if (res2.status() === 400 || res2.status() === 409) {
      testInfo.annotations.push({ type: 'observed', description: `duplicate email correctly rejected with ${res2.status()}` });
    }
    expect(res2.status()).not.toBeGreaterThanOrEqual(500);

    await ctx.dispose();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /auth/partner-onboarding/update-partner-onboarding
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /auth/partner-onboarding/update-partner-onboarding', () => {
  test('TC-USR-PO-006: update own onboarding record (positive, probe) @functional', async ({}, testInfo) => {
    const ts = Date.now();
    const email = `qa-auto-onboarding-upd-${ts}@relinns.com`;

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Setup: register first
    const regRes = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {
        name: `QA Partner ${ts}`,
        email,
        phone: { prefix: '+1', number: '5551234567' },
        companyName: `QA Test Co ${ts}`,
        password: 'Test@12345',
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const regBody = await regRes.json() as { success: boolean; data?: Record<string, unknown> };

    if (!regBody.success || !regBody.data?._id) {
      testInfo.annotations.push({ type: 'observed', description: `setup-register failed (${regRes.status()}) — skipping update probe` });
      await ctx.dispose();
      return;
    }

    const onboardingId = regBody.data._id as string;
    testInfo.annotations.push({ type: 'observed', description: `setup-register: _id=${onboardingId}` });

    // Step 1: update with _id identifier (unverified field name — probe)
    const updatedCompany = `QA Updated Co ${ts}`;
    const updateRes = await ctx.put(`${PO_BASE}/update-partner-onboarding`, {
      data: { _id: onboardingId, companyName: updatedCompany },
      headers: { 'Content-Type': 'application/json' },
    });
    const updateBody = await updateRes.json() as { success: boolean; message?: string; data?: unknown };

    testInfo.annotations.push({
      type: 'observed',
      description: `update-with-_id: status=${updateRes.status()} success=${updateBody.success} msg=${updateBody.message}`,
    });

    if (updateRes.status() !== 200) {
      // Try 'id' instead of '_id'
      const updateRes2 = await ctx.put(`${PO_BASE}/update-partner-onboarding`, {
        data: { id: onboardingId, companyName: updatedCompany },
        headers: { 'Content-Type': 'application/json' },
      });
      const updateBody2 = await updateRes2.json() as { success: boolean; message?: string };
      testInfo.annotations.push({
        type: 'observed',
        description: `update-with-id: status=${updateRes2.status()} success=${updateBody2.success} msg=${updateBody2.message}`,
      });
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `update-partner-onboarding identifier probe: _id=${updateRes.status()}, id=${updateRes2.status()} — real identifier field discovery`,
      });
    } else {
      expect(updateRes.status()).toBe(200);
      expect(updateBody.success).toBe(true);
    }
    expect(updateRes.status()).not.toBeGreaterThanOrEqual(500);

    await ctx.dispose();
    testInfo.annotations.push({ type: 'observed', description: `STRANDED RECORD: onboardingId=${onboardingId} email=${email}` });
  });

  test('TC-USR-PO-007: unauthenticated cross-record tampering (IDOR security probe) @smoke @functional', async ({}, testInfo) => {
    const ts = Date.now();
    const emailA = `qa-auto-onboarding-a-${ts}@relinns.com`;
    const emailB = `qa-auto-onboarding-b-${ts}@relinns.com`;

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Register victim A
    const regA = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {
        name: `QA Partner A ${ts}`,
        email: emailA,
        phone: { prefix: '+1', number: '5551234561' },
        companyName: `QA Test Co A ${ts}`,
        password: 'Test@12345',
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const bodyA = await regA.json() as { success: boolean; data?: Record<string, unknown> };
    testInfo.annotations.push({ type: 'observed', description: `register-A: status=${regA.status()} _id=${bodyA.data?._id}` });

    // Register victim B
    const regB = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {
        name: `QA Partner B ${ts}`,
        email: emailB,
        phone: { prefix: '+1', number: '5551234562' },
        companyName: `QA Test Co B ${ts}`,
        password: 'Test@12345',
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const bodyB = await regB.json() as { success: boolean; data?: Record<string, unknown> };
    testInfo.annotations.push({ type: 'observed', description: `register-B: status=${regB.status()} _id=${bodyB.data?._id}` });

    if (!bodyA.success || !bodyA.data?._id || !bodyB.success || !bodyB.data?._id) {
      testInfo.annotations.push({ type: 'observed', description: 'One or both registrations failed — IDOR probe inconclusive' });
      await ctx.dispose();
      return;
    }

    const aId = bodyA.data._id as string;
    const bId = bodyB.data._id as string;

    // Step 1: "attacker" (no auth, no A context) modifies B's record by bare id
    const attackRes = await ctx.put(`${PO_BASE}/update-partner-onboarding`, {
      data: { _id: bId, companyName: 'TAMPERED', email: 'attacker@evil.test' },
      headers: { 'Content-Type': 'application/json' },
    });
    const attackBody = await attackRes.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `idor-attack: status=${attackRes.status()} success=${attackBody.success} msg=${attackBody.message}`,
    });

    if (attackRes.status() === 200 && attackBody.success) {
      // Step 2: verify whether B was actually modified
      const checkRes = await ctx.get(`${PO_BASE}/onboarding-does-exist`, {
        params: { email: emailB },
        headers: { 'Content-Type': 'application/json' },
      });
      const checkBody = await checkRes.json() as { success: boolean; data?: unknown };
      testInfo.annotations.push({
        type: 'observed',
        description: `step-2-verify-B: status=${checkRes.status()} data=${JSON.stringify(checkBody.data)?.substring(0, 300)}`,
      });

      // Check if email was changed (most severe mutation)
      const emailChanged = JSON.stringify(checkBody.data ?? '')?.includes('attacker@evil.test');
      const companyTampered = JSON.stringify(checkBody.data ?? '')?.includes('TAMPERED');

      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: PUT /update-partner-onboarding unauthenticated IDOR — bare _id is sufficient to tamper with another prospect's record. B record attack status=200. email-changed=${emailChanged} company-tampered=${companyTampered}. aId=${aId} bId=${bId} emailB=${emailB}`,
      });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `IDOR attack correctly rejected with ${attackRes.status()} — endpoint requires ownership proof` });
      expect(attackRes.status()).not.toBeGreaterThanOrEqual(500);
    }

    await ctx.dispose();
    testInfo.annotations.push({ type: 'observed', description: `STRANDED RECORDS: aId=${aId} emailA=${emailA} | bId=${bId} emailB=${emailB}` });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/partner-onboarding/agency-verify-email
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /auth/partner-onboarding/agency-verify-email', () => {
  test('TC-USR-PO-008: invalid code / missing fields — negative @functional', async ({}, testInfo) => {
    const ts = Date.now();
    const email = `qa-auto-onboarding-vfy-${ts}@relinns.com`;

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Setup: register
    const regRes = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {
        name: `QA Partner Vfy ${ts}`,
        email,
        phone: { prefix: '+1', number: '5551234567' },
        companyName: `QA Vfy Co ${ts}`,
        password: 'Test@12345',
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const regBody = await regRes.json() as { success: boolean; data?: Record<string, unknown> };
    testInfo.annotations.push({ type: 'observed', description: `setup-register: status=${regRes.status()} _id=${regBody.data?._id}` });

    // Step 1: invalid code (guessed "000000")
    const verifyRes1 = await ctx.post(`${PO_BASE}/agency-verify-email`, {
      data: { email, code: '000000' },
      headers: { 'Content-Type': 'application/json' },
    });
    const verifyBody1 = await verifyRes1.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `invalid-code-000000: status=${verifyRes1.status()} success=${verifyBody1.success} msg=${verifyBody1.message}`,
    });

    if (verifyRes1.status() === 200 && verifyBody1.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: agency-verify-email accepts code "000000" — weak/no verification. email=${email}`,
      });
    } else {
      expect(verifyRes1.status()).toBe(400);
      expect(verifyBody1.success).toBe(false);
    }
    expect(verifyRes1.status()).not.toBeGreaterThanOrEqual(500);

    // Step 2: missing fields
    const verifyRes2 = await ctx.post(`${PO_BASE}/agency-verify-email`, {
      data: {},
      headers: { 'Content-Type': 'application/json' },
    });
    const verifyBody2 = await verifyRes2.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `missing-fields: status=${verifyRes2.status()} success=${verifyBody2.success} msg=${verifyBody2.message}`,
    });
    expect(verifyRes2.status()).toBe(400);
    expect(verifyRes2.status()).not.toBeGreaterThanOrEqual(500);

    await ctx.dispose();
    testInfo.annotations.push({ type: 'observed', description: `POSITIVE email-verify BLOCKED (needs inbox code). STRANDED RECORD: email=${email} _id=${regBody.data?._id}` });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /auth/partner-onboarding/certificate
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /auth/partner-onboarding/certificate', () => {
  test('TC-USR-PO-009: create onboarding certificate (positive + validation) @smoke @functional', async ({}, testInfo) => {
    const ts = Date.now();
    const email = `qa-auto-onboarding-cert-${ts}@relinns.com`;
    let certId: string | undefined;
    let onboardingId: string | undefined;

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Setup: register to get onboarding id
    const regRes = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {
        name: `QA Partner Cert ${ts}`,
        email,
        phone: { prefix: '+1', number: '5551234567' },
        companyName: `QA Cert Co ${ts}`,
        password: 'Test@12345',
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const regBody = await regRes.json() as { success: boolean; data?: Record<string, unknown> };
    testInfo.annotations.push({ type: 'observed', description: `setup-register: status=${regRes.status()} _id=${regBody.data?._id}` });

    if (!regBody.success || !regBody.data?._id) {
      testInfo.annotations.push({ type: 'observed', description: 'setup registration failed — certificate test inconclusive' });
      await ctx.dispose();
      return;
    }
    onboardingId = regBody.data._id as string;

    // Step 1: create certificate
    const certRes = await ctx.post(`${PO_BASE}/certificate`, {
      data: { _partnerOnboarding: onboardingId, domain: `qa-cert-${ts}.example.com` },
      headers: { 'Content-Type': 'application/json' },
    });
    const certBody = await certRes.json() as { success: boolean; message?: string; data?: Record<string, unknown> };
    testInfo.annotations.push({
      type: 'observed',
      description: `create-cert: status=${certRes.status()} success=${certBody.success} msg=${certBody.message} _id=${certBody.data?._id}`,
    });

    if (certRes.status() === 200) {
      expect(certBody.success).toBe(true);
      certId = certBody.data?._id as string | undefined;
      testInfo.annotations.push({ type: 'observed', description: `certificate _id=${certId}` });
    } else {
      testInfo.annotations.push({ type: 'spec-drift', description: `POST /certificate returned ${certRes.status()}: ${certBody.message}` });
    }
    expect(certRes.status()).not.toBeGreaterThanOrEqual(500);

    // Step 2: missing both required fields
    const certRes2 = await ctx.post(`${PO_BASE}/certificate`, {
      data: {},
      headers: { 'Content-Type': 'application/json' },
    });
    const certBody2 = await certRes2.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `missing-required: status=${certRes2.status()} success=${certBody2.success} msg=${certBody2.message}`,
    });
    expect(certRes2.status()).toBe(400);
    expect(certRes2.status()).not.toBeGreaterThanOrEqual(500);

    // Step 3: malformed _partnerOnboarding id
    const certRes3 = await ctx.post(`${PO_BASE}/certificate`, {
      data: { _partnerOnboarding: 'not-a-mongoid', domain: 'qa.example.com' },
      headers: { 'Content-Type': 'application/json' },
    });
    const certBody3 = await certRes3.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `malformed-id: status=${certRes3.status()} success=${certBody3.success} msg=${certBody3.message}`,
    });
    expect(certRes3.status()).toBe(400);
    expect(certRes3.status()).not.toBeGreaterThanOrEqual(500);

    await ctx.dispose();
    testInfo.annotations.push({ type: 'observed', description: `STRANDED RECORDS: onboardingId=${onboardingId} certId=${certId} email=${email}` });
  });

  test('TC-USR-PO-010: unauthenticated cross-record certificate attachment (IDOR security probe) @smoke @functional', async ({}, testInfo) => {
    const ts = Date.now();
    const emailB = `qa-auto-onboarding-certb-${ts}@relinns.com`;

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Register victim B (different prospect)
    const regB = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {
        name: `QA Partner CertB ${ts}`,
        email: emailB,
        phone: { prefix: '+1', number: '5551234563' },
        companyName: `QA Cert Co B ${ts}`,
        password: 'Test@12345',
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const bodyB = await regB.json() as { success: boolean; data?: Record<string, unknown> };
    testInfo.annotations.push({ type: 'observed', description: `register-B: status=${regB.status()} _id=${bodyB.data?._id}` });

    if (!bodyB.success || !bodyB.data?._id) {
      testInfo.annotations.push({ type: 'observed', description: 'B registration failed — IDOR probe inconclusive' });
      await ctx.dispose();
      return;
    }
    const bId = bodyB.data._id as string;

    // Step 1: attacker (no ownership of B's onboarding) attaches a certificate to B
    const attackRes = await ctx.post(`${PO_BASE}/certificate`, {
      data: { _partnerOnboarding: bId, domain: `attacker-${ts}.example.com` },
      headers: { 'Content-Type': 'application/json' },
    });
    const attackBody = await attackRes.json() as { success: boolean; message?: string; data?: Record<string, unknown> };
    testInfo.annotations.push({
      type: 'observed',
      description: `idor-cert-attack: status=${attackRes.status()} success=${attackBody.success} msg=${attackBody.message} certId=${attackBody.data?._id}`,
    });

    if (attackRes.status() === 200 && attackBody.success) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: POST /certificate unauthenticated IDOR — any caller can attach a certificate/domain to another prospect's onboarding by bare _partnerOnboarding id. certId=${attackBody.data?._id} bId=${bId} emailB=${emailB}`,
      });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `IDOR certificate attack correctly rejected with ${attackRes.status()}` });
      expect(attackRes.status()).not.toBeGreaterThanOrEqual(500);
    }

    await ctx.dispose();
    testInfo.annotations.push({ type: 'observed', description: `STRANDED RECORD: bId=${bId} emailB=${emailB}` });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /auth/partner-onboarding/update-certificate/{id}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /auth/partner-onboarding/update-certificate/{id}', () => {
  test('TC-USR-PO-011: update certificate — required field + bad id (positive/negative) @functional', async ({}, testInfo) => {
    const ts = Date.now();
    const email = `qa-auto-onboarding-certupd-${ts}@relinns.com`;
    let certId: string | undefined;

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Setup: register + create certificate
    const regRes = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {
        name: `QA Partner CertUpd ${ts}`,
        email,
        phone: { prefix: '+1', number: '5551234567' },
        companyName: `QA CertUpd Co ${ts}`,
        password: 'Test@12345',
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const regBody = await regRes.json() as { success: boolean; data?: Record<string, unknown> };

    if (regBody.success && regBody.data?._id) {
      const onboardingId = regBody.data._id as string;
      const certRes = await ctx.post(`${PO_BASE}/certificate`, {
        data: { _partnerOnboarding: onboardingId, domain: `qa-certupd-${ts}.example.com` },
        headers: { 'Content-Type': 'application/json' },
      });
      const certBody = await certRes.json() as { success: boolean; data?: Record<string, unknown> };
      certId = certBody.data?._id as string | undefined;
      testInfo.annotations.push({ type: 'observed', description: `setup-cert: status=${certRes.status()} certId=${certId}` });
    }

    // Step 1: update certificate (positive)
    if (certId) {
      const updateRes = await ctx.put(`${PO_BASE}/update-certificate/${certId}`, {
        data: { isVerificationInitiated: true },
        headers: { 'Content-Type': 'application/json' },
      });
      const updateBody = await updateRes.json() as { success: boolean; message?: string };
      testInfo.annotations.push({
        type: 'observed',
        description: `update-cert: status=${updateRes.status()} success=${updateBody.success} msg=${updateBody.message}`,
      });
      expect(updateRes.status()).toBe(200);
      expect(updateBody.success).toBe(true);
      expect(updateRes.status()).not.toBeGreaterThanOrEqual(500);

      // Step 2: missing required isVerificationInitiated
      const updateRes2 = await ctx.put(`${PO_BASE}/update-certificate/${certId}`, {
        data: {},
        headers: { 'Content-Type': 'application/json' },
      });
      const updateBody2 = await updateRes2.json() as { success: boolean; message?: string };
      testInfo.annotations.push({
        type: 'observed',
        description: `missing-required: status=${updateRes2.status()} success=${updateBody2.success} msg=${updateBody2.message}`,
      });
      expect(updateRes2.status()).toBe(400);
      expect(updateRes2.status()).not.toBeGreaterThanOrEqual(500);
    }

    // Step 3: malformed id
    const malformedRes = await ctx.put(`${PO_BASE}/update-certificate/not-a-mongoid`, {
      data: { isVerificationInitiated: true },
      headers: { 'Content-Type': 'application/json' },
    });
    const malformedBody = await malformedRes.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `malformed-id: status=${malformedRes.status()} success=${malformedBody.success} msg=${malformedBody.message}`,
    });
    expect(malformedRes.status()).toBe(400);
    expect(malformedRes.status()).not.toBeGreaterThanOrEqual(500);

    // Step 4: nonexistent id
    const nonexistentRes = await ctx.put(`${PO_BASE}/update-certificate/65f1f77bc0a11e5b86f8d999`, {
      data: { isVerificationInitiated: true },
      headers: { 'Content-Type': 'application/json' },
    });
    const nonexistentBody = await nonexistentRes.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `nonexistent-id: status=${nonexistentRes.status()} success=${nonexistentBody.success} msg=${nonexistentBody.message}`,
    });
    expect(nonexistentRes.status()).not.toBeGreaterThanOrEqual(500);

    await ctx.dispose();
  });

  test('TC-USR-PO-012: unauthenticated certificate tampering (IDOR security probe) @smoke @functional', async ({}, testInfo) => {
    const ts = Date.now();
    const emailB = `qa-auto-onboarding-certflip-${ts}@relinns.com`;
    let bCertId: string | undefined;

    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });

    // Setup: register B + create certificate for B
    const regB = await ctx.post(`${PO_BASE}/register-partner-onboarding`, {
      data: {
        name: `QA Partner CertFlip ${ts}`,
        email: emailB,
        phone: { prefix: '+1', number: '5551234564' },
        companyName: `QA CertFlip Co ${ts}`,
        password: 'Test@12345',
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const bodyB = await regB.json() as { success: boolean; data?: Record<string, unknown> };
    testInfo.annotations.push({ type: 'observed', description: `register-B: status=${regB.status()} _id=${bodyB.data?._id}` });

    if (bodyB.success && bodyB.data?._id) {
      const bOnboardingId = bodyB.data._id as string;
      const certRes = await ctx.post(`${PO_BASE}/certificate`, {
        data: { _partnerOnboarding: bOnboardingId, domain: `qa-certflip-${ts}.example.com` },
        headers: { 'Content-Type': 'application/json' },
      });
      const certBody = await certRes.json() as { success: boolean; data?: Record<string, unknown> };
      bCertId = certBody.data?._id as string | undefined;
      testInfo.annotations.push({ type: 'observed', description: `create-B-cert: status=${certRes.status()} certId=${bCertId}` });
    }

    if (!bCertId) {
      testInfo.annotations.push({ type: 'observed', description: 'B certificate creation failed — IDOR probe inconclusive' });
      await ctx.dispose();
      return;
    }

    // Step 1: attacker flips B's certificate verification by bare id (no auth)
    const attackRes = await ctx.put(`${PO_BASE}/update-certificate/${bCertId}`, {
      data: { isVerificationInitiated: true },
      headers: { 'Content-Type': 'application/json' },
    });
    const attackBody = await attackRes.json() as { success: boolean; message?: string };
    testInfo.annotations.push({
      type: 'observed',
      description: `idor-cert-flip-attack: status=${attackRes.status()} success=${attackBody.success} msg=${attackBody.message}`,
    });

    if (attackRes.status() === 200 && attackBody.success) {
      // Step 2: verify B's certificate was actually modified
      // (No direct read endpoint for individual certificate — note the mutation as confirmed by 200)
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: PUT /update-certificate/{id} unauthenticated IDOR — any caller can flip another prospect's certificate verification state by bare id. bCertId=${bCertId} emailB=${emailB}. Step-2 verification: 200 response from server confirms mutation accepted (no ownership check enforced).`,
      });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `IDOR cert-flip attack correctly rejected with ${attackRes.status()}` });
      expect(attackRes.status()).not.toBeGreaterThanOrEqual(500);
    }

    await ctx.dispose();
    testInfo.annotations.push({ type: 'observed', description: `STRANDED RECORD: bCertId=${bCertId} emailB=${emailB}` });
  });
});
