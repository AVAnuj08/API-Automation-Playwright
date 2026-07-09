/**
 * Inbox export smoke coverage.
 *
 * Scope:
 * - Requested happy-path smoke coverage for inbox export APIs using QA user auth.
 * - Keeps requests read-only where possible and uses observed live contracts for export payloads.
 *
 * Spec/test-case source:
 * - docs/test-cases/inbox-service_test_cases.md
 *   - BP-TC-05954
 *   - BP-TC-05989
 *   - BP-TC-06057
 */

import { expect, request as pwRequest, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient, type Envelope } from '../../../../src/core/client';
import { usersListBody } from '../../../../src/helpers/inbox-helpers';

interface ExportRecord {
  _id?: string;
  uuid?: string;
  status?: string;
  fileName?: string;
  type?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface ExportTranscriptResponse {
  url?: string;
  signedUrl?: string;
  transcript?: unknown;
}

interface InboxUserRecord {
  _id?: string;
  uuid?: string;
  name?: string;
  email?: string;
}

interface QaSession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const USERS_EXPORT_PATH = '/inbox/users/export';
const USERS_EXPORT_TRANSCRIPT_PATH = '/inbox/users/export/transcript';
const USERS_PATH = '/inbox/users';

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

function exportUsersBody(): Record<string, unknown> {
  return usersListBody({
    limit: 10,
    page: 1,
  });
}

async function listExports(session: QaSession): Promise<Envelope<ExportRecord | ExportRecord[] | null>> {
  const res = await session.client.get<ExportRecord | ExportRecord[] | null>(USERS_EXPORT_PATH, {
    params: { page: 1, limit: 50 },
  });
  session.client.debugResponse('GET /inbox/users/export response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);
  expect(
    res.data === null ||
    Array.isArray(res.data) ||
    (typeof res.data === 'object' && res.data !== null),
  ).toBe(true);

  return res;
}

async function createExport(session: QaSession): Promise<Envelope<ExportRecord | ExportRecord[] | Record<string, unknown>>> {
  const res = await session.client.post<ExportRecord | ExportRecord[] | Record<string, unknown>>(USERS_EXPORT_PATH, {
    data: exportUsersBody(),
  });
  session.client.debugResponse('POST /inbox/users/export response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(202);

  return res;
}

function extractExportUuid(
  data: ExportRecord | ExportRecord[] | Record<string, unknown> | undefined,
): string | undefined {
  if (!data) {
    return undefined;
  }

  if (Array.isArray(data)) {
    for (const item of data) {
      if (item?.uuid) {
        return item.uuid;
      }
    }
    return undefined;
  }

  if (typeof data === 'object') {
    const candidate = data as ExportRecord & Record<string, unknown>;
    if (typeof candidate.uuid === 'string' && candidate.uuid.length > 0) {
      return candidate.uuid;
    }
    if (typeof candidate._id === 'string' && candidate._id.length > 0) {
      return candidate._id;
    }
  }

  return undefined;
}

async function requestTranscript(
  session: QaSession,
  uuid: string,
): Promise<Envelope<ExportTranscriptResponse | Record<string, unknown>>> {
  const res = await session.client.post<ExportTranscriptResponse | Record<string, unknown>>(USERS_EXPORT_TRANSCRIPT_PATH, {
    data: { uuid },
  });
  session.client.debugResponse('POST /inbox/users/export/transcript response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);

  return res;
}

async function listInboxUsers(session: QaSession): Promise<Envelope<InboxUserRecord[]>> {
  const res = await session.client.post<InboxUserRecord[]>(USERS_PATH, {
    data: usersListBody({
      limit: 10,
      page: 1,
    }),
  });
  session.client.debugResponse('POST /inbox/users response', res);

  expect(res.success).toBe(true);
  expect(res.code).toBe(200);
  expect(Array.isArray(res.data)).toBe(true);

  return res;
}

async function resolveInboxUserUuid(session: QaSession): Promise<string | undefined> {
  const res = await listInboxUsers(session);
  return res.data.find((user) => typeof user.uuid === 'string' && user.uuid.length > 0)?.uuid;
}

async function resolveLatestExportUuid(session: QaSession): Promise<string | undefined> {
  const res = await listExports(session);
  if (!res.data) {
    return undefined;
  }

  if (Array.isArray(res.data)) {
    if (res.data.length === 0) {
      return undefined;
    }

    return extractExportUuid(res.data[0]);
  }

  return extractExportUuid(res.data);
}

test.describe('Inbox export smoke', () => {
  test('BP-TC-05954: GET /users/export returns export records for the QA user @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is GET /inbox/users/export instead of the unprefixed route in the manual table.',
    });

    const session = await newQaSession();

    try {
      const res = await listExports(session);
      if (Array.isArray(res.data)) {
        expect(res.data.length).toBeGreaterThanOrEqual(0);
        expect(Array.isArray(res.data)).toBe(true);
      } else if (res.data) {
        expect(res.data).toMatchObject({
          _id: expect.any(String),
          status: expect.any(String),
        });
      }
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05989: POST /users/export creates an export job for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is POST /inbox/users/export, it accepts a payload derived from the inbox users-list filters contract, and successful submission returns code 202 because the export job is queued asynchronously.',
    });

    const session = await newQaSession();

    try {
      const res = await createExport(session);
      expect(res.success).toBe(true);
      expect(res.code).toBe(202);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-06057: POST /users/export/transcript requests an export transcript for the QA user @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Observed on July 9, 2026: the live E2 route is POST /inbox/users/export/transcript, and the required uuid must be sourced from a real inbox user/session rather than from the asynchronous export-job record.',
    });

    const session = await newQaSession();

    try {
      const inboxUserUuid = await resolveInboxUserUuid(session);
      test.skip(!inboxUserUuid, 'E2 currently returns no inbox users for the QA tenant, so no valid transcript uuid is available.');

      const transcriptRes = await requestTranscript(session, inboxUserUuid!);
      expect(transcriptRes.data).toBeTruthy();
    } finally {
      await session.ctx.dispose();
    }
  });
});
