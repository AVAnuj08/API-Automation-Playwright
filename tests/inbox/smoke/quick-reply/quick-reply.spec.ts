/**
 * Inbox quick-reply smoke coverage.
 *
 * Scope:
 * - Requested happy-path create coverage for inbox quick replies using QA user auth.
 * - Keeps cleanup local to the spec so created quick replies do not linger in the UI.
 *
 * Spec/test-case source:
 * - docs/test-cases/inbox-service_test_cases.md
 *   - BP-TC-05441
 *   - BP-TC-05510
 *   - BP-TC-05544
 *   - BP-TC-05577
 */

import { expect, request as pwRequest, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';

interface QuickReplyMedia {
  caption?: string;
  fileName?: string;
  fileType?: string;
  url?: string;
}

interface QuickReply {
  _id: string;
  title: string;
  description?: string;
  messageType?: string;
  medias?: QuickReplyMedia[];
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface QaSession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const QUICK_REPLY_PATH = '/inbox/quick-reply';
const QUICK_REPLY_BULK_DELETE_PATH = '/inbox/quick-reply/bulk-delete';

function quickReplyCreateBody(suffix: string): Record<string, unknown> {
  return {
    title: `Quick Reply ${suffix}`,
    description: 'Create and manage all your quick replies for faster message responses',
    messageType: 'IMAGE',
    medias: [
      {
        caption: 'Create and manage all your quick replies for faster message responses',
        fileName: 'manual-testing-sprint.png',
        fileType: 'image',
        url: 'https://common-internal.s3.ap-south-1.amazonaws.com/uploads/1783583828148_manual-testing-sprint.png',
      },
    ],
    status: 'ACTIVE',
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

async function createQuickReply(session: QaSession, suffix: string): Promise<QuickReply> {
  const res = await session.client.post<QuickReply>(QUICK_REPLY_PATH, {
    data: quickReplyCreateBody(suffix),
  });
  session.client.debugResponse('POST /inbox/quick-reply response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);
  expect(res.data._id).toBeTruthy();
  expect(res.data.title).toBe(`Quick Reply ${suffix}`);

  return res.data;
}

async function listQuickReplies(session: QaSession): Promise<QuickReply[]> {
  const res = await session.client.get<QuickReply[]>(QUICK_REPLY_PATH, {
    params: { page: 1, limit: 200 },
  });
  session.client.debugResponse('GET /inbox/quick-reply response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);
  expect(Array.isArray(res.data)).toBe(true);

  return res.data;
}

async function findQuickReplyById(
  session: QaSession,
  quickReplyId: string,
): Promise<QuickReply | undefined> {
  const quickReplies = await listQuickReplies(session);
  return quickReplies.find((quickReply) => quickReply._id === quickReplyId);
}

async function deleteQuickReplyById(session: QaSession, quickReplyId: string): Promise<QuickReply | Record<string, unknown>> {
  const res = await session.client.delete<QuickReply | Record<string, unknown>>(`${QUICK_REPLY_PATH}/${quickReplyId}`);
  session.client.debugResponse('DELETE /inbox/quick-reply/{id} response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);

  return res.data;
}

async function bulkDeleteQuickReplies(
  session: QaSession,
  quickReplyIds: string[],
): Promise<Record<string, unknown>> {
  const res = await session.client.delete<Record<string, unknown>>(QUICK_REPLY_BULK_DELETE_PATH, {
    data: { quickReplyIds },
  });
  session.client.debugResponse('DELETE /inbox/quick-reply/bulk-delete response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);

  return res.data;
}

async function cleanupQuickReply(session: QaSession, tracked: QuickReply | undefined): Promise<void> {
  if (!tracked?._id) {
    return;
  }

  const liveRecord = await findQuickReplyById(session, tracked._id);
  if (!liveRecord) {
    return;
  }

  await deleteQuickReplyById(session, tracked._id);
}

test.describe('Inbox quick-reply smoke', () => {
  test('BP-TC-05441: POST /quick-reply creates a new quick reply for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 9, 2026: the live E2 route is POST /inbox/quick-reply and it returns HTTP/envelope code 200, not the documented 201.',
    });

    const session = await newQaSession();
    let created: QuickReply | undefined;

    try {
      created = await createQuickReply(session, `${Date.now()}`);
      const quickReplies = await listQuickReplies(session);

      expect(quickReplies.some((quickReply) => quickReply._id === created!._id)).toBe(true);
      expect(created.title).toContain('Quick Reply');
      expect(created.messageType).toBe('IMAGE');
      expect(created.status).toBe('ACTIVE');
      expect(created.medias?.[0]?.fileType).toBe('image');
    } finally {
      await cleanupQuickReply(session, created).catch(() => undefined);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05510: DELETE /quick-reply/bulk-delete removes a quick reply for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 9, 2026: the live E2 route is DELETE /inbox/quick-reply/bulk-delete and it returns HTTP/envelope code 200 for successful bulk deletion.',
    });

    const session = await newQaSession();
    let created: QuickReply | undefined;

    try {
      created = await createQuickReply(session, `${Date.now()}-bulk`);
      await bulkDeleteQuickReplies(session, [created._id]);
      await expect.poll(async () => findQuickReplyById(session, created!._id)).toBeUndefined();
      created = undefined;
    } finally {
      await cleanupQuickReply(session, created).catch(() => undefined);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05544: DELETE /quick-reply/{id} removes a quick reply for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 9, 2026: the live E2 route is DELETE /inbox/quick-reply/{id} and it returns HTTP/envelope code 200 with a success envelope body.',
    });

    const session = await newQaSession();
    let created: QuickReply | undefined;

    try {
      created = await createQuickReply(session, `${Date.now()}-delete`);
      await deleteQuickReplyById(session, created._id);
      await expect.poll(async () => findQuickReplyById(session, created!._id)).toBeUndefined();
      created = undefined;
    } finally {
      await cleanupQuickReply(session, created).catch(() => undefined);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05577: GET /quick-reply returns quick replies for the QA user @smoke @functional', async ({ }) => {
    const session = await newQaSession();

    try {
      const quickReplies = await listQuickReplies(session);

      expect(quickReplies.length).toBeGreaterThan(0);
      expect(quickReplies[0]).toMatchObject({
        _id: expect.any(String),
        title: expect.any(String),
      });
    } finally {
      await session.ctx.dispose();
    }
  });
});
