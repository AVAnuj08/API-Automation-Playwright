/**
 * Scope: Help-center smoke coverage for collection list/create/status APIs.
 * Spec source:
 * - docs/test-cases/help-center-service_test_cases.md
 *   - BP-TC-04755 (POST /collection)
 *   - BP-TC-04824 (PUT /collection/status/{id})
 *   - BP-TC-04891 (GET /collection)
 * - docs/api-documentation/api-endpoints.md
 *   - API-0138, API-0140, API-0142
 *
 * Notes:
 * - The manual docs list help-center routes without the service mount.
 * - The requested live routes use the /help-center prefix.
 * - Destructive create tests clean up with status=DELETED in finally.
 * - Destructive status tests create their own collection setup, then test status deletion.
 */

import { request as pwRequest, type APIRequestContext, type TestInfo } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

type CollectionType = 'HOME_PAGE' | 'SETUP_WIZARD' | 'HELP_DOCUMENTATION' | 'UPDATES' | 'SOCIAL_MEDIA_LINKS';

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
const COLLECTION_PATH = '/help-center/collection';
const COLLECTION_STATUS_PATH = '/help-center/collection/status';
const COLLECTION_TYPES: CollectionType[] = [
  'HOME_PAGE',
  'SETUP_WIZARD',
  'HELP_DOCUMENTATION',
  'UPDATES',
  'SOCIAL_MEDIA_LINKS',
];

const ICON_URLS: Record<CollectionType, string> = {
  HOME_PAGE: 'https://common-internal.s3.ap-south-1.amazonaws.com/uploads/1785156053772_bplogo.png',
  SETUP_WIZARD: 'https://common-internal.s3.ap-south-1.amazonaws.com/uploads/1785156191855_bplogo.png',
  HELP_DOCUMENTATION: 'https://common-internal.s3.ap-south-1.amazonaws.com/uploads/1785156262211_bplogo.png',
  UPDATES: 'https://common-internal.s3.ap-south-1.amazonaws.com/uploads/1785156467509_bplogo.png',
  SOCIAL_MEDIA_LINKS: 'https://common-internal.s3.ap-south-1.amazonaws.com/uploads/1785158543712_unnamed.png',
};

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

  for (const key of ['docs', 'items', 'results', 'rows', 'data', 'collections']) {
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

function resolveCollectionId(data: unknown): string | undefined {
  const record = asRecord(data);
  if (!record) {
    return undefined;
  }

  const directId = record._id ?? record.id ?? record.collectionId;
  if (typeof directId === 'string' && directId.length > 0) {
    return directId;
  }

  for (const key of ['collection', 'data', 'result', 'item']) {
    const nestedId = resolveCollectionId(record[key]);
    if (nestedId) {
      return nestedId;
    }
  }

  return undefined;
}

function collectionTitle(type: CollectionType, ts: number): string {
  const label = type.toLowerCase().replace(/_/g, '-');
  return `qa-auto-${label}-${ts}`;
}

function buildCollectionBody(type: CollectionType, ts: number): Record<string, unknown> {
  const base = {
    title: collectionTitle(type, ts),
    description: `QA automation collection for ${type}`,
    icon: ICON_URLS[type],
    type,
  };

  switch (type) {
    case 'HOME_PAGE':
      return {
        ...base,
        showCoverImage: true,
      };
    case 'SETUP_WIZARD':
      return {
        ...base,
        openInNewTab: false,
      };
    case 'HELP_DOCUMENTATION':
      return {
        ...base,
        openInNewTab: true,
        showCoverImage: true,
      };
    case 'UPDATES':
    case 'SOCIAL_MEDIA_LINKS':
      return {
        ...base,
        button: {
          title: 'Click Me',
          link: 'https://www.google.com/',
        },
      };
  }
}

async function expectCollectionList(
  session: AgencySession,
  type: CollectionType,
  testInfo: TestInfo,
): Promise<void> {
  const res = await session.client.get(COLLECTION_PATH, {
    params: { type },
    headers: { accept: 'application/json' },
  });

  session.client.debugResponse(`GET /help-center/collection?type=${type}`, res);

  expect(res.success).toBe(true);
  expect(res.code ?? 200).toBe(200);
  expect(typeof res.message).toBe('string');
  expect(res.data).not.toBeUndefined();

  const dataArray = resolveDataArray(res.data);
  if (!dataArray) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Observed on July 27, 2026: GET /help-center/collection?type=${type} returned a successful envelope without an obvious nested collection array.`,
    });
  } else {
    expect(Array.isArray(dataArray)).toBe(true);
  }

  if (!hasPaginationMetadata(res)) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Observed on July 27, 2026: GET /help-center/collection?type=${type} did not include obvious pagination metadata in data/meta.`,
    });
  }

  expectNoSensitiveFields(res);
}

async function deleteCollection(
  session: AgencySession,
  collectionId: string,
): Promise<HelpCenterEnvelope> {
  const res = await session.client.put(`${COLLECTION_STATUS_PATH}/${collectionId}`, {
    data: { status: 'DELETED' },
    headers: { accept: 'application/json' },
  });

  session.client.debugResponse(`PUT /help-center/collection/status/${collectionId}`, res);
  return res;
}

async function expectDeletedCollection(
  res: HelpCenterEnvelope,
  collectionId: string,
): Promise<void> {
  expect(res.success).toBe(true);
  expect(res.code ?? 200).toBe(200);

  const deletedRecord = asRecord(res.data);
  if (deletedRecord?._id !== undefined) {
    expect(deletedRecord._id).toBe(collectionId);
  }
  if (deletedRecord?.status !== undefined) {
    expect(deletedRecord.status).toBe('DELETED');
  }

  expectNoSensitiveFields(res);
}

async function createCollection(
  session: AgencySession,
  type: CollectionType,
): Promise<string> {
  const ts = Date.now();
  const body = buildCollectionBody(type, ts);

  const res = await session.client.post(COLLECTION_PATH, {
    data: body,
    headers: { accept: 'application/json' },
  });

  session.client.debugResponse(`POST /help-center/collection create ${type}`, res);

  expect(res.success).toBe(true);
  expect([200, 201]).toContain(res.code ?? 200);
  expect(typeof res.message).toBe('string');
  expect(res.data).toBeTruthy();

  const createdCollectionId = resolveCollectionId(res.data);
  expect(createdCollectionId, 'created collection response should contain a resource id').toBeDefined();

  const createdRecord = asRecord(res.data);
  if (createdRecord?.title !== undefined) {
    expect(createdRecord.title).toBe(body.title);
  }
  if (createdRecord?.type !== undefined) {
    expect(createdRecord.type).toBe(type);
  }

  expectNoSensitiveFields(res);

  return createdCollectionId!;
}

async function cleanupCollection(
  session: AgencySession,
  collectionId: string | undefined,
  testInfo: TestInfo,
): Promise<void> {
  if (!collectionId) {
    return;
  }

  try {
    await deleteCollection(session, collectionId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[CLEANUP] Failed to delete help-center collection ${collectionId}: ${message}`);
    testInfo.annotations.push({
      type: 'observed',
      description: `Cleanup failed while deleting help-center collection ${collectionId}: ${message}`,
    });
  }
}

async function expectCollectionCreate(
  session: AgencySession,
  type: CollectionType,
  testInfo: TestInfo,
): Promise<void> {
  let createdCollectionId: string | undefined;

  try {
    createdCollectionId = await createCollection(session, type);
  } finally {
    await cleanupCollection(session, createdCollectionId, testInfo);
  }
}

async function expectCollectionStatusDelete(
  session: AgencySession,
  type: CollectionType,
  testInfo: TestInfo,
): Promise<void> {
  let createdCollectionId: string | undefined;

  try {
    createdCollectionId = await createCollection(session, type);
    const deleteRes = await deleteCollection(session, createdCollectionId);
    await expectDeletedCollection(deleteRes, createdCollectionId);
    createdCollectionId = undefined;
  } finally {
    await cleanupCollection(session, createdCollectionId, testInfo);
  }
}

function addCollectionSpecDrift(testInfo: TestInfo, manualCase: string, liveRoute: string): void {
  testInfo.annotations.push({
    type: 'spec-drift',
    description: `Manual case ${manualCase} documents ${liveRoute.replace('/help-center', '')}, while requested live smoke coverage targets ${liveRoute}.`,
  });
}

function addCollectionMutationObservation(testInfo: TestInfo, type: CollectionType, action: string): void {
  testInfo.annotations.push({
    type: 'observed',
    description: `This destructive smoke test ${action} one ${type} collection.`,
  });
}

test.describe.configure({ mode: 'serial' });

test.describe('Help Center - Collection smoke tests', () => {
  for (const type of COLLECTION_TYPES) {
    test(`BP-TC-04891: GET /help-center/collection returns ${type} collections for an agency token @smoke @functional`, async ({ }, testInfo) => {
      skipWhenMissingAgencyAuth();
      addCollectionSpecDrift(testInfo, 'BP-TC-04891', 'GET /help-center/collection');

      const session = await newAgencySession();

      try {
        await expectCollectionList(session, type, testInfo);
      } finally {
        await session.ctx.dispose();
      }
    });
  }

  for (const type of COLLECTION_TYPES) {
    test(`BP-TC-04755: POST /help-center/collection creates ${type} collection @smoke @functional @destructive`, async ({ }, testInfo) => {
      skipWhenMissingAgencyAuth();
      addCollectionSpecDrift(testInfo, 'BP-TC-04755', 'POST /help-center/collection');
      addCollectionMutationObservation(testInfo, type, 'creates');

      const session = await newAgencySession();

      try {
        await expectCollectionCreate(session, type, testInfo);
      } finally {
        await session.ctx.dispose();
      }
    });
  }

  for (const type of COLLECTION_TYPES) {
    test(`BP-TC-04824: PUT /help-center/collection/status/{id} deletes ${type} collection @smoke @functional @destructive`, async ({ }, testInfo) => {
      skipWhenMissingAgencyAuth();
      addCollectionSpecDrift(testInfo, 'BP-TC-04824', 'PUT /help-center/collection/status/{id}');
      addCollectionMutationObservation(testInfo, type, 'sets status=DELETED on');

      const session = await newAgencySession();

      try {
        await expectCollectionStatusDelete(session, type, testInfo);
      } finally {
        await session.ctx.dispose();
      }
    });
  }
});
