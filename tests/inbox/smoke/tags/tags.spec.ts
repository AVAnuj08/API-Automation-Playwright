/**
 * Inbox tags smoke coverage.
 *
 * Scope:
 * - Requested happy-path smoke coverage for inbox tags using QA user auth.
 * - Keeps cleanup local to the spec so created tags do not linger in the UI.
 *
 * Spec/test-case source:
 * - docs/test-cases/inbox-service_test_cases.md
 *   - BP-TC-05750
 *   - BP-TC-05783
 *   - BP-TC-05818
 *   - BP-TC-05887
 */

import { expect, request as pwRequest, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient, type Envelope } from '../../../../src/core/client';

interface InboxTag {
  _id?: string;
  tag?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface QaSession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const TAGS_PATH = '/inbox/tags';
const TAGS_V2_PATH = '/inbox/tags/v2';

function tagName(suffix: string): string {
  return `qa-auto-tag-${suffix}`;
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

async function createTag(session: QaSession, suffix: string): Promise<InboxTag> {
  const res = await session.client.post<InboxTag>(TAGS_PATH, {
    data: { tag: tagName(suffix) },
  });
  session.client.debugResponse('POST /inbox/tags response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);
  expect(res.data).toBeTruthy();
  expect(res.data.tag).toBe(tagName(suffix));

  return res.data;
}

async function listTags(session: QaSession): Promise<Envelope<InboxTag[]>> {
  const res = await session.client.get<InboxTag[]>(TAGS_PATH, {
    params: { page: 1, limit: 200 },
  });
  session.client.debugResponse('GET /inbox/tags response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);
  expect(Array.isArray(res.data)).toBe(true);

  return res;
}

async function findTagByName(
  session: QaSession,
  tag: string,
): Promise<InboxTag | undefined> {
  const res = await listTags(session);
  return res.data.find((record) => record.tag === tag);
}

async function deleteTag(session: QaSession, tag: string): Promise<unknown> {
  const res = await session.client.delete<unknown>(TAGS_PATH, {
    data: { tag },
  });
  session.client.debugResponse('DELETE /inbox/tags response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);

  return res.data;
}

async function deleteTagsV2(session: QaSession, tags: string[]): Promise<unknown> {
  const res = await session.client.delete<unknown>(TAGS_V2_PATH, {
    data: { tags },
  });
  session.client.debugResponse('DELETE /inbox/tags/v2 response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);

  return res.data;
}

async function cleanupTag(session: QaSession, trackedTag: string | undefined): Promise<void> {
  if (!trackedTag) {
    return;
  }

  const liveRecord = await findTagByName(session, trackedTag);
  if (!liveRecord) {
    return;
  }

  await deleteTagsV2(session, [trackedTag]).catch(() => undefined);
}

test.describe('Inbox tags smoke', () => {
  test('BP-TC-05818: POST /tags creates a new tag for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is POST /inbox/tags and the success envelope returns code 200 instead of the documented 201.',
    });

    const session = await newQaSession();
    let createdTag: string | undefined;

    try {
      const created = await createTag(session, `${Date.now()}-create`);
      createdTag = created.tag;
      expect(createdTag).toBeTruthy();
    } finally {
      await cleanupTag(session, createdTag);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05750: DELETE /tags removes a tag for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is DELETE /inbox/tags and deletion is verified by absence from GET /inbox/tags because the manual case does not map to a checked-in GET-by-id route.',
    });

    const session = await newQaSession();
    let createdTag: string | undefined;

    try {
      const created = await createTag(session, `${Date.now()}-delete`);
      createdTag = created.tag;
      expect(createdTag).toBeTruthy();

      await deleteTag(session, createdTag!);
      await expect.poll(async () => findTagByName(session, createdTag!)).toBeUndefined();
      createdTag = undefined;
    } finally {
      await cleanupTag(session, createdTag);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05783: GET /tags returns tags for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is GET /inbox/tags instead of the unprefixed route in the manual table.',
    });

    const session = await newQaSession();
    let createdTag: string | undefined;

    try {
      const created = await createTag(session, `${Date.now()}-list`);
      createdTag = created.tag;
      const res = await listTags(session);

      expect(res.data.length).toBeGreaterThan(0);
      expect(res.data.some((record) => record.tag === createdTag)).toBe(true);

      const matched = res.data.find((record) => record.tag === createdTag);
      expect(matched).toMatchObject({
        tag: createdTag,
      });
    } finally {
      await cleanupTag(session, createdTag);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05887: DELETE /tags/v2 removes a tag for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is DELETE /inbox/tags/v2 and the bulk-delete payload uses a tags array.',
    });

    const session = await newQaSession();
    let createdTag: string | undefined;

    try {
      const created = await createTag(session, `${Date.now()}-bulk`);
      createdTag = created.tag;
      expect(createdTag).toBeTruthy();

      await deleteTagsV2(session, [createdTag!]);
      await expect.poll(async () => findTagByName(session, createdTag!)).toBeUndefined();
      createdTag = undefined;
    } finally {
      await cleanupTag(session, createdTag);
      await session.ctx.dispose();
    }
  });
});
