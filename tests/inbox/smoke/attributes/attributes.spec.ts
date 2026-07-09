/**
 * Inbox attributes smoke coverage.
 *
 * Scope:
 * - Requested CRUD-style smoke cases for inbox attributes using QA user auth.
 * - Keeps cleanup local to the spec so created attributes do not linger in the UI.
 *
 * Spec/test-case source:
 * - docs/test-cases/inbox-service_test_cases.md
 *   - BP-TC-05133
 *   - BP-TC-05166
 *   - BP-TC-05235
 *   - BP-TC-05302
 *   - BP-TC-05337
 */

import { expect, request as pwRequest, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';

interface InboxAttribute {
  _id: string;
  key: string;
  displayName: string;
  status?: string;
  hide?: boolean;
  isOrder?: boolean;
  attributeType?: string;
  dataType?: string;
  questionMapping?: unknown[];
  agentAttributeMapping?: {
    options?: unknown[];
    description?: string;
    inputType?: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

interface BulkDeleteResult {
  acknowledged?: boolean;
  modifiedCount?: number;
  upsertedId?: string | null;
  upsertedCount?: number;
  matchedCount?: number;
}

interface QaSession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const ATTRIBUTES_PATH = '/inbox/attributes';
const DEFAULT_ATTRIBUTES_PATH = '/inbox/attributes/default-attributes';

function attributeCreateBody(suffix: string): Record<string, unknown> {
  return {
    key: `qa_auto_attr_${suffix}`,
    displayName: `QA Auto Attr ${suffix}`,
    questionMapping: [],
    agentAttributeMapping: {
      options: [],
      description: 'Automation attribute',
      inputType: 'SINGLE_LINE_TEXT',
    },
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

async function createAttribute(
  session: QaSession,
  suffix: string,
): Promise<InboxAttribute> {
  const res = await session.client.post<InboxAttribute>(ATTRIBUTES_PATH, {
    data: attributeCreateBody(suffix),
  });
  session.client.debugResponse('POST /inbox/attributes response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);
  expect(res.data).toBeTruthy();
  expect(res.data._id).toBeTruthy();
  expect(res.data.key).toBe(`qa_auto_attr_${suffix}`);
  expect(res.data.displayName).toBe(`QA Auto Attr ${suffix}`);

  return res.data;
}

async function deleteAttributeById(
  session: QaSession,
  attributeId: string,
): Promise<InboxAttribute> {
  const res = await session.client.delete<InboxAttribute>(`${ATTRIBUTES_PATH}/${attributeId}`);
  session.client.debugResponse('DELETE /inbox/attributes/{id} response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);
  expect(res.data._id).toBe(attributeId);
  expect(res.data.status).toBe('DELETED');

  return res.data;
}

async function bulkDeleteAttributes(
  session: QaSession,
  attributes: InboxAttribute[],
): Promise<BulkDeleteResult> {
  const res = await session.client.delete<BulkDeleteResult>(ATTRIBUTES_PATH, {
    data: {
      ids: attributes.map((attribute) => attribute._id),
      keys: attributes.map((attribute) => attribute.key),
    },
  });
  session.client.debugResponse('DELETE /inbox/attributes response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);

  return res.data;
}

async function listAttributes(session: QaSession, path = ATTRIBUTES_PATH): Promise<InboxAttribute[]> {
  const res = await session.client.get<InboxAttribute[]>(path, {
    params: { page: 1, limit: 200 },
  });
  const label = path === DEFAULT_ATTRIBUTES_PATH
    ? 'GET /inbox/attributes/default-attributes response'
    : 'GET /inbox/attributes response';
  session.client.debugResponse(label, res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);
  expect(Array.isArray(res.data)).toBe(true);

  return res.data;
}

async function findAttributeById(
  session: QaSession,
  attributeId: string,
): Promise<InboxAttribute | undefined> {
  const attributes = await listAttributes(session);
  return attributes.find((attribute) => attribute._id === attributeId);
}

async function cleanupAttribute(
  session: QaSession,
  tracked: InboxAttribute | undefined,
): Promise<void> {
  if (!tracked?._id) {
    return;
  }

  const liveRecord = await findAttributeById(session, tracked._id);
  if (!liveRecord || liveRecord.status === 'DELETED') {
    return;
  }

  await deleteAttributeById(session, tracked._id).catch(() => undefined);
}

test.describe('Inbox attributes smoke', () => {
  test('BP-TC-05166: POST /attributes creates a new inbox attribute for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'observed',
      description: 'Observed on July 9, 2026: the live E2 route is POST /inbox/attributes and it returns HTTP/envelope code 200, not the documented 201.',
    });

    const session = await newQaSession();
    let created: InboxAttribute | undefined;

    try {
      created = await createAttribute(session, `${Date.now()}-create`);
      expect(created.attributeType).toBe('CUSTOMER');
      expect(created.dataType).toBe('STRING');
      expect(created.questionMapping).toEqual([]);
      expect(created.agentAttributeMapping?.description).toBe('Automation attribute');
      expect(created.agentAttributeMapping?.inputType).toBe('SINGLE_LINE_TEXT');
    } finally {
      await cleanupAttribute(session, created);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05133: DELETE /attributes bulk-removes inbox attributes for the QA user @smoke @functional @destructive', async ({ }) => {
    const session = await newQaSession();
    let created: InboxAttribute | undefined;

    try {
      created = await createAttribute(session, `${Date.now()}-bulk`);
      const deleteRes = await bulkDeleteAttributes(session, [created]);

      expect(deleteRes.acknowledged).toBe(true);
      expect(deleteRes.matchedCount).toBeGreaterThanOrEqual(1);
      expect(deleteRes.modifiedCount).toBeGreaterThanOrEqual(1);
      await expect.poll(async () => findAttributeById(session, created!._id)).toBeUndefined();
      created = undefined;
    } finally {
      await cleanupAttribute(session, created);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05235: DELETE /attributes/{id} removes an inbox attribute for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live route is DELETE /inbox/attributes/{id}; deletion can be verified by status=DELETED in the response and absence from GET /inbox/attributes because there is no documented GET by id route for attributes.',
    });

    const session = await newQaSession();
    let created: InboxAttribute | undefined;

    try {
      created = await createAttribute(session, `${Date.now()}-delete`);
      const deleted = await deleteAttributeById(session, created._id);

      expect(deleted.key).toBe(created.key);
      await expect.poll(async () => findAttributeById(session, created!._id)).toBeUndefined();
      created = undefined;
    } finally {
      await cleanupAttribute(session, created);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05302: GET /attributes returns inbox attributes for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is GET /inbox/attributes instead of the unprefixed route in the manual table.',
    });

    const session = await newQaSession();
    let created: InboxAttribute | undefined;

    try {
      created = await createAttribute(session, `${Date.now()}-list`);
      const attributes = await listAttributes(session);

      expect(attributes.length).toBeGreaterThan(0);
      expect(attributes.some((attribute) => attribute._id === created!._id)).toBe(true);
      const matched = attributes.find((attribute) => attribute._id === created!._id);
      expect(matched?.key).toBe(created.key);
      expect(matched?.displayName).toBe(created.displayName);
    } finally {
      await cleanupAttribute(session, created);
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05337: GET /attributes/default-attributes returns default inbox attributes for the QA user @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is GET /inbox/attributes/default-attributes instead of the unprefixed route in the manual table.',
    });

    const session = await newQaSession();

    try {
      const attributes = await listAttributes(session, DEFAULT_ATTRIBUTES_PATH);

      expect(attributes.length).toBeGreaterThan(0);
      expect(attributes[0]).toMatchObject({
        _id: expect.any(String),
        key: expect.any(String),
        displayName: expect.any(String),
      });
    } finally {
      await session.ctx.dispose();
    }
  });
});
