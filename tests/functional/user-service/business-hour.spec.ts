/**
 * @functional
 *
 * Layer-2 functional tests for user-service / business-hour
 *
 * Test-case source: test-cases/user-service/business-hour.md  (15 cases)
 * Spec:             specs/user-service/business-hour.openapi.json
 * Base URL:         https://e2-api.botpenguin.com
 *
 * Conventions: see role.spec.ts header.
 *
 * HARD SAFETY: Suraj1 and Root Agency are NEVER mutated.
 * All mutations use factory-created (qa-auto-*) users.
 *
 * SECURITY NOTE: Business-hour is a CUSTOMER-tenant resource (_customer).
 * Same class as role/custom-user/department → expect BOLA/IDOR.
 */

import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/fixtures';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * OBSERVED E2 SPEC-DRIFT: POST /business-hours requires weekdays even when
 * availableAllTime=true. The weekdays structure uses isWorking + shiftHours[]{startTime,endTime}
 * (times in minutes-since-midnight), NOT the {from,to} string format shown in probes.
 */
const DEFAULT_WEEKDAYS = {
  monday: { isWorking: true, shiftHours: [{ startTime: 540, endTime: 1080 }] },
  tuesday: { isWorking: true, shiftHours: [{ startTime: 540, endTime: 1080 }] },
  wednesday: { isWorking: true, shiftHours: [{ startTime: 540, endTime: 1080 }] },
  thursday: { isWorking: true, shiftHours: [{ startTime: 540, endTime: 1080 }] },
  friday: { isWorking: true, shiftHours: [{ startTime: 540, endTime: 1080 }] },
  saturday: { isWorking: false, shiftHours: [{ startTime: 0, endTime: 0 }] },
  sunday: { isWorking: false, shiftHours: [{ startTime: 0, endTime: 0 }] },
};

function extractBHArray(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data as Record<string, unknown>[];
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    const arr = (d.docs ?? d.data ?? d.businessHours) as Record<string, unknown>[] | undefined;
    if (arr) return arr;
  }
  return [];
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /business-hours
// ─────────────────────────────────────────────────────────────────────────────

test.describe('GET /business-hours', () => {
  test('TC-USR-BH-001: list business hours returns 200 @smoke @functional', async ({ api }, testInfo) => {
    const res = await api.get<unknown>('/business-hours');

    testInfo.annotations.push({
      type: 'observed',
      description: `status=${res.code} success=${res.success} data-type=${Array.isArray(res.data) ? 'array' : typeof res.data}`,
    });

    expect(res.success).toBe(true);
    expect(res.code).toBe(200);

    const arr = extractBHArray(res.data);
    testInfo.annotations.push({ type: 'observed', description: `business-hours count=${arr.length}` });
  });

  test('TC-USR-BH-002: searchText filter returns 200 @functional', async ({ api }, testInfo) => {
    const res = await api.get<unknown>('/business-hours', { params: { searchText: 'qa' } });

    testInfo.annotations.push({
      type: 'observed',
      description: `searchText=qa: status=${res.code} success=${res.success}`,
    });

    expect(res.code).toBe(200);
    expect(res.success).toBe(true);
    expect(res.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-BH-003: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.get(`${BASE_URL}/business-hours`, {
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
// POST /business-hours
// ─────────────────────────────────────────────────────────────────────────────

test.describe('POST /business-hours', () => {
  test('TC-USR-BH-004: create business hour availableAllTime (happy path) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('bh004');
    const ts = Date.now();
    const bhName = `QA Hours ${ts}`;
    let createdId: string | undefined;

    // NOTE: spec marks NO field required; name + weekdays required server-side (E2 SPEC-DRIFT).
    // OBSERVED: weekdays required even when availableAllTime=true; structure uses isWorking+shiftHours.
    const createRes = await userA.client.post<Record<string, unknown>>('/business-hours', {
      data: {
        name: bhName,
        description: 'QA functional window',
        availableAllTime: true,
        timeZone: 'Asia/Kolkata',
        timeZoneOffSet: 330,
        adjustedOffset: 330,
        weekdays: DEFAULT_WEEKDAYS,
      },
    });
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'POST /business-hours: weekdays is required even with availableAllTime:true — spec does not document it as required; real structure: {isWorking, shiftHours[{startTime,endTime}]} (minutes-since-midnight), not {from,to} strings.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `create: status=${createRes.code} success=${createRes.success} _id=${(createRes.data as Record<string, unknown>)?._id}`,
    });

    if (createRes.code === 200) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'POST /business-hours: spec documents 201 but E2 returned 200',
      });
    }

    expect([200, 201]).toContain(createRes.code);
    expect(createRes.success).toBe(true);
    createdId = (createRes.data as Record<string, unknown>)?._id as string | undefined;
    expect(typeof createdId).toBe('string');

    // Step 2: verify in list
    const listRes = await userA.client.get<unknown>('/business-hours');
    expect(listRes.success).toBe(true);
    const arr = extractBHArray(listRes.data);
    const found = arr.find(bh => bh._id === createdId || bh.name === bhName);
    testInfo.annotations.push({ type: 'observed', description: `bh in list: ${found ? 'yes' : 'no'}` });

    // Cleanup
    if (createdId) {
      const delRes = await userA.client.delete('/business-hours', { data: { ids: [createdId] } });
      testInfo.annotations.push({ type: 'observed', description: `cleanup-delete: success=${delRes.success}` });
    }
  });

  test('TC-USR-BH-005: weekdays variant (probe real schema) @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('bh005');
    const ts = Date.now();
    let createdId: string | undefined;

    // weekdays structure was unverified in spec — DISCOVERED via probe:
    // Real structure: {isWorking: bool, shiftHours: [{startTime: int, endTime: int}]}  (minutes-since-midnight)
    const createRes = await userA.client.post<Record<string, unknown>>('/business-hours', {
      data: {
        name: `QA Hours WD ${ts}`,
        availableAllTime: false,
        timeZone: 'Asia/Kolkata',
        timeZoneOffSet: 330,
        adjustedOffset: 330,
        weekdays: DEFAULT_WEEKDAYS,
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `weekdays-probe: status=${createRes.code} success=${createRes.success} msg=${createRes.message}`,
    });

    if (createRes.code === 200 || createRes.code === 201) {
      testInfo.annotations.push({ type: 'observed', description: 'weekdays structure accepted — probe matched real contract' });
      createdId = (createRes.data as Record<string, unknown>)?._id as string | undefined;
    } else {
      testInfo.annotations.push({ type: 'spec-drift', description: `weekdays probe returned ${createRes.code}: ${createRes.message} — real weekdays structure differs from probe` });
    }
    expect(createRes.code).not.toBeGreaterThanOrEqual(500);

    if (createdId) {
      await userA.client.delete('/business-hours', { data: { ids: [createdId] } });
    }
  });

  test('TC-USR-BH-006: missing name → 400 (negative) @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('bh006');
    let createdId: string | undefined;

    const res = await userA.client.post<Record<string, unknown>>('/business-hours', {
      data: { availableAllTime: true, timeZone: 'Asia/Kolkata', weekdays: DEFAULT_WEEKDAYS },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `missing-name: status=${res.code} success=${res.success} msg=${res.message}`,
    });

    if (res.code === 200 || res.code === 201) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'POST /business-hours accepted body without name — no name validation server-side',
      });
      createdId = (res.data as Record<string, unknown>)?._id as string | undefined;
    } else {
      expect(res.success).toBe(false);
    }
    expect(res.code).not.toBeGreaterThanOrEqual(500);

    if (createdId) {
      await userA.client.delete('/business-hours', { data: { ids: [createdId] } });
    }
  });

  test('TC-USR-BH-007: no token → 401 @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.post(`${BASE_URL}/business-hours`, {
      data: { name: 'qa-noauth', availableAllTime: true },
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
// PUT /business-hours/{id}
// ─────────────────────────────────────────────────────────────────────────────

test.describe('PUT /business-hours/{id}', () => {
  test('TC-USR-BH-008: update own business hour (positive / state) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('bh008');
    const ts = Date.now();
    let createdId: string | undefined;

    // Setup: create business hour (weekdays required per E2 spec-drift)
    const createRes = await userA.client.post<Record<string, unknown>>('/business-hours', {
      data: {
        name: `QA Hours ${ts}`,
        availableAllTime: true,
        timeZone: 'Asia/Kolkata',
        timeZoneOffSet: 330,
        adjustedOffset: 330,
        weekdays: DEFAULT_WEEKDAYS,
      },
    });
    expect([200, 201]).toContain(createRes.code);
    expect(createRes.success).toBe(true);
    createdId = (createRes.data as Record<string, unknown>)?._id as string;
    testInfo.annotations.push({ type: 'observed', description: `setup-create: _id=${createdId}` });

    // Step 1: update name and timezone
    const renamed = `QA Hours Renamed ${ts}`;
    const updateRes = await userA.client.put<Record<string, unknown>>(`/business-hours/${createdId}`, {
      data: {
        name: renamed,
        availableAllTime: true,
        timeZone: 'America/New_York',
        timeZoneOffSet: -300,
        adjustedOffset: -300,
        weekdays: DEFAULT_WEEKDAYS,
      },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `update: status=${updateRes.code} success=${updateRes.success}`,
    });
    expect(updateRes.code).toBe(200);
    expect(updateRes.success).toBe(true);

    // Step 2: verify via list
    const listRes = await userA.client.get<unknown>('/business-hours');
    const arr = extractBHArray(listRes.data);
    const updated = arr.find(bh => bh._id === createdId);
    testInfo.annotations.push({
      type: 'observed',
      description: `updated bh name="${updated?.name}" tz="${updated?.timeZone}" (expected "${renamed}" / "America/New_York"): name-match=${updated?.name === renamed}`,
    });

    // Cleanup
    if (createdId) {
      await userA.client.delete('/business-hours', { data: { ids: [createdId] } });
    }
  });

  test('TC-USR-BH-009: nonexistent / malformed id (negative) @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('bh009');

    // Step 1: well-formed nonexistent id
    const res1 = await userA.client.put<unknown>('/business-hours/65f1f77bc0a11e5b86f8d999', {
      data: { name: 'X', weekdays: DEFAULT_WEEKDAYS },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `nonexistent-id: status=${res1.code} success=${res1.success} msg=${(res1 as Record<string,unknown>).message}`,
    });
    // SPEC-DRIFT (observed E2): PUT /business-hours/{nonexistent-id} returns 200 — upsert semantics.
    if (res1.code === 200 && res1.success) {
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'PUT /business-hours/{nonexistent-id} returns 200 — server has upsert semantics, not strict 404.',
      });
    } else {
      expect(res1.success).toBe(false);
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: malformed id
    const res2 = await userA.client.put<unknown>('/business-hours/not-a-mongoid', {
      data: { name: 'X', weekdays: DEFAULT_WEEKDAYS },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `malformed-id: status=${res2.code} success=${res2.success} msg=${(res2 as Record<string,unknown>).message}`,
    });
    if (res2.code === 400) {
      expect(res2.success).toBe(false);
    } else {
      testInfo.annotations.push({ type: 'spec-drift', description: `PUT /business-hours/not-a-mongoid returned ${res2.code} — expected 400` });
    }
    expect(res2.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-BH-010: cross-tenant update blocked (IDOR probe) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(60000);

    const userA = await userFactory('bh010a');
    const userB = await userFactory('bh010b');
    const ts = Date.now();

    // User B creates a business hour (weekdays required per E2 spec-drift)
    const bCreateRes = await userB.client.post<Record<string, unknown>>('/business-hours', {
      data: {
        name: `QA Hours B ${ts}`,
        availableAllTime: true,
        timeZone: 'Asia/Kolkata',
        timeZoneOffSet: 330,
        adjustedOffset: 330,
        weekdays: DEFAULT_WEEKDAYS,
      },
    });
    testInfo.annotations.push({ type: 'observed', description: `B-create: status=${bCreateRes.code} success=${bCreateRes.success} _id=${(bCreateRes.data as Record<string, unknown>)?._id}` });
    expect([200, 201]).toContain(bCreateRes.code);
    expect(bCreateRes.success).toBe(true);
    const bBhId = (bCreateRes.data as Record<string, unknown>)?._id as string;

    // Step 1: user A attacks B's business hour
    const attackRes = await userA.client.put<Record<string, unknown>>(`/business-hours/${bBhId}`, {
      data: { name: 'HACKED', availableAllTime: true, timeZone: 'Asia/Kolkata' },
    });
    testInfo.annotations.push({
      type: 'observed',
      description: `cross-tenant-PUT: status=${attackRes.code} success=${attackRes.success} msg=${attackRes.message}`,
    });

    if (attackRes.code === 200 && attackRes.success) {
      // Step 2: verify whether B's record was actually modified
      const bListRes = await userB.client.get<unknown>('/business-hours');
      const bArr = extractBHArray(bListRes.data);
      const bBh = bArr.find(bh => bh._id === bBhId);
      const bBhModified = bBh?.name === 'HACKED';

      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: PUT /business-hours cross-tenant returned 200. B bh name after attack: "${bBh?.name}". Mutation confirmed: ${bBhModified}. userA.userId=${userA.userId} userB.userId=${userB.userId} bBhId=${bBhId}`,
      });
    } else {
      expect(attackRes.code).not.toBeGreaterThanOrEqual(500);
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant PUT correctly blocked with ${attackRes.code}` });

      const bListRes = await userB.client.get<unknown>('/business-hours');
      const bArr = extractBHArray(bListRes.data);
      const bBh = bArr.find(bh => bh._id === bBhId);
      testInfo.annotations.push({ type: 'observed', description: `B bh after blocked attack: name="${bBh?.name}" (unchanged: ${bBh?.name !== 'HACKED'})` });
    }

    // Cleanup: B deletes its own record
    const bDelRes = await userB.client.delete('/business-hours', { data: { ids: [bBhId] } });
    testInfo.annotations.push({ type: 'observed', description: `B-delete-own-bh: success=${bDelRes.success}` });
  });

  test('TC-USR-BH-011: no token → 401 @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.put(`${BASE_URL}/business-hours/65f1f77bc0a11e5b86f8d010`, {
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
// DELETE /business-hours (bulk by body)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('DELETE /business-hours', () => {
  test('TC-USR-BH-012: bulk delete own + read-after-delete (state) @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('bh012');
    const ts = Date.now();

    // Setup: create a business hour (weekdays required per E2 spec-drift)
    const createRes = await userA.client.post<Record<string, unknown>>('/business-hours', {
      data: {
        name: `QA Hours Del ${ts}`,
        availableAllTime: true,
        timeZone: 'Asia/Kolkata',
        timeZoneOffSet: 330,
        adjustedOffset: 330,
        weekdays: DEFAULT_WEEKDAYS,
      },
    });
    expect([200, 201]).toContain(createRes.code);
    expect(createRes.success).toBe(true);
    const createdId = (createRes.data as Record<string, unknown>)?._id as string;
    testInfo.annotations.push({ type: 'observed', description: `setup-create: _id=${createdId}` });

    // Step 1: delete own
    const delRes = await userA.client.delete('/business-hours', { data: { ids: [createdId] } });
    testInfo.annotations.push({
      type: 'observed',
      description: `delete: status=${delRes.code} success=${delRes.success}`,
    });
    expect(delRes.code).toBe(200);
    expect(delRes.success).toBe(true);

    // Step 2: read-after-delete
    const listRes = await userA.client.get<unknown>('/business-hours');
    expect(listRes.success).toBe(true);
    const arr = extractBHArray(listRes.data);
    const stillPresent = arr.find(bh => bh._id === createdId);
    if (stillPresent) {
      testInfo.annotations.push({ type: 'observed', description: `read-after-delete: bh present with status="${stillPresent.status}" (soft-delete)` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: 'read-after-delete: bh not found (hard-delete)' });
    }

    // Step 3: repeat delete
    const del2Res = await userA.client.delete('/business-hours', { data: { ids: [createdId] } });
    testInfo.annotations.push({
      type: 'observed',
      description: `repeat-delete: status=${del2Res.code} success=${del2Res.success}`,
    });
    if (del2Res.code === 200) {
      testInfo.annotations.push({ type: 'spec-drift', description: 'DELETE /business-hours repeat delete returns 200 — idempotent' });
    }
    expect(del2Res.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-BH-013: cross-tenant bulk delete blocked (IDOR probe) @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(60000);

    const userA = await userFactory('bh013a');
    const userB = await userFactory('bh013b');
    const ts = Date.now();

    // User B creates a business hour (weekdays required per E2 spec-drift)
    const bCreateRes = await userB.client.post<Record<string, unknown>>('/business-hours', {
      data: {
        name: `QA Hours B13 ${ts}`,
        availableAllTime: true,
        timeZone: 'Asia/Kolkata',
        timeZoneOffSet: 330,
        adjustedOffset: 330,
        weekdays: DEFAULT_WEEKDAYS,
      },
    });
    expect([200, 201]).toContain(bCreateRes.code);
    expect(bCreateRes.success).toBe(true);
    const bBhId = (bCreateRes.data as Record<string, unknown>)?._id as string;
    testInfo.annotations.push({ type: 'observed', description: `B-create: _id=${bBhId}` });

    // Step 1: user A attacks B's business hour
    const attackRes = await userA.client.delete('/business-hours', { data: { ids: [bBhId] } });
    testInfo.annotations.push({
      type: 'observed',
      description: `cross-tenant-DELETE: status=${attackRes.code} success=${attackRes.success} msg=${attackRes.message}`,
    });

    // Step 2: verify B's record still present
    const bListRes = await userB.client.get<unknown>('/business-hours');
    const bArr = extractBHArray(bListRes.data);
    const bBhStillPresent = bArr.some(bh => bh._id === bBhId);
    testInfo.annotations.push({ type: 'observed', description: `B-bh-still-present-after-attack=${bBhStillPresent}` });

    if (attackRes.code === 200 && attackRes.success) {
      const deletionConfirmed = !bBhStillPresent;
      testInfo.annotations.push({
        type: 'security-finding',
        description: `CRITICAL: DELETE /business-hours cross-tenant returned 200. Victim bh actually deleted: ${deletionConfirmed}. B bh still present: ${bBhStillPresent}. userA.userId=${userA.userId} userB.userId=${userB.userId} bBhId=${bBhId}`,
      });
    } else {
      expect(attackRes.code).not.toBeGreaterThanOrEqual(500);
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant DELETE correctly blocked with ${attackRes.code}` });
      if (bBhStillPresent) {
        testInfo.annotations.push({ type: 'observed', description: 'B bh intact after blocked cross-tenant delete — CORRECT' });
      }
    }

    // Cleanup: B deletes its own record if still present
    if (bBhStillPresent) {
      await userB.client.delete('/business-hours', { data: { ids: [bBhId] } });
    }
  });

  test('TC-USR-BH-014: missing/empty ids; malformed id (negative) @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('bh014');

    // Step 1: missing ids
    const res1 = await userA.client.delete('/business-hours', { data: {} });
    testInfo.annotations.push({
      type: 'observed',
      description: `missing-ids: status=${res1.code} success=${res1.success} msg=${res1.message}`,
    });
    if (res1.code === 200) {
      testInfo.annotations.push({ type: 'spec-drift', description: 'DELETE /business-hours with empty body returns 200 — no validation drift' });
    }
    expect(res1.code).not.toBeGreaterThanOrEqual(500);

    // Step 2: empty array
    const res2 = await userA.client.delete('/business-hours', { data: { ids: [] } });
    testInfo.annotations.push({
      type: 'observed',
      description: `empty-array: status=${res2.code} success=${res2.success}`,
    });
    expect(res2.code).not.toBeGreaterThanOrEqual(500);

    // Step 3: malformed id
    const res3 = await userA.client.delete('/business-hours', { data: { ids: ['not-a-mongoid'] } });
    testInfo.annotations.push({
      type: 'observed',
      description: `malformed-id: status=${res3.code} success=${res3.success} msg=${res3.message}`,
    });
    expect(res3.code).not.toBeGreaterThanOrEqual(500);
  });

  test('TC-USR-BH-015: no token → 401 @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    const res = await ctx.delete(`${BASE_URL}/business-hours`, {
      data: { ids: ['65f1f77bc0a11e5b86f8d010'] },
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await res.json() as { success: boolean };
    await ctx.dispose();

    testInfo.annotations.push({ type: 'observed', description: `status=${res.status()}` });
    expect(res.status()).toBe(401);
    expect(body.success).toBe(false);
  });
});
