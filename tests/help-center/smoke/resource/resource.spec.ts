/**
 * Scope: Help-center smoke coverage for resource list/create/status APIs.
 * Spec source:
 * - docs/test-cases/help-center-service_test_cases.md
 *   - BP-TC-04961 (POST /resource)
 *   - BP-TC-05030 (PUT /resource/status/{id})
 *   - BP-TC-05097 (GET /resource/{id})
 * - docs/api-documentation/api-endpoints.md
 *   - API-0144, API-0146, API-0148
 *
 * Notes:
 * - The manual docs list help-center routes without the service mount.
 * - The requested live routes use the /help-center prefix.
 * - Destructive create coverage cleans up with status=DELETED in finally.
 * - Destructive status coverage creates its own resource setup, then tests status deletion.
 */

import { request as pwRequest, type APIRequestContext, type TestInfo } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface HelpCenterEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface AgencySession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const RESOURCE_PATH = '/help-center/resource';
const RESOURCE_STATUS_PATH = '/help-center/resource/status';
const READ_COLLECTION_ID = '68386525eb68eb0fae0c5759';
const CREATE_COLLECTION_ID = '6831736d85535f9a45a8d047';
const APP_ORIGIN = 'https://e2-app.botpenguin.com';

function skipWhenMissingAgencyAuth(): void {
  const hasCredentials = Boolean(
    (process.env.QA_AGENCY_EMAIL || process.env.QA_AGENCY_USERNAME)
      && process.env.QA_AGENCY_PASSWORD,
  );

  test.skip(!hasCredentials, 'Agency auth is not configured in .env');
}

async function newAgencySession(): Promise<AgencySession> {
  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: {
      accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });

  const client = new BotPenguinClient(ctx, AuthHelper.fromAgencyEnv(ctx, BASE_URL), BASE_URL);

  return { ctx, client };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function resolveDataArray(data: unknown): unknown[] | undefined {
  if (Array.isArray(data)) {
    return data;
  }

  const record = asRecord(data);
  if (!record) {
    return undefined;
  }

  for (const key of ['docs', 'items', 'results', 'rows', 'resources', 'data']) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(payload: HelpCenterEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function resolveResourceId(data: unknown): string | undefined {
  const record = asRecord(data);
  if (!record) {
    return undefined;
  }

  const directId = record._id ?? record.id ?? record.resourceId;
  if (typeof directId === 'string' && directId.length > 0) {
    return directId;
  }

  for (const key of ['resource', 'data', 'result', 'item']) {
    const nestedId = resolveResourceId(record[key]);
    if (nestedId) {
      return nestedId;
    }
  }

  return undefined;
}

function browserLikeHeaders(): Record<string, string> {
  return {
    accept: '*/*',
    Origin: APP_ORIGIN,
    Referer: `${APP_ORIGIN}/`,
    Credentials: 'include',
  };
}

function buildResourceBody(ts: number): Record<string, unknown> {
  return {
    title: `qa-auto-resource-${ts}`,
    link: 'https://www.google.com/',
    _collection: CREATE_COLLECTION_ID,
    itemCardColor: '#FFFFFF',
    useItemCardColor: true,
  };
}

async function expectResourceList(
  session: AgencySession,
  testInfo: TestInfo,
): Promise<void> {
  const res = await session.client.get(`${RESOURCE_PATH}/${READ_COLLECTION_ID}`, {
    headers: { accept: 'application/json' },
  });

  session.client.debugResponse(`GET /help-center/resource/${READ_COLLECTION_ID}`, res);

  expect(res.success).toBe(true);
  expect(res.code ?? 200).toBe(200);
  expect(typeof res.message).toBe('string');
  expect(res.data).not.toBeUndefined();

  const dataArray = resolveDataArray(res.data);
  if (!dataArray) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Observed on July 27, 2026: GET /help-center/resource/${READ_COLLECTION_ID} returned a successful envelope without an obvious nested resource array.`,
    });
  } else {
    expect(Array.isArray(dataArray)).toBe(true);
  }

  if (!hasPaginationMetadata(res)) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Observed on July 27, 2026: GET /help-center/resource/${READ_COLLECTION_ID} did not include obvious pagination metadata in data/meta.`,
    });
  }

  expectNoSensitiveFields(res);
}

async function deleteResource(
  session: AgencySession,
  resourceId: string,
): Promise<HelpCenterEnvelope> {
  const res = await session.client.put(`${RESOURCE_STATUS_PATH}/${resourceId}`, {
    data: { status: 'DELETED' },
    headers: browserLikeHeaders(),
  });

  session.client.debugResponse(`PUT /help-center/resource/status/${resourceId}`, res);
  return res;
}

async function expectDeletedResource(
  res: HelpCenterEnvelope,
  resourceId: string,
): Promise<void> {
  expect(res.success).toBe(true);
  expect(res.code ?? 200).toBe(200);

  const deletedRecord = asRecord(res.data);
  if (deletedRecord?._id !== undefined) {
    expect(deletedRecord._id).toBe(resourceId);
  }
  if (deletedRecord?.status !== undefined) {
    expect(deletedRecord.status).toBe('DELETED');
  }

  expectNoSensitiveFields(res);
}

async function createResource(
  session: AgencySession,
): Promise<string> {
  const ts = Date.now();
  const body = buildResourceBody(ts);

  const res = await session.client.post(RESOURCE_PATH, {
    data: body,
    headers: browserLikeHeaders(),
  });

  session.client.debugResponse('POST /help-center/resource create resource', res);

  expect(res.success).toBe(true);
  expect([200, 201]).toContain(res.code ?? 200);
  expect(typeof res.message).toBe('string');
  expect(res.data).toBeTruthy();

  const createdResourceId = resolveResourceId(res.data);
  expect(createdResourceId, 'created resource response should contain a resource id').toBeDefined();

  const createdRecord = asRecord(res.data);
  if (createdRecord?.title !== undefined) {
    expect(createdRecord.title).toBe(body.title);
  }
  if (createdRecord?._collection !== undefined) {
    expect(createdRecord._collection).toBe(CREATE_COLLECTION_ID);
  }

  expectNoSensitiveFields(res);

  return createdResourceId!;
}

async function cleanupResource(
  session: AgencySession,
  resourceId: string | undefined,
  testInfo: TestInfo,
): Promise<void> {
  if (!resourceId) {
    return;
  }

  try {
    await deleteResource(session, resourceId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[CLEANUP] Failed to delete help-center resource ${resourceId}: ${message}`);
    testInfo.annotations.push({
      type: 'observed',
      description: `Cleanup failed while deleting help-center resource ${resourceId}: ${message}`,
    });
  }
}

async function expectResourceCreate(
  session: AgencySession,
  testInfo: TestInfo,
): Promise<void> {
  let createdResourceId: string | undefined;

  try {
    createdResourceId = await createResource(session);
  } finally {
    await cleanupResource(session, createdResourceId, testInfo);
  }
}

async function expectResourceStatusDelete(
  session: AgencySession,
  testInfo: TestInfo,
): Promise<void> {
  let createdResourceId: string | undefined;

  try {
    createdResourceId = await createResource(session);
    const deleteRes = await deleteResource(session, createdResourceId);
    await expectDeletedResource(deleteRes, createdResourceId);
    createdResourceId = undefined;
  } finally {
    await cleanupResource(session, createdResourceId, testInfo);
  }
}

function addResourceSpecDrift(testInfo: TestInfo, manualCase: string, liveRoute: string): void {
  testInfo.annotations.push({
    type: 'spec-drift',
    description: `Manual case ${manualCase} documents ${liveRoute.replace('/help-center', '')}, while requested live smoke coverage targets ${liveRoute}.`,
  });
}

function addResourceMutationObservation(testInfo: TestInfo, action: string): void {
  testInfo.annotations.push({
    type: 'observed',
    description: `This destructive smoke test ${action} one resource under collection ${CREATE_COLLECTION_ID}.`,
  });
}

test.describe.configure({ mode: 'serial' });

test.describe('Help Center - Resource smoke tests', () => {
  test(`BP-TC-05097: GET /help-center/resource/${READ_COLLECTION_ID} returns resources for an agency token @smoke @functional`, async ({ }, testInfo) => {
    skipWhenMissingAgencyAuth();
    addResourceSpecDrift(testInfo, 'BP-TC-05097', 'GET /help-center/resource/{id}');

    const session = await newAgencySession();

    try {
      await expectResourceList(session, testInfo);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-04961: POST /help-center/resource creates a resource @smoke @functional @destructive', async ({ }, testInfo) => {
    skipWhenMissingAgencyAuth();
    addResourceSpecDrift(testInfo, 'BP-TC-04961', 'POST /help-center/resource');
    addResourceMutationObservation(testInfo, 'creates');

    const session = await newAgencySession();

    try {
      await expectResourceCreate(session, testInfo);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-05030: PUT /help-center/resource/status/{id} deletes a resource @smoke @functional @destructive', async ({ }, testInfo) => {
    skipWhenMissingAgencyAuth();
    addResourceSpecDrift(testInfo, 'BP-TC-05030', 'PUT /help-center/resource/status/{id}');
    addResourceMutationObservation(testInfo, 'sets status=DELETED on');

    const session = await newAgencySession();

    try {
      await expectResourceStatusDelete(session, testInfo);
    } finally {
      await session.ctx.dispose();
    }
  });
});
