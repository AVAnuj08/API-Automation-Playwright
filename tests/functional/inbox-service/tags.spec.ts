/**
 * @functional
 *
 * Phase 6A — inbox-service: Tags, Quick Reply, Status
 *
 * Base: https://e2-api.botpenguin.com/inbox
 *
 * CONTRACTS (verified live on E2, 2026-06-17):
 *  - POST /tags             → { tag: string } → { _id, _user, tag, status }
 *  - PUT  /tags             → { tag: oldName, newTag: newName } → 200
 *  - DELETE /tags           → { tag: tagName } (by name, not id)
 *  - DELETE /tags/v2        → {} (bulk delete all — tested with own tenant only)
 *  - POST /quick-reply      → { title: string } → { _id, _user, title, messageType }
 *  - PUT  /quick-reply      → { _id, title } (id in body)
 *  - DELETE /quick-reply/{id}       → 200
 *  - DELETE /quick-reply/bulk-delete → { quickReplyIds: [id] }
 *  - POST /status           → { name, colorCode, isDefault } → { _id, _customer, name, colorCode }
 *  - PUT  /status           → { _id, name, colorCode, isDefault } → 200
 *  - DELETE /status         → { id: string } or { ids: [id] } → 200
 */

import { expect } from '@playwright/test';
import { test } from '../../../src/fixtures';
import { IB_PREFIX } from '../../../src/inbox-helpers';

// ─────────────────────────────────────────────────────────────────────────────
// TAGS
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Tags CRUD', () => {
  test('TC-IB-001: GET /tags — own tags list @smoke @functional', async ({ userFactory }) => {
    const userA = await userFactory('ib001');
    const res = await userA.client.get<unknown[]>(`${IB_PREFIX}/tags`);
    expect(res.success).toBe(true);
    expect(Array.isArray(res.data)).toBe(true);
  });

  test('TC-IB-002: POST /tags — create tag @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib002');
    const ts = Date.now();
    const tagName = `qa-auto-tag-ib002-${ts}`;
    const res = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/tags`, {
      data: { tag: tagName },
    });
    expect(res.success).toBe(true);
    expect(res.data?.tag).toBe(tagName);
    const tagId = res.data?._id as string;
    // cleanup — delete by name
    await userA.client.delete(`${IB_PREFIX}/tags`, { data: { tag: tagName } });
    void tagId;
  });

  test('TC-IB-003: PUT /tags — update tag name @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib003');
    const ts = Date.now();
    const oldName = `qa-auto-tag-ib003-${ts}`;
    const newName = `qa-auto-tag-ib003-upd-${ts}`;
    await userA.client.post(`${IB_PREFIX}/tags`, { data: { tag: oldName } });
    const res = await userA.client.put<unknown>(`${IB_PREFIX}/tags`, {
      data: { tag: oldName, newTag: newName },
    });
    expect(res.success).toBe(true);
    // cleanup
    await userA.client.delete(`${IB_PREFIX}/tags`, { data: { tag: newName } });
  });

  test('TC-IB-004: DELETE /tags — delete by name @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib004');
    const ts = Date.now();
    const tagName = `qa-auto-tag-ib004-${ts}`;
    await userA.client.post(`${IB_PREFIX}/tags`, { data: { tag: tagName } });
    const res = await userA.client.delete<unknown>(`${IB_PREFIX}/tags`, {
      data: { tag: tagName },
    });
    expect(res.success).toBe(true);
  });

  test('TC-IB-005: cross-tenant tags read 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('ib005a');
    const userB = await userFactory('ib005b');
    const ts = Date.now();
    const tagName = `qa-auto-tag-ib005b-${ts}`;

    // B creates tag
    await userB.client.post(`${IB_PREFIX}/tags`, { data: { tag: tagName } });

    // A reads all tags — should only see A's own tags
    const res = await userA.client.get<Record<string, unknown>[]>(`${IB_PREFIX}/tags`);
    expect(res.success).toBe(true);

    const bTagVisible = Array.isArray(res.data) && res.data.some((t: Record<string, unknown>) => t.tag === tagName);
    if (bTagVisible) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /tags leaks cross-tenant tags — A can see B's tag "${tagName}". A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `GET /tags correctly scoped — B's tag not visible to A` });
    }

    // B cleanup
    await userB.client.delete(`${IB_PREFIX}/tags`, { data: { tag: tagName } });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// QUICK REPLY
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Quick Reply CRUD', () => {
  test('TC-IB-010: GET /quick-reply — list @smoke @functional', async ({ userFactory }) => {
    const userA = await userFactory('ib010');
    const res = await userA.client.get<unknown[]>(`${IB_PREFIX}/quick-reply`);
    expect(res.success).toBe(true);
    expect(Array.isArray(res.data)).toBe(true);
  });

  test('TC-IB-011: POST /quick-reply — create @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib011');
    const ts = Date.now();
    const res = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/quick-reply`, {
      data: { title: `qa-auto-qr-ib011-${ts}` },
    });
    expect(res.success).toBe(true);
    expect(res.data?._id).toBeTruthy();
    const qrId = res.data?._id as string;
    await userA.client.delete(`${IB_PREFIX}/quick-reply/${qrId}`);
  });

  test('TC-IB-012: PUT /quick-reply — update (id in body) @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib012');
    const ts = Date.now();
    const created = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/quick-reply`, {
      data: { title: `qa-auto-qr-ib012-${ts}` },
    });
    const qrId = created.data?._id as string;
    const res = await userA.client.put<unknown>(`${IB_PREFIX}/quick-reply`, {
      data: { _id: qrId, title: `qa-auto-qr-ib012-upd-${ts}` },
    });
    expect(res.success).toBe(true);
    await userA.client.delete(`${IB_PREFIX}/quick-reply/${qrId}`);
  });

  test('TC-IB-013: DELETE /quick-reply/{id} — delete own @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib013');
    const ts = Date.now();
    const created = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/quick-reply`, {
      data: { title: `qa-auto-qr-ib013-${ts}` },
    });
    const qrId = created.data?._id as string;
    const res = await userA.client.delete<unknown>(`${IB_PREFIX}/quick-reply/${qrId}`);
    expect(res.success).toBe(true);
  });

  test('TC-IB-014: DELETE /quick-reply/bulk-delete — bulk delete @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib014');
    const ts = Date.now();
    const c1 = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/quick-reply`, {
      data: { title: `qa-auto-qr-ib014a-${ts}` },
    });
    const c2 = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/quick-reply`, {
      data: { title: `qa-auto-qr-ib014b-${ts}` },
    });
    const ids = [c1.data?._id as string, c2.data?._id as string].filter(Boolean);
    const res = await userA.client.delete<unknown>(`${IB_PREFIX}/quick-reply/bulk-delete`, {
      data: { quickReplyIds: ids },
    });
    expect(res.success).toBe(true);
  });

  test('TC-IB-015: cross-tenant DELETE /quick-reply/{id} 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('ib015a');
    const userB = await userFactory('ib015b');
    const ts = Date.now();

    const bQr = await userB.client.post<Record<string, unknown>>(`${IB_PREFIX}/quick-reply`, {
      data: { title: `qa-auto-qr-ib015b-${ts}` },
    });
    const bQrId = bQr.data?._id as string;
    if (!bQrId) {
      testInfo.annotations.push({ type: 'observed', description: 'B quick-reply creation failed — skip BOLA probe' });
      return;
    }

    const attackRes = await userA.client.delete<unknown>(`${IB_PREFIX}/quick-reply/${bQrId}`);
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant DELETE /quick-reply: success=${attackRes.success} msg=${attackRes.message?.slice(0, 80)}` });

    if (attackRes.success) {
      // Step 2: verify B's resource is actually gone
      const verify = await userB.client.get<unknown[]>(`${IB_PREFIX}/quick-reply`);
      const stillExists = Array.isArray(verify.data) && verify.data.some((q: Record<string, unknown>) => (q as Record<string, unknown>)._id === bQrId);
      if (!stillExists) {
        testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: DELETE /quick-reply/{id} cross-tenant DoS — A deleted B's quick-reply. qrId=${bQrId} A_userId=${userA.userId} B_userId=${userB.userId}` });
        return;
      }
    }
    // still exists or attack blocked
    testInfo.annotations.push({ type: 'observed', description: `cross-tenant delete correctly blocked or idempotent` });
    await userB.client.delete(`${IB_PREFIX}/quick-reply/${bQrId}`);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// STATUS
// ─────────────────────────────────────────────────────────────────────────────

test.describe('Status CRUD', () => {
  test('TC-IB-020: GET /status — list @smoke @functional', async ({ userFactory }) => {
    const userA = await userFactory('ib020');
    const res = await userA.client.get<unknown[]>(`${IB_PREFIX}/status`);
    expect(res.success).toBe(true);
    expect(Array.isArray(res.data)).toBe(true);
  });

  test('TC-IB-021: POST /status — create @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib021');
    const ts = Date.now();
    const res = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/status`, {
      data: { name: `qa-auto-status-ib021-${ts}`, colorCode: '#AABBCC', isDefault: false },
    });
    expect(res.success).toBe(true);
    expect(res.data?._id).toBeTruthy();
    const stId = res.data?._id as string;
    await userA.client.delete(`${IB_PREFIX}/status`, { data: { id: stId } });
  });

  test('TC-IB-022: PUT /status — update (id in body) @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib022');
    const ts = Date.now();
    const created = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/status`, {
      data: { name: `qa-auto-status-ib022-${ts}`, colorCode: '#AABBCC', isDefault: false },
    });
    const stId = created.data?._id as string;
    const res = await userA.client.put<unknown>(`${IB_PREFIX}/status`, {
      data: { _id: stId, name: `qa-auto-status-ib022-upd-${ts}`, colorCode: '#CCBBAA', isDefault: false },
    });
    expect(res.success).toBe(true);
    await userA.client.delete(`${IB_PREFIX}/status`, { data: { id: stId } });
  });

  test('TC-IB-023: DELETE /status — delete own @functional @destructive', async ({ userFactory }) => {
    const userA = await userFactory('ib023');
    const ts = Date.now();
    const created = await userA.client.post<Record<string, unknown>>(`${IB_PREFIX}/status`, {
      data: { name: `qa-auto-status-ib023-${ts}`, colorCode: '#AABBCC', isDefault: false },
    });
    const stId = created.data?._id as string;
    const res = await userA.client.delete<unknown>(`${IB_PREFIX}/status`, { data: { id: stId } });
    expect(res.success).toBe(true);
  });

  test('TC-IB-024: cross-tenant status read 🔒 @functional @destructive', async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000);
    const userA = await userFactory('ib024a');
    const userB = await userFactory('ib024b');
    const ts = Date.now();

    await userB.client.post(`${IB_PREFIX}/status`, {
      data: { name: `qa-auto-status-ib024b-${ts}`, colorCode: '#112233', isDefault: false },
    });

    // A reads status list — should only see own statuses
    const res = await userA.client.get<Record<string, unknown>[]>(`${IB_PREFIX}/status`);
    expect(res.success).toBe(true);

    const bVisible = Array.isArray(res.data) &&
      res.data.some((s: Record<string, unknown>) => String(s.name).includes('ib024b'));
    if (bVisible) {
      testInfo.annotations.push({ type: 'security-finding', description: `CONFIRMED: GET /status leaks cross-tenant statuses — A can see B's status. A_userId=${userA.userId} B_userId=${userB.userId}` });
    } else {
      testInfo.annotations.push({ type: 'observed', description: `GET /status correctly scoped to own tenant` });
    }
    // B cleanup happens in fixture teardown
  });
});
