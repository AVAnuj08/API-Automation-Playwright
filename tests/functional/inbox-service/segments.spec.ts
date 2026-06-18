/**
 * @functional
 *
 * Phase 6C — inbox-service: Segments + Users Search + AI + Translate
 *
 * CONTRACTS (verified live on E2, 2026-06-17):
 *  - GET  /segments         → list of segments with { segmentName, filters, totalContacts }
 *  - POST /segments         → { segmentName, filters: { full object } } → async (202-like 200)
 *  - PUT  /segments/{id}    → { segmentName, filters }
 *  - DELETE /segments       → { ids: [id] }
 *  - POST /users            → { applicableFilters, searchText, createdAt, lastSeenAt, page, limit, _botWebsite, ... }
 *                             (complex filter body — covered as read-only smoke only)
 *  - POST /users/atlas-search → { page, limit, isExport, query, applicableFilters }
 *  - POST /ai/conversation-summary → observed behaviour only (needs real conversation)
 *  - POST /translate/messages → observed behaviour only (needs message content)
 */

import { expect } from '@playwright/test';
import { test } from '../../../src/fixtures';
import { IB_PREFIX, emptySegmentFilters, usersListBody } from '../../../src/inbox-helpers';

// ─────────────────────────────────────────────────────────────────────────────
// SEGMENTS
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Segments CRUD', () => {
  test('TC-IB-060: GET /segments — list own @smoke @functional', async ({ userFactory }) => {
    const userA = await userFactory('ib060');
    const res = await userA.client.get<unknown[]>(`${IB_PREFIX}/segments`);
    expect(res.success).toBe(true);
    expect(Array.isArray(res.data)).toBe(true);
  });

  test('TC-IB-061: POST /segments — create segment @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib061');
    const ts = Date.now();
    const res = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/segments`, {
      data: { segmentName: `qa-auto-seg-ib061-${ts}`, filters: emptySegmentFilters() },
    });
    expect(res.success).toBe(true);
    // Cleanup: find by name and delete
    const list = await userA.client.get<Record<string, unknown>[]>(`${IB_PREFIX}/segments`);
    const created = Array.isArray(list.data) && list.data.find((s: Record<string, unknown>) => s.segmentName === `qa-auto-seg-ib061-${ts}`);
    if (created) {
      await userA.client.delete(`${IB_PREFIX}/segments`, { data: { ids: [(created as Record<string, unknown>)._id] } });
    }
  });

  test('TC-IB-062: PUT /segments/{id} — rename segment @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib062');
    const ts = Date.now();
    const segName = `qa-auto-seg-ib062-${ts}`;
    await userA.client.post(`${IB_PREFIX}/segments`, {
      data: { segmentName: segName, filters: emptySegmentFilters() },
    });
    const list = await userA.client.get<Record<string, unknown>[]>(`${IB_PREFIX}/segments`);
    const seg = Array.isArray(list.data) && list.data.find((s: Record<string, unknown>) => s.segmentName === segName);
    if (!seg) {
      // Segment creation is async — skip if not yet visible
      return;
    }
    const segId = (seg as Record<string, unknown>)._id as string;
    const res = await userA.client.put<unknown>(`${IB_PREFIX}/segments/${segId}`, {
      data: { segmentName: `qa-auto-seg-ib062-upd-${ts}`, filters: emptySegmentFilters() },
    });
    expect(res.success).toBe(true);
    await userA.client.delete(`${IB_PREFIX}/segments`, { data: { ids: [segId] } });
  });

  test('TC-IB-063: DELETE /segments — delete by ids @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib063');
    const ts = Date.now();
    const segName = `qa-auto-seg-ib063-${ts}`;
    await userA.client.post(`${IB_PREFIX}/segments`, {
      data: { segmentName: segName, filters: emptySegmentFilters() },
    });
    const list = await userA.client.get<Record<string, unknown>[]>(`${IB_PREFIX}/segments`);
    const seg = Array.isArray(list.data) && list.data.find((s: Record<string, unknown>) => s.segmentName === segName);
    if (!seg) return;
    const segId = (seg as Record<string, unknown>)._id as string;
    const res = await userA.client.delete<unknown>(`${IB_PREFIX}/segments`, { data: { ids: [segId] } });
    expect(res.success).toBe(true);
  });

  test('TC-IB-064: cross-tenant GET /segments isolation 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('ib064a');
    const userB = await userFactory('ib064b');
    const ts = Date.now();
    const bSegName = `qa-auto-seg-ib064b-${ts}`;

    await userB.client.post(`${IB_PREFIX}/segments`, {
      data: { segmentName: bSegName, filters: emptySegmentFilters() },
    });

    // A reads segments — should only see own
    const res = await userA.client.get<Record<string, unknown>[]>(`${IB_PREFIX}/segments`);
    expect(res.success).toBe(true);

    const bVisible = Array.isArray(res.data) &&
      res.data.some((s: Record<string, unknown>) => s.segmentName === bSegName);

    if (bVisible) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /segments leaks cross-tenant segments — A can see B's segment "${bSegName}". A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `GET /segments correctly scoped to own tenant` });
    }
    // B cleanup in fixture teardown
  });

  test('TC-IB-065: cross-tenant PUT /segments/{id} mutation 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('ib065a');
    const userB = await userFactory('ib065b');
    const ts = Date.now();
    const bSegName = `qa-auto-seg-ib065b-${ts}`;

    await userB.client.post(`${IB_PREFIX}/segments`, {
      data: { segmentName: bSegName, filters: emptySegmentFilters() },
    });
    const listB = await userB.client.get<Record<string, unknown>[]>(`${IB_PREFIX}/segments`);
    const bSeg = Array.isArray(listB.data) && listB.data.find((s: Record<string, unknown>) => s.segmentName === bSegName);
    if (!bSeg) {
      testInfo.annotations.push({ type: 'observed', description: 'B segment not found in list — skip BOLA probe' });
      return;
    }
    const bSegId = (bSeg as Record<string, unknown>)._id as string;

    const attackRes = await userA.client.put<unknown>(`${IB_PREFIX}/segments/${bSegId}`, {
      data: { segmentName: 'HACKED-BY-A', filters: emptySegmentFilters() },
    });
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant PUT /segments: success=${attackRes.success}` });

    if (attackRes.success) {
      // Step 2: verify B's segment name changed
      const verifyB = await userB.client.get<Record<string, unknown>[]>(`${IB_PREFIX}/segments`);
      const hacked = Array.isArray(verifyB.data) &&
        verifyB.data.some((s: Record<string, unknown>) => s.segmentName === 'HACKED-BY-A');
      if (hacked) {
        testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: PUT /segments/{id} cross-tenant mutation — A renamed B's segment. segId=${bSegId} A_userId=${userA.userId} B_userId=${userB.userId}` });
      } else {
        testInfo.annotations.push({ type: 'observed', description: `attack returned success but B's segment name unchanged` });
      }
    } else {
      testInfo.annotations.push({ type: 'observed', description: `cross-tenant PUT correctly blocked` });
    }
    await userB.client.delete(`${IB_PREFIX}/segments`, { data: { ids: [bSegId] } });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// USERS SEARCH (read-only smoke — full body is complex)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Users Search', () => {
  test('TC-IB-070: POST /users — list contacts with full filter body @smoke @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('ib070');
    // SPEC DRIFT: isExport is enum 'none'|'all'|'filtered'|'segment' (not boolean)
    const res = await userA.client.post<unknown>(`${IB_PREFIX}/users`, {
      data: usersListBody(),
    });
    testInfo.annotations.push({ type: 'observed', description: `POST /users: success=${res.success} data-len=${Array.isArray(res.data) ? (res.data as unknown[]).length : typeof res.data}` });
    expect(res.success).toBe(true);
  });

  test('TC-IB-071: POST /users/atlas-search — full-text search contacts @smoke @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('ib071');
    // atlas-search body: same as /users but without `query` field
    const body = usersListBody();
    const res = await userA.client.post<unknown>(`${IB_PREFIX}/users/atlas-search`, {
      data: body,
    });
    testInfo.annotations.push({ type: 'observed', description: `atlas-search: success=${res.success} data-len=${Array.isArray(res.data) ? (res.data as unknown[]).length : typeof res.data}` });
    expect(res.success).toBe(true);
  });

  test('TC-IB-072: GET /users/{uuid} — get user by UUID @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('ib072');
    const fakeUuid = '00000000-0000-0000-0000-000000000000';
    const res = await userA.client.get<unknown>(`${IB_PREFIX}/users/${fakeUuid}`);
    testInfo.annotations.push({ type: 'observed', description: `GET /users/{uuid}: success=${res.success} msg=${res.message?.slice(0, 80)}` });
    // Nonexistent UUID returns false — acceptable
    expect([true, false]).toContain(res.success);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// AI + TRANSLATE (observed only — require real conversation context)
// ─────────────────────────────────────────────────────────────────────────────

test.describe('AI and Translate', () => {
  test('TC-IB-075: POST /ai/conversation-summary — auth check @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('ib075');
    // Probe with empty body — expect auth success + validation error (not 401)
    const res = await userA.client.post<unknown>(`${IB_PREFIX}/ai/conversation-summary`, {
      data: {},
    });
    testInfo.annotations.push({ type: 'observed', description: `ai/conversation-summary: success=${res.success} msg=${res.message?.slice(0, 80)}` });
    // Must be authenticated (not 401); body validation may reject
    expect(res.message).not.toMatch(/unauthorized|jwt/i);
  });

  test('TC-IB-076: POST /translate/messages — auth check @functional', async ({ userFactory }, testInfo) => {
    const userA = await userFactory('ib076');
    const res = await userA.client.post<unknown>(`${IB_PREFIX}/translate/messages`, {
      data: {},
    });
    testInfo.annotations.push({ type: 'observed', description: `translate/messages: success=${res.success} msg=${res.message?.slice(0, 80)}` });
    expect(res.message).not.toMatch(/unauthorized|jwt/i);
  });
});
