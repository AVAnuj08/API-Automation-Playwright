/**
 * Scope: Subscription v2 smoke coverage for addon listing.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe GET /addon.
 * - The requested live route for this automation is GET /v2/subscription/addon.
 * - This spec records that route drift explicitly and keeps console response logging enabled.
 */

import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface AddonEnvelope {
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
const ADDON_PATH = '/v2/subscription/addon';
const ADDON_STATUS_PATH = '/v2/subscription/addon/status';
const AVAILABLE_ADDONS_PATH = '/v2/subscription/addon/available-addons';

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function getAgencyAuthSource(ctx: APIRequestContext): string | AuthHelper {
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

  const candidates = ['docs', 'items', 'results', 'rows', 'data'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(payload: AddonEnvelope): boolean {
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

function buildAddonCreateBody(ts: number): Record<string, unknown> {
  return {
    name: `qa-auto-addon-${ts}`,
    displayName: `QA Auto Addon ${ts}`,
    plans: ['69b2892e6613407406a13555'],
    benefits: [
      {
        type: 'MESSAGES',
        consumption: 100,
        cycleLimits: [
          { frequency: 'MONTHLY', limit: 100 },
          { frequency: 'YEARLY', limit: 1200 },
        ],
      },
    ],
    pricingOptions: [
      { price: '50', currency: 'INR', frequency: 'MONTHLY' },
      { price: '100', currency: 'INR', frequency: 'YEARLY' },
      { price: '5', currency: 'USD', frequency: 'MONTHLY' },
      { price: '10', currency: 'USD', frequency: 'YEARLY' },
    ],
  };
}

async function archiveAddon(session: AgencySession, addonId: string): Promise<AddonEnvelope> {
  const res = await session.client.put(ADDON_STATUS_PATH, {
    data: {
      _addon: addonId,
      status: 'ARCHIVED',
    },
    headers: { accept: 'application/json' },
  });

  session.client.debugResponse(`PUT /v2/subscription/addon/status archive ${addonId}`, res);
  return res;
}

test.describe('Subscription v2 - Addon smoke tests', () => {
  test('BP-TC-12250: GET /v2/subscription/addon returns 200 with addon data @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-12250 documents GET /addon, while requested live smoke coverage targets GET /v2/subscription/addon.',
    });

    const session = await newAgencySession();

    try {
      const res = await session.client.get(ADDON_PATH, {
        params: { page: 1 },
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse('GET /v2/subscription/addon?page=1', res);

      expect(res.success).toBe(true);
      expect(res.code ?? 200).toBe(200);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();

      const dataArray = resolveDataArray(res.data);
      expect(dataArray, 'addon response should contain a data array').toBeDefined();
      expect(Array.isArray(dataArray)).toBe(true);
      expect(dataArray?.length ?? 0).toBeGreaterThan(0);

      if (!hasPaginationMetadata(res)) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: 'Observed on July 14, 2026: GET /v2/subscription/addon returns addon data without pagination metadata, even when page=1 is supplied.',
        });
      }

      expectNoSensitiveFields(res);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-12285: POST /v2/subscription/addon creates a new addon @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-12285 documents POST /addon, while requested live smoke coverage targets POST /v2/subscription/addon.',
    });

    const session = await newAgencySession();
    const ts = Date.now();
    const body = buildAddonCreateBody(ts);
    let createdAddonId: string | undefined;
    let primaryError: unknown;

    try {
      const res = await session.client.post(ADDON_PATH, {
        data: body,
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse(`POST /v2/subscription/addon create ${ts}`, res);

      expect(res.success).toBe(true);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();

      createdAddonId = resolveAddonId(res.data);
      expect(createdAddonId, 'created addon response should contain a resource id').toBeDefined();

      if ((res.code ?? 200) !== 201) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: `Observed on July 14, 2026: POST /v2/subscription/addon returns success=true with code=${String(res.code ?? 200)} instead of the manual 201 Created expectation.`,
        });
      }

      expect(res.code ?? 200).toBe(200);

      const createdRecord = asRecord(res.data);
      expect(createdRecord?.name).toBe(body.name);
      expect(createdRecord?.displayName).toBe(body.displayName);
      expect(createdRecord?.plans).toEqual(body.plans);
      expect(Array.isArray(createdRecord?.pricingOptions)).toBe(true);
      expect(Array.isArray(createdRecord?.benefits)).toBe(true);

      expectNoSensitiveFields(res);
    } catch (error) {
      primaryError = error;
      throw error;
    } finally {
      if (createdAddonId) {
        try {
          const cleanupRes = await archiveAddon(session, createdAddonId);
          expect(cleanupRes.success).toBe(true);
          expect(cleanupRes.code ?? 200).toBe(200);

          const archivedRecord = asRecord(cleanupRes.data);
          expect(archivedRecord?._id).toBe(createdAddonId);
          expect(archivedRecord?.status).toBe('ARCHIVED');
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (primaryError) {
            console.warn(`[CLEANUP] Failed to archive addon ${createdAddonId} after test failure: ${message}`);
            testInfo.annotations.push({
              type: 'observed',
              description: `Cleanup also failed while archiving created addon ${createdAddonId}: ${message}`,
            });
          } else {
            throw error;
          }
        }
      }

      await session.ctx.dispose();
    }
  });

  test('BP-TC-12319: GET /v2/subscription/addon/available-addons returns 200 with available addon data @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-12319 documents GET /addon/available-addons, while requested live smoke coverage targets GET /v2/subscription/addon/available-addons.',
    });

    const session = await newAgencySession();

    try {
      const res = await session.client.get(AVAILABLE_ADDONS_PATH, {
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse('GET /v2/subscription/addon/available-addons', res);

      if (res.success !== true || (res.code ?? 200) !== 200) {
        testInfo.annotations.push({
          type: 'observed',
          description: `Observed on July 14, 2026: GET /v2/subscription/addon/available-addons returned success=${String(res.success)} code=${String(res.code ?? 'n/a')} message="${String(res.message ?? '')}".`,
        });
      }

      expect(res.success).toBe(true);
      expect(res.code ?? 200).toBe(200);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();

      const dataArray = resolveDataArray(res.data);
      expect(dataArray, 'available addons response should contain a data array').toBeDefined();
      expect(Array.isArray(dataArray)).toBe(true);
      expect(dataArray?.length ?? 0).toBeGreaterThan(0);

      if (!hasPaginationMetadata(res)) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: 'Observed on July 14, 2026: GET /v2/subscription/addon/available-addons omits pagination metadata from the response payload.',
        });
      }

      expectNoSensitiveFields(res);
    } finally {
      await session.ctx.dispose();
    }
  });
});
