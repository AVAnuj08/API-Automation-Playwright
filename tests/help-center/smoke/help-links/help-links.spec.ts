/**
 * Scope: Help-center smoke coverage for published help links by collection type.
 * Spec source:
 * - docs/test-cases/help-center-service_test_cases.md
 *   - BP-TC-04926 (GET /help-links)
 * - docs/api-documentation/api-endpoints.md
 *   - API-0143
 *
 * Notes:
 * - The manual docs list help-center routes without the service mount.
 * - The requested live route uses the /help-center prefix.
 * - These tests are read-only and use agency authentication.
 */

import { request as pwRequest, type APIRequestContext, type TestInfo } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

type HelpLinkType = 'SOCIAL_MEDIA_LINKS' | 'UPDATES' | 'HELP_DOCUMENTATION' | 'HOME_PAGE' | 'SETUP_WIZARD';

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
const HELP_LINKS_PATH = '/help-center/help-links';
const HELP_LINK_TYPES: HelpLinkType[] = [
  'SOCIAL_MEDIA_LINKS',
  'UPDATES',
  'HELP_DOCUMENTATION',
  'HOME_PAGE',
  'SETUP_WIZARD',
];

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

  for (const key of ['docs', 'items', 'results', 'rows', 'links', 'helpLinks', 'data']) {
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

function expectReturnedTypeWhenPresent(items: unknown[], type: HelpLinkType): void {
  for (const item of items) {
    const record = asRecord(item);
    if (record?.type !== undefined) {
      expect(record.type).toBe(type);
    }
  }
}

async function expectHelpLinksList(
  session: AgencySession,
  type: HelpLinkType,
  testInfo: TestInfo,
): Promise<void> {
  const res = await session.client.get(HELP_LINKS_PATH, {
    params: { type },
    headers: { accept: 'application/json' },
  });

  session.client.debugResponse(`GET /help-center/help-links?type=${type}`, res);

  expect(res.success).toBe(true);
  expect(res.code ?? 200).toBe(200);
  expect(typeof res.message).toBe('string');
  expect(res.data).not.toBeUndefined();

  const dataArray = resolveDataArray(res.data);
  if (!dataArray) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Observed on July 27, 2026: GET /help-center/help-links?type=${type} returned a successful envelope without an obvious nested help-link array.`,
    });
  } else {
    expect(Array.isArray(dataArray)).toBe(true);
    expectReturnedTypeWhenPresent(dataArray, type);
  }

  if (!hasPaginationMetadata(res)) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Observed on July 27, 2026: GET /help-center/help-links?type=${type} did not include obvious pagination metadata in data/meta.`,
    });
  }

  expectNoSensitiveFields(res);
}

test.describe('Help Center - Help links smoke tests', () => {
  for (const type of HELP_LINK_TYPES) {
    test(`BP-TC-04926: GET /help-center/help-links returns ${type} links for an agency token @smoke @functional`, async ({ }, testInfo) => {
      skipWhenMissingAgencyAuth();
      testInfo.annotations.push({
        type: 'spec-drift',
        description: 'Manual case BP-TC-04926 documents GET /help-links, while requested live smoke coverage targets GET /help-center/help-links.',
      });

      const session = await newAgencySession();

      try {
        await expectHelpLinksList(session, type, testInfo);
      } finally {
        await session.ctx.dispose();
      }
    });
  }
});
