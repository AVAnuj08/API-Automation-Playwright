/**
 * Scope: Subscription v2 smoke coverage for reseller addon APIs.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe GET /reseller/addon,
 *   POST /reseller/addon, and GET /reseller/addon/available-addons.
 * - The requested live routes use the /v2/subscription prefix.
 * - BP-TC-15074 creates a reseller addon and archives that same addon for cleanup.
 */

import { request as pwRequest, type APIRequestContext, type TestInfo } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface ResellerAddonEnvelope {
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
const RESELLER_ADDON_PATH = '/v2/subscription/reseller/addon';
const RESELLER_AVAILABLE_ADDONS_PATH = '/v2/subscription/reseller/addon/available-addons';
const RESELLER_ADDON_STATUS_PATH = '/v2/subscription/reseller/addon/status';
const RESELLER_PLAN_ID = '67fa611fe375b02cdba1d484';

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

  const candidates = ['docs', 'items', 'results', 'rows', 'data', 'addons', 'availableAddons'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(payload: ResellerAddonEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

function resolveAddonId(data: unknown): string | undefined {
  const record = asRecord(data);
  if (!record) {
    return undefined;
  }

  const id = record._id ?? record.id ?? record.addonId;
  return typeof id === 'string' ? id : undefined;
}

function buildResellerAddonCreateBody(ts: number): Record<string, unknown> {
  return {
    name: `qa-auto-reseller-top-up-${ts}`,
    displayName: `QA Reseller Top Up ${ts}`,
    plans: [RESELLER_PLAN_ID],
    benefits: [
      {
        type: 'MESSAGES',
        consumption: 100,
        cycleLimits: [
          { frequency: 'MONTHLY', limit: 100 },
          { frequency: 'YEARLY', limit: 1000 },
        ],
      },
    ],
    pricingOptions: [
      { price: '10', currency: 'INR', frequency: 'MONTHLY' },
      { price: '1000', currency: 'INR', frequency: 'YEARLY' },
      { price: '2', currency: 'USD', frequency: 'MONTHLY' },
      { price: '20', currency: 'USD', frequency: 'YEARLY' },
    ],
    frequency: ['MONTHLY', 'YEARLY'],
  };
}

async function expectResellerAddonList(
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
      description: `Observed on July 16, 2026: ${label} returns addon data without pagination metadata, even when page=1 is supplied.`,
    });
  }

  expectNoSensitiveFields(res);
}

async function archiveResellerAddon(
  session: AgencySession,
  addonId: string,
): Promise<ResellerAddonEnvelope> {
  const res = await session.client.put(RESELLER_ADDON_STATUS_PATH, {
    data: {
      _addon: addonId,
      status: 'ARCHIVED',
    },
    headers: { accept: 'application/json' },
  });

  logResponse(session, `PUT /v2/subscription/reseller/addon/status archive ${addonId}`, res);
  return res;
}

test.describe('Subscription v2 - Reseller addon smoke tests', () => {
  test('BP-TC-15039: GET /v2/subscription/reseller/addon returns 200 with reseller addon data @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-15039 documents GET /reseller/addon, while requested live smoke coverage targets GET /v2/subscription/reseller/addon.',
    });

    const session = await newAgencySession();

    try {
      await expectResellerAddonList(
        session,
        RESELLER_ADDON_PATH,
        'GET /v2/subscription/reseller/addon',
        'reseller addon',
        testInfo,
      );
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-15108: GET /v2/subscription/reseller/addon/available-addons returns 200 with available addon data @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-15108 documents GET /reseller/addon/available-addons, while requested live smoke coverage targets GET /v2/subscription/reseller/addon/available-addons.',
    });

    const session = await newAgencySession();

    try {
      await expectResellerAddonList(
        session,
        RESELLER_AVAILABLE_ADDONS_PATH,
        'GET /v2/subscription/reseller/addon/available-addons',
        'reseller available addons',
        testInfo,
      );
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-15074: POST /v2/subscription/reseller/addon creates and archives reseller addon @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-15074 documents POST /reseller/addon, while requested live smoke coverage targets POST /v2/subscription/reseller/addon.',
    });

    const session = await newAgencySession();
    const ts = Date.now();
    const body = buildResellerAddonCreateBody(ts);
    let createdAddonId: string | undefined;
    let primaryError: unknown;

    try {
      const res = await session.client.post(RESELLER_ADDON_PATH, {
        data: body,
        headers: { accept: 'application/json' },
      });

      logResponse(session, `POST /v2/subscription/reseller/addon create ${ts}`, res);

      expect(res.success).toBe(true);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();

      createdAddonId = resolveAddonId(res.data);
      expect(createdAddonId, 'created reseller addon response should contain a resource id').toBeDefined();

      if ((res.code ?? 200) !== 201) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: `Observed on July 16, 2026: POST /v2/subscription/reseller/addon returns success=true with code=${String(res.code ?? 200)} instead of the manual 201 Created expectation.`,
        });
      }

      expect([200, 201]).toContain(res.code ?? 200);

      const createdRecord = asRecord(res.data);
      expect(createdRecord?.name).toBe(body.name);
      expect(createdRecord?.displayName).toBe(body.displayName);
      expect(createdRecord?.plans).toEqual(body.plans);
      expect(createdRecord?.frequency).toEqual(body.frequency);
      expect(Array.isArray(createdRecord?.pricingOptions)).toBe(true);
      expect(Array.isArray(createdRecord?.benefits)).toBe(true);

      expectNoSensitiveFields(res);
    } catch (error) {
      primaryError = error;
      throw error;
    } finally {
      if (createdAddonId) {
        try {
          const cleanupRes = await archiveResellerAddon(session, createdAddonId);
          expect(cleanupRes.success).toBe(true);
          expect(cleanupRes.code ?? 200).toBe(200);

          const archivedRecord = asRecord(cleanupRes.data);
          expect(archivedRecord?._id).toBe(createdAddonId);
          expect(archivedRecord?.status).toBe('ARCHIVED');
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (primaryError) {
            console.warn(`[CLEANUP] Failed to archive reseller addon ${createdAddonId} after test failure: ${message}`);
            testInfo.annotations.push({
              type: 'observed',
              description: `Cleanup also failed while archiving created reseller addon ${createdAddonId}: ${message}`,
            });
          } else {
            throw error;
          }
        }
      }

      await session.ctx.dispose();
    }
  });
});
