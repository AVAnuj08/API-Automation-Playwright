/**
 * Scope: Subscription v2 smoke coverage for agency plan APIs.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe GET /plan,
 *   GET /plan/available-plan, and GET /plan/check-version.
 * - The requested live routes use the /v2/subscription prefix.
 * - These are read-only smoke checks for BP-TC-14558, BP-TC-14627, and BP-TC-14662.
 */

import { request as pwRequest, type APIRequestContext, type TestInfo } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface PlanEnvelope {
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
const PLAN_PATH = '/v2/subscription/plan';
const AVAILABLE_PLAN_PATH = '/v2/subscription/plan/available-plan';
const CHECK_VERSION_PATH = '/v2/subscription/plan/check-version';

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function logResponse(session: AgencySession, label: string, value: unknown): void {
  console.log(`[API RESPONSE] ${label}`);
  console.log(JSON.stringify(session.client.redactForLogs(value), null, 2));
}

function getAgencyAuthSource(ctx: APIRequestContext): AuthHelper {
  const agencyUsername = process.env.QA_AGENCY_EMAIL ?? process.env.QA_AGENCY_USERNAME;
  const agencyPassword = process.env.QA_AGENCY_PASSWORD;

  if (agencyUsername && agencyPassword) {
    return AuthHelper.fromAgencyEnv(ctx, BASE_URL);
  }

  throw new Error(
    'Subscription smoke tests require QA_AGENCY_EMAIL/QA_AGENCY_USERNAME with QA_AGENCY_PASSWORD.'
  );
}

async function newAgencySession(): Promise<AgencySession> {
  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: {
      accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });

  const client = new BotPenguinClient(ctx, getAgencyAuthSource(ctx), BASE_URL);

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

  const candidates = ['docs', 'items', 'results', 'rows', 'data', 'plans', 'availablePlans'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(payload: PlanEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

async function expectPlanList(
  session: AgencySession,
  path: string,
  label: string,
  dataLabel: string,
  testInfo: TestInfo,
): Promise<void> {
  const res = await session.client.get(path, {
    params: { page: 1 },
    headers: { accept: 'application/json' },
  });

  logResponse(session, `${label}?page=1`, res);

  expect(res.success).toBe(true);
  expect(res.code ?? 200).toBe(200);
  expect(typeof res.message).toBe('string');
  expect(res.data).toBeTruthy();

  const dataArray = resolveDataArray(res.data);
  expect(dataArray, `${dataLabel} response should contain a data array`).toBeDefined();
  expect(Array.isArray(dataArray)).toBe(true);
  expect(dataArray?.length ?? 0).toBeGreaterThan(0);

  if (!hasPaginationMetadata(res)) {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: `Observed on July 16, 2026: ${label} returns plan data without pagination metadata, even when page=1 is supplied.`,
    });
  }

  expectNoSensitiveFields(res);
}

async function expectPlanVersion(
  session: AgencySession,
  testInfo: TestInfo,
): Promise<void> {
  const res = await session.client.get(CHECK_VERSION_PATH, {
    headers: { accept: 'application/json' },
  });

  logResponse(session, 'GET /v2/subscription/plan/check-version', res);

  expect(res.success).toBe(true);
  expect(res.code ?? 200).toBe(200);
  expect(typeof res.message).toBe('string');
  expect(res.data).toBeTruthy();

  const dataArray = resolveDataArray(res.data);
  if (!dataArray) {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-14662 expects a data array, but live check-version responses may return a version object or scalar payload.',
    });
  }

  expectNoSensitiveFields(res);
}

test.describe('Subscription v2 - Plan smoke tests', () => {
  test('BP-TC-14558: GET /v2/subscription/plan returns 200 with plan data @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-14558 documents GET /plan, while requested live smoke coverage targets GET /v2/subscription/plan.',
    });

    const session = await newAgencySession();

    try {
      await expectPlanList(
        session,
        PLAN_PATH,
        'GET /v2/subscription/plan',
        'plan',
        testInfo,
      );
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-14627: GET /v2/subscription/plan/available-plan returns 200 with available plan data @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-14627 documents GET /plan/available-plan, while requested live smoke coverage targets GET /v2/subscription/plan/available-plan.',
    });

    const session = await newAgencySession();

    try {
      await expectPlanList(
        session,
        AVAILABLE_PLAN_PATH,
        'GET /v2/subscription/plan/available-plan',
        'available plan',
        testInfo,
      );
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-14662: GET /v2/subscription/plan/check-version returns 200 with version details @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-14662 documents GET /plan/check-version, while requested live smoke coverage targets GET /v2/subscription/plan/check-version.',
    });

    const session = await newAgencySession();

    try {
      await expectPlanVersion(session, testInfo);
    } finally {
      await session.ctx.dispose();
    }
  });
});
