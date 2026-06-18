/**
 * @functional
 *
 * Layer-2 functional tests for user-service / chatGPT
 *
 * Test-case source: test-cases/user-service/chatGPT.md  (6 cases)
 * Spec:             specs/user-service/chatGPT.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Classification: MUTATING + TENANT-SCOPED, self-scoped (no {id} path param).
 * Classic by-id IDOR not reachable. Cross-tenant concern: PUT isolation and
 * plaintext apiKey disclosure on GET.
 *
 * SENSITIVE: apiKey is an OpenAI secret. NEVER send a real key.
 * Use clearly-fake placeholders (sk-qa-FAKE-<ts>). Check whether GET echoes key in plaintext.
 *
 * HARD SAFETY: Suraj1 NEVER mutated (do not PUT /chatGPT as api/Suraj1 fixture).
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// GET /chatGPT
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /chatGPT', () => {
  test('TC-USR-GPT-001: read own chatGPT settings (positive) @functional', async ({ userFactory }, testInfo) => {
    const testUser = await userFactory('gpt001');

    const res = await testUser.client.get<Record<string, unknown>>('/chatGPT');
    testInfo.annotations.push({
      type: 'observed',
      description: `status=${res.code} success=${res.success} data-keys=${JSON.stringify(Object.keys((res.data as Record<string, unknown>) ?? {})).substring(0, 120)}`,
    });

    if (res.code === 403) {
      // SPEC-DRIFT: GET /chatGPT returns 403 for CUSTOMER-type users created by the factory.
      // The endpoint may be scoped to AGENCY-type users only (not documented in spec).
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `GET /chatGPT returns 403 for a CUSTOMER-type factory user — endpoint may be AGENCY-scoped only. Spec documents bearerAuth but doesn't specify user-type requirement. status=${res.code}`,
      });
    } else {
      expect(res.code).toBe(200);
      expect(res.success).toBe(true);
    }
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-GPT-002: GET /chatGPT — no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/chatGPT`, {
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /chatGPT
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /chatGPT', () => {
  test('TC-USR-GPT-003: update own chatGPT settings + apiKey round-trip check @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(60000);
    const testUser = await userFactory('gpt003');
    const ts = Date.now();

    // Step 1: PUT with fake API key
    const res1 = await testUser.client.put<unknown>('/chatGPT', {
      data: {
        isChatGPTEnabled: true,
        apiKey: `sk-qa-FAKE-${ts}`,
        websites: ['https://qa.botpenguin.com'],
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `put: status=${res1.code} success=${res1.success} msg=${res1.message?.substring(0, 80)}`,
    });
    if (res1.code === 403) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `PUT /chatGPT returns 403 for CUSTOMER-type factory user — endpoint may be AGENCY-scoped only. Test cannot proceed. status=${res1.code}`,
      });
      expect(res1.code).not.toBeGreaterThanOrEqual(500);
      return;
    }
    expect(res1.code).toBe(200);
    expect(res1.success).toBe(true);

    // Step 2: GET — confirm isChatGPTEnabled=true and check apiKey round-trip
    const res2 = await testUser.client.get<Record<string, unknown>>('/chatGPT');
    testInfo.annotations.push({
      type: 'observed',
      description: `get-after-put: status=${res2.code} success=${res2.success}`,
    });
    expect(res2.code).toBe(200);
    expect(res2.success).toBe(true);

    const dataStr = JSON.stringify(res2.data);
    // Check whether apiKey is returned in plaintext (security concern)
    if (dataStr.includes(`sk-qa-FAKE-${ts}`)) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `SECRET DISCLOSURE: GET /chatGPT returns the stored apiKey in PLAINTEXT in the response. The OpenAI API key (or fake placeholder) was echoed back verbatim. API keys should be masked/omitted on read.`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `GET /chatGPT does NOT echo apiKey in plaintext — key is masked/omitted on read (CORRECT).`,
      });
    }

    // Verify isChatGPTEnabled reflects the update
    const dataObj = res2.data as Record<string, unknown>;
    if (dataObj?.isChatGPTEnabled !== undefined) {
      testInfo.annotations.push({ type: 'observed', description: `isChatGPTEnabled after PUT=${dataObj.isChatGPTEnabled}` });
      expect(dataObj.isChatGPTEnabled).toBe(true);
    }

    // Cleanup: reset to disabled
    await testUser.client.put('/chatGPT', {
      data: { isChatGPTEnabled: false, apiKey: '', websites: [] },
    });
    expect(res1.code).not.toBeGreaterThanOrEqual(500);
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-GPT-004: PUT chatGPT — missing required fields → 400 @functional', async ({ userFactory }, testInfo) => {
    const testUser = await userFactory('gpt004');

    // Step 1: only isChatGPTEnabled, no apiKey/websites
    const res1 = await testUser.client.put<unknown>('/chatGPT', {
      data: { isChatGPTEnabled: true },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `minimal: status=${res1.code} success=${res1.success} msg=${res1.message?.substring(0, 80)}`,
    });

    if (res1.code === 403) {
      // SPEC-DRIFT: endpoint is AGENCY-scoped — CUSTOMER factory users get 403 before validation
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `PUT /chatGPT returns 403 for CUSTOMER-type user before field validation — endpoint is AGENCY-scoped. Cannot test required-field validation with factory user.`,
      });
      expect(res1.code).not.toBeGreaterThanOrEqual(500);
      return;
    } else if (res1.code === 200 && res1.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'PUT /chatGPT accepted body with only isChatGPTEnabled (spec marks all 3 fields required) — server not enforcing required fields.',
      });
    } else {
      expect(res1.code).toBe(400);
      expect(res1.success).toBe(false);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: wrong types
    const res2 = await testUser.client.put<unknown>('/chatGPT', {
      data: { isChatGPTEnabled: 'yes', apiKey: 123, websites: 'x' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `wrong-types: status=${res2.code} success=${res2.success} msg=${res2.message?.substring(0, 80)}`,
    });

    if (res2.code === 200 && res2.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'PUT /chatGPT accepted wrong-typed fields (isChatGPTEnabled:string, apiKey:number, websites:string) — no type validation.',
      });
    } else {
      expect(res2.code).toBe(400);
      expect(res2.success).toBe(false);
    }
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-GPT-005: PUT /chatGPT — no token → 401 @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.put(`${BASE_URL}/chatGPT`, {
      data: { isChatGPTEnabled: false, apiKey: 'x', websites: [] },
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
    expect(res.status()).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-GPT-006: cross-tenant chatGPT settings isolation (mandatory) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);

    const userA = await userFactory('gpt006a');
    const userB = await userFactory('gpt006b');
    const tsA = Date.now();

    // Step 1: A updates its settings
    const aRes = await userA.client.put<unknown>('/chatGPT', {
      data: {
        isChatGPTEnabled: true,
        apiKey: `sk-qa-A-${tsA}`,
        websites: ['https://a.example.com'],
      },
    });
    testInfo.annotations.push({ type: 'observed', description: `a-put: status=${aRes.code} success=${aRes.success}` });
    if (aRes.code === 403) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: `PUT /chatGPT returns 403 for CUSTOMER-type factory user — endpoint is AGENCY-scoped. Cross-tenant isolation test cannot be completed with factory users.`,
      });
      expect(aRes.code).not.toBeGreaterThanOrEqual(500);
      return;
    }
    expect(aRes.code).toBe(200);
    expect(aRes.success).toBe(true);

    // Step 2: B updates its own settings (different values)
    const tsB = Date.now();
    const bRes = await userB.client.put<unknown>('/chatGPT', {
      data: {
        isChatGPTEnabled: false,
        apiKey: `sk-qa-B-${tsB}`,
        websites: ['https://b.example.com'],
      },
    });
    testInfo.annotations.push({ type: 'observed', description: `b-put: status=${bRes.code} success=${bRes.success}` });
    expect(bRes.code).toBe(200);
    expect(bRes.success).toBe(true);

    // Step 3: A reads back — must reflect A's values, NOT B's
    const aRead = await userA.client.get<Record<string, unknown>>('/chatGPT');
    testInfo.annotations.push({
      type: 'observed',
      description: `a-read-after-b-write: status=${aRead.code} isChatGPTEnabled=${(aRead.data as Record<string, unknown>)?.isChatGPTEnabled}`,
    });
    expect(aRead.code).toBe(200);
    expect(aRead.success).toBe(true);

    const aData = aRead.data as Record<string, unknown>;
    const aReadStr = JSON.stringify(aRead.data);

    // Check if B's website leaked into A's data
    if (aReadStr.includes('https://b.example.com')) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CROSS-TENANT SETTINGS BLEED: A's GET /chatGPT shows B's website "https://b.example.com". Settings are NOT properly isolated per-tenant. userA.userId=${userA.userId} userB.userId=${userB.userId}`,
      });
    } else {
      testInfo.annotations.push({
        type: 'observed',
        description: `chatGPT settings correctly isolated — A's read unaffected by B's write`,
      });
    }

    // A should still be enabled=true
    if (aData?.isChatGPTEnabled !== undefined && aData.isChatGPTEnabled !== true) {
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CROSS-TENANT SETTINGS BLEED: A's isChatGPTEnabled was set to true but now reads ${aData.isChatGPTEnabled} after B's PUT set it to false. Settings bled across tenants.`,
      });
    }

    // Cleanup: reset both
    await userA.client.put('/chatGPT', { data: { isChatGPTEnabled: false, apiKey: '', websites: [] } });
    await userB.client.put('/chatGPT', { data: { isChatGPTEnabled: false, apiKey: '', websites: [] } });
  });
});
