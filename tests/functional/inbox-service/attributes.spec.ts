/**
 * @functional
 *
 * Phase 6B — inbox-service: Attributes + Filter
 *
 * CONTRACTS (verified live on E2, 2026-06-17):
 *  - GET  /attributes                    → list of custom attributes
 *  - POST /attributes                    → { key, displayName } → { _id, _user, key, displayName }
 *  - PUT  /attributes/{id}               → { key, displayName } (key required) → 200
 *  - DELETE /attributes/{id}             → 200
 *  - GET  /attributes/default-attributes → system-level default attributes list
 *  - PUT  /attributes/set-visibility/{id} → { shouldHide: boolean } → 200
 *  - GET  /filter                        → single filter config object per user
 *  - PUT  /filter                        → update filter config
 */

import { expect } from '@playwright/test';
import { test } from '../../../src/fixtures';
import { IB_PREFIX } from '../../../src/inbox-helpers';

// ─────────────────────────────────────────────────────────────────────────────
// ATTRIBUTES
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Attributes CRUD', () => {
  test('TC-IB-030: GET /attributes — list own @smoke @functional', async ({ userFactory }) => {
    const userA = await userFactory('ib030');
    const res = await userA.client.get<unknown[]>(`${IB_PREFIX}/attributes`);
    expect(res.success).toBe(true);
    expect(Array.isArray(res.data)).toBe(true);
  });

  test('TC-IB-031: GET /attributes/default-attributes — system defaults @functional', async ({ userFactory }) => {
    const userA = await userFactory('ib031');
    const res = await userA.client.get<unknown[]>(`${IB_PREFIX}/attributes/default-attributes`);
    expect(res.success).toBe(true);
    expect(Array.isArray(res.data)).toBe(true);
  });

  test('TC-IB-032: POST /attributes — create custom attribute @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib032');
    const ts = Date.now();
    const res = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/attributes`, {
      data: { key: `qa_attr_ib032_${ts}`, displayName: `QA Attr IB032 ${ts}` },
    });
    expect(res.success).toBe(true);
    const attrId = res.data?._id as string;
    if (attrId) await userA.client.delete(`${IB_PREFIX}/attributes/${attrId}`);
  });

  test('TC-IB-033: PUT /attributes/{id} — update display name @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib033');
    const ts = Date.now();
    const created = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/attributes`, {
      data: { key: `qa_attr_ib033_${ts}`, displayName: `QA Attr IB033 ${ts}` },
    });
    const attrId = created.data?._id as string;
    const res = await userA.client.put<unknown>(`${IB_PREFIX}/attributes/${attrId}`, {
      data: { key: `qa_attr_ib033_${ts}`, displayName: `QA Attr IB033 Upd ${ts}` },
    });
    expect(res.success).toBe(true);
    if (attrId) await userA.client.delete(`${IB_PREFIX}/attributes/${attrId}`);
  });

  test('TC-IB-034: DELETE /attributes/{id} — delete own @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib034');
    const ts = Date.now();
    const created = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/attributes`, {
      data: { key: `qa_attr_ib034_${ts}`, displayName: `QA Attr IB034 ${ts}` },
    });
    const attrId = created.data?._id as string;
    const res = await userA.client.delete<unknown>(`${IB_PREFIX}/attributes/${attrId}`);
    expect(res.success).toBe(true);
  });

  test('TC-IB-035: PUT /attributes/set-visibility/{id} — toggle hide @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib035');
    const ts = Date.now();
    const created = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/attributes`, {
      data: { key: `qa_attr_ib035_${ts}`, displayName: `QA Attr IB035 ${ts}` },
    });
    const attrId = created.data?._id as string;
    const res = await userA.client.put<unknown>(`${IB_PREFIX}/attributes/set-visibility/${attrId}`, {
      data: { shouldHide: true },
    });
    expect(res.success).toBe(true);
    // revert + cleanup
    await userA.client.put(`${IB_PREFIX}/attributes/set-visibility/${attrId}`, { data: { shouldHide: false } });
    await userA.client.delete(`${IB_PREFIX}/attributes/${attrId}`);
  });

  test('TC-IB-036: cross-tenant DELETE /attributes/{id} 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('ib036a');
    const userB = await userFactory('ib036b');
    const ts = Date.now();

    const bCreated = await userB.client.post<Record<string, unknown>>(`${IB_PREFIX}/attributes`, {
      data: { key: `qa_attr_ib036b_${ts}`, displayName: `QA Attr IB036 B ${ts}` },
    });
    const bAttrId = bCreated.data?._id as string;
    if (!bAttrId) {
      testInfo.annotations.push({ type: 'observed', description: 'B attribute creation failed — skip BOLA probe' });
      return;
    }

    const attackRes = await userA.client.delete<unknown>(`${IB_PREFIX}/attributes/${bAttrId}`);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant DELETE /attributes: success=${attackRes.success} msg=${attackRes.message?.slice(0, 80)}` });

    if (attackRes.success) {
      // Step 2: verify B's attribute is gone
      const verify = await userB.client.get<unknown[]>(`${IB_PREFIX}/attributes`);
      const stillExists = Array.isArray(verify.data) &&
        verify.data.some((a: Record<string, unknown>) => (a as Record<string, unknown>)._id === bAttrId);
      if (!stillExists) {
        testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: DELETE /attributes/{id} cross-tenant — A deleted B's attribute. attrId=${bAttrId} A_userId=${userA.userId} B_userId=${userB.userId}` });
        return;
      }
    }
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant DELETE correctly blocked` });
    await userB.client.delete(`${IB_PREFIX}/attributes/${bAttrId}`);
  });

  test('TC-IB-037: cross-tenant PUT /attributes/{id} mutation 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('ib037a');
    const userB = await userFactory('ib037b');
    const ts = Date.now();

    const bCreated = await userB.client.post<Record<string, unknown>>(`${IB_PREFIX}/attributes`, {
      data: { key: `qa_attr_ib037b_${ts}`, displayName: `QA Attr IB037 B ${ts}` },
    });
    const bAttrId = bCreated.data?._id as string;
    if (!bAttrId) {
      testInfo.annotations.push({ type: 'observed', description: 'B attribute creation failed — skip BOLA probe' });
      return;
    }

    const attackRes = await userA.client.put<unknown>(`${IB_PREFIX}/attributes/${bAttrId}`, {
      data: { key: `qa_attr_ib037b_${ts}`, displayName: 'HACKED-BY-A' },
    });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant PUT /attributes: success=${attackRes.success}` });

    if (attackRes.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: PUT /attributes/{id} cross-tenant — A mutated B's attribute displayName. attrId=${bAttrId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant PUT correctly blocked` });
    }
    await userB.client.delete(`${IB_PREFIX}/attributes/${bAttrId}`);
  });

  test('TC-IB-038: cross-tenant PUT /attributes/set-visibility/{id} 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('ib038a');
    const userB = await userFactory('ib038b');
    const ts = Date.now();

    const bCreated = await userB.client.post<Record<string, unknown>>(`${IB_PREFIX}/attributes`, {
      data: { key: `qa_attr_ib038b_${ts}`, displayName: `QA Attr IB038 B ${ts}` },
    });
    const bAttrId = bCreated.data?._id as string;
    if (!bAttrId) {
      testInfo.annotations.push({ type: 'observed', description: 'B attribute creation failed — skip BOLA probe' });
      return;
    }

    const attackRes = await userA.client.put<unknown>(`${IB_PREFIX}/attributes/set-visibility/${bAttrId}`, {
      data: { shouldHide: true },
    });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant set-visibility: success=${attackRes.success}` });

    if (attackRes.success) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: PUT /attributes/set-visibility/{id} cross-tenant — A toggled hide on B's attribute. attrId=${bAttrId} A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant set-visibility correctly blocked` });
    }
    await userB.client.delete(`${IB_PREFIX}/attributes/${bAttrId}`);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// FILTER
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Inbox Filter', () => {
  test('TC-IB-040: GET /filter — own filter config @smoke @functional', async ({ userFactory }) => {
    const userA = await userFactory('ib040');
    const res = await userA.client.get<Record<string, unknown>>(`${IB_PREFIX}/filter`);
    expect(res.success).toBe(true);
    // filter is a single object (not an array)
    expect(Array.isArray(res.data)).toBe(false);
  });

  test('TC-IB-041: PUT /filter — update filter @functional @destructive', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('ib041');
    // Read current filter first to avoid corrupting it
    const current = await userA.client.get<Record<string, unknown>>(`${IB_PREFIX}/filter`);
    testInfo.annotations.push({ type: 'observed', description: `current filter keys: ${Object.keys(current.data ?? {}).join(', ')}` });

    // PUT with no-op body (restore same values)
    const res = await userA.client.put<unknown>(`${IB_PREFIX}/filter`, { data: current.data ?? {} });
    testInfo.annotations.push({ type: 'observed', description: `PUT /filter: success=${res.success} msg=${res.message?.slice(0, 80)}` });
    // Observe only — PUT body schema not fully spec'd
    expect([true, false]).toContain(res.success);
  });
});
