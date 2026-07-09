/**
 * Inbox segments smoke coverage.
 *
 * Scope:
 * - Requested happy-path smoke coverage for inbox segments using QA user auth.
 * - Keeps cleanup local to the spec so created segments do not linger in the UI.
 *
 * Spec/test-case source:
 * - docs/test-cases/inbox-service_test_cases.md
 *   - BP-TC-05613
 *   - BP-TC-05646
 *   - BP-TC-05681
 */

import { expect, request as pwRequest, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient, type Envelope } from '../../../../src/core/client';
import { emptySegmentFilters } from '../../../../src/helpers/inbox-helpers';

interface InboxSegment {
  _id: string;
  segmentName?: string;
  filters?: Record<string, unknown>;
  totalContacts?: number;
  createdAt?: string;
  updatedAt?: string;
}

interface SegmentDeleteResult {
  acknowledged?: boolean;
  deletedCount?: number;
  matchedCount?: number;
  modifiedCount?: number;
}

interface QaSession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const SEGMENTS_PATH = '/inbox/segments';

function segmentCreateBody(suffix: string): Record<string, unknown> {
  return {
    segmentName: `QA Auto Segment ${suffix}`,
    filters: emptySegmentFilters(),
  };
}

async function newQaSession(): Promise<QaSession> {
  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: { 'Content-Type': 'application/json' },
  });
  const auth = AuthHelper.fromEnv(ctx, BASE_URL);
  const client = new BotPenguinClient(ctx, auth, BASE_URL);
  await auth.getAuthToken();

  return { ctx, client };
}

async function createSegment(session: QaSession, suffix: string): Promise<InboxSegment> {
  const res = await session.client.post<InboxSegment>(SEGMENTS_PATH, {
    data: segmentCreateBody(suffix),
  });
  session.client.debugResponse('POST /inbox/segments response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);
  expect(res.data._id).toBeTruthy();
  expect(res.data.segmentName).toBe(`QA Auto Segment ${suffix}`);

  return res.data;
}

async function listSegments(session: QaSession): Promise<Envelope<InboxSegment[]>> {
  const res = await session.client.get<InboxSegment[]>(SEGMENTS_PATH, {
    params: { page: 1, limit: 200 },
  });
  session.client.debugResponse('GET /inbox/segments response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);
  expect(Array.isArray(res.data)).toBe(true);

  return res;
}

async function findSegmentById(
  session: QaSession,
  segmentId: string,
): Promise<InboxSegment | undefined> {
  const res = await listSegments(session);
  return res.data.find((segment) => segment._id === segmentId);
}

async function deleteSegments(
  session: QaSession,
  segmentIds: string[],
): Promise<SegmentDeleteResult | undefined> {
  const res = await session.client.delete<SegmentDeleteResult>(SEGMENTS_PATH, {
    data: { ids: segmentIds },
  });
  session.client.debugResponse('DELETE /inbox/segments response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);

  return res.data;
}

async function cleanupSegment(session: QaSession, tracked: InboxSegment | undefined): Promise<void> {
  if (!tracked?._id) {
    return;
  }

  const liveRecord = await findSegmentById(session, tracked._id);
  if (!liveRecord) {
    return;
  }

  await deleteSegments(session, [tracked._id]).catch(() => undefined);
}

test.describe('Inbox segments smoke', () => {
  test('BP-TC-05681: POST /segments creates a new segment for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is POST /inbox/segments, the request requires a full filters object, and the success envelope returns code 200 instead of the documented 201.',
    });

    const session = await newQaSession();
    let created: InboxSegment | undefined;

    try {
      created = await createSegment(session, `${Date.now()}-create`);
      expect(created.filters).toMatchObject(emptySegmentFilters());
    } finally {
      await cleanupSegment(session, created);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05613: DELETE /segments bulk-removes a segment for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is DELETE /inbox/segments and deletion is verified by absence from GET /inbox/segments because there is no checked-in GET-by-id segment route.',
    });

    const session = await newQaSession();
    let created: InboxSegment | undefined;

    try {
      created = await createSegment(session, `${Date.now()}-delete`);
      const deleteRes = await deleteSegments(session, [created._id]);

      if (deleteRes && typeof deleteRes.acknowledged === 'boolean') {
        expect(deleteRes.acknowledged).toBe(true);
      }

      await expect.poll(async () => findSegmentById(session, created!._id)).toBeUndefined();
      created = undefined;
    } finally {
      await cleanupSegment(session, created);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05646: GET /segments returns segments for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is GET /inbox/segments instead of the unprefixed route in the manual table, and the success envelope returns the data array directly without pagination metadata.',
    });

    const session = await newQaSession();
    let created: InboxSegment | undefined;

    try {
      created = await createSegment(session, `${Date.now()}-list`);
      const res = await listSegments(session);

      expect(res.data.length).toBeGreaterThan(0);
      expect(res.data.some((segment) => segment._id === created!._id)).toBe(true);

      const matched = res.data.find((segment) => segment._id === created!._id);
      expect(matched?.segmentName).toBe(created.segmentName);
      expect(matched).toMatchObject({
        _id: expect.any(String),
        totalContacts: expect.any(Number),
      });
    } finally {
      await cleanupSegment(session, created);
      await session.ctx.dispose();
    }
  });
});
