/**
 * Scope: Subscription v2 smoke coverage for configuration APIs.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe `/configuration*` routes without the `/v2/subscription` prefix.
 * - The requested live routes for this automation are under `/v2/subscription/configuration`.
 * - BP-TC-12595 requires a safe create-then-delete tax flow, so this spec creates a unique tax and deletes the same tax in-test.
 */

import { request as pwRequest, type APIRequestContext, type APIResponse } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface ConfigurationEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface AgencySession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
  authSource: AuthHelper;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const CONFIGURATION_PATH = '/v2/subscription/configuration';
const CONFIGURATION_MUTATION_PATH = '/v2/subscription/configuration/';
const USED_CURRENCIES_PATH = '/v2/subscription/configuration/used-currencies';
const CONFIGURATION_TAX_PATH = '/v2/subscription/configuration/tax';

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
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

  const authSource = getAgencyAuthSource(ctx);
  const client = new BotPenguinClient(ctx, authSource, BASE_URL);

  return { ctx, client, authSource };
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

  const candidates = ['docs', 'items', 'results', 'rows', 'data', 'currencies', 'usedCurrencies'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function hasPaginationMetadata(payload: ConfigurationEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

function isConfigurationRecord(record: Record<string, unknown>): boolean {
  return (
    typeof record._id === 'string' ||
    typeof record.id === 'string' ||
    Array.isArray(record.taxes)
  );
}

function resolveConfigurationRecord(data: unknown): Record<string, unknown> | undefined {
  const directRecord = asRecord(data);
  if (directRecord && isConfigurationRecord(directRecord)) {
    return directRecord;
  }

  const arrayData = resolveDataArray(data);
  if (!arrayData || arrayData.length === 0) {
    if (!directRecord) {
      return undefined;
    }

    const nestedObjectCandidates = ['data', 'item', 'doc', 'configuration'];
    for (const key of nestedObjectCandidates) {
      const nestedRecord = asRecord(directRecord[key]);
      if (nestedRecord && isConfigurationRecord(nestedRecord)) {
        return nestedRecord;
      }
    }

    return undefined;
  }

  return asRecord(arrayData[0]);
}

function resolveStringId(record: Record<string, unknown> | undefined, ...keys: string[]): string | undefined {
  if (!record) {
    return undefined;
  }

  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value;
    }
  }

  return undefined;
}

function resolveTaxes(record: Record<string, unknown> | undefined): Record<string, unknown>[] {
  if (!record || !Array.isArray(record.taxes)) {
    return [];
  }

  return record.taxes.filter((tax): tax is Record<string, unknown> => Boolean(asRecord(tax)));
}

function findTaxByTitle(taxes: Record<string, unknown>[], title: string): Record<string, unknown> | undefined {
  return taxes.find((tax) => tax.title === title);
}

async function deleteTax(
  session: AgencySession,
  taxId: string,
): Promise<{ status: number; envelope?: ConfigurationEnvelope }> {
  let token = await session.authSource.getAuthToken();
  let response = await session.ctx.delete(`${BASE_URL}${CONFIGURATION_TAX_PATH}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      accept: 'application/json',
      'Content-Type': 'application/json',
    },
    data: { _tax: taxId },
  });

  if (response.status() === 401) {
    token = await session.authSource.refreshAuthToken();
    response = await session.ctx.delete(`${BASE_URL}${CONFIGURATION_TAX_PATH}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        accept: 'application/json',
        'Content-Type': 'application/json',
      },
      data: { _tax: taxId },
    });
  }

  return {
    status: response.status(),
    envelope: await parseOptionalEnvelope(response),
  };
}

async function parseOptionalEnvelope(response: APIResponse): Promise<ConfigurationEnvelope | undefined> {
  const text = await response.text();
  if (!text.trim()) {
    return undefined;
  }

  return JSON.parse(text) as ConfigurationEnvelope;
}

test.describe('Subscription v2 - Configuration smoke tests', () => {
  test('BP-TC-12525: GET /v2/subscription/configuration returns 200 with configuration data @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-12525 documents GET /configuration, while requested live smoke coverage targets GET /v2/subscription/configuration.',
    });

    const session = await newAgencySession();

    try {
      const res = await session.client.get(CONFIGURATION_PATH, {
        params: { page: 1, limit: 10 },
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse('GET /v2/subscription/configuration?page=1&limit=10', res);

      expect(res.success).toBe(true);
      expect(res.code ?? 200).toBe(200);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();

      const dataArray = resolveDataArray(res.data);
      const configRecord = resolveConfigurationRecord(res.data);

      expect(configRecord, 'configuration response should contain at least one configuration record').toBeDefined();

      if (dataArray) {
        expect(dataArray.length).toBeGreaterThan(0);
      } else {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: 'Observed on July 14, 2026: GET /v2/subscription/configuration returns a configuration object payload instead of a list-shaped data array.',
        });
      }

      if (!hasPaginationMetadata(res)) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: 'Observed on July 14, 2026: GET /v2/subscription/configuration omits pagination metadata even when page and limit are supplied.',
        });
      }

      expectNoSensitiveFields(res);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-12663: GET /v2/subscription/configuration/used-currencies returns 200 with currency data @smoke @functional', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-12663 documents GET /configuration/used-currencies, while requested live smoke coverage targets GET /v2/subscription/configuration/used-currencies.',
    });

    const session = await newAgencySession();

    try {
      const res = await session.client.get(USED_CURRENCIES_PATH, {
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse('GET /v2/subscription/configuration/used-currencies', res);

      expect(res.success).toBe(true);
      expect(res.code ?? 200).toBe(200);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();

      const currencyArray = resolveDataArray(res.data);
      expect(currencyArray, 'used-currencies response should contain a currency array').toBeDefined();
      expect(currencyArray?.length ?? 0).toBeGreaterThan(0);

      expectNoSensitiveFields(res);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-12595: PUT /v2/subscription/configuration creates a tax and DELETE /v2/subscription/configuration/tax removes the same tax @smoke @functional @destructive', async ({ }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-12595 documents DELETE /configuration/tax, while the requested live route for cleanup is DELETE /v2/subscription/configuration/tax and setup requires PUT /v2/subscription/configuration.',
    });

    const session = await newAgencySession();
    const ts = Date.now();
    const taxTitle = `qa-auto-tax-${ts}`;
    let createdTaxId: string | undefined;
    let primaryError: unknown;

    try {
      const configRes = await session.client.get(CONFIGURATION_PATH, {
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse('GET /v2/subscription/configuration pre-create', configRes);

      expect(configRes.success).toBe(true);
      expect(configRes.code ?? 200).toBe(200);

      const configRecord = resolveConfigurationRecord(configRes.data);
      expect(configRecord, 'configuration lookup should return a mutable configuration record').toBeDefined();

      const configurationId = resolveStringId(configRecord, '_id', 'id', 'configurationId');
      expect(configurationId, 'configuration payload should contain an id for tax updates').toBeDefined();

      const existingTaxes = resolveTaxes(configRecord);
      const createBody = {
        _id: configurationId,
        requestType: 'taxes',
        taxes: [
          ...existingTaxes,
          {
            title: taxTitle,
            percentage: 1,
            amount: 0,
            type: 'percentage',
            applicableOnExport: false,
          },
        ],
      };

      const createRes = await session.client.put(CONFIGURATION_MUTATION_PATH, {
        data: createBody,
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse(`PUT /v2/subscription/configuration/ create tax ${taxTitle}`, createRes);

      expect(createRes.success).toBe(true);
      expect(createRes.code ?? 200).toBe(200);

      const createRecord = resolveConfigurationRecord(createRes.data) ?? configRecord;
      let createdTax = findTaxByTitle(resolveTaxes(createRecord), taxTitle);

      if (!createdTax) {
        const verifyCreateRes = await session.client.get(CONFIGURATION_PATH, {
          headers: { accept: 'application/json' },
        });

        session.client.debugResponse(`GET /v2/subscription/configuration verify tax ${taxTitle}`, verifyCreateRes);

        expect(verifyCreateRes.success).toBe(true);
        expect(verifyCreateRes.code ?? 200).toBe(200);

        createdTax = findTaxByTitle(resolveTaxes(resolveConfigurationRecord(verifyCreateRes.data)), taxTitle);
      }

      expect(createdTax, 'created tax should be present after the update request').toBeDefined();
      expect(createdTax?.title).toBe(taxTitle);
      expect(Number(createdTax?.percentage)).toBe(1);
      expect(createdTax?.type).toBe('percentage');

      createdTaxId = resolveStringId(createdTax, '_id', 'id', 'taxId');
      expect(createdTaxId, 'created tax should expose an id for cleanup').toBeDefined();

      const deleteRes = await deleteTax(session, createdTaxId!);

      session.client.debugResponse(`DELETE /v2/subscription/configuration/tax ${createdTaxId} status=${deleteRes.status}`, deleteRes);

      expect([200, 204]).toContain(deleteRes.status);

      if (deleteRes.envelope) {
        expect(deleteRes.envelope.success).toBe(true);
        if (deleteRes.envelope.code !== undefined) {
          expect([200, 204]).toContain(deleteRes.envelope.code);
        }
      }

      const verifyDeleteRes = await session.client.get(CONFIGURATION_PATH, {
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse(`GET /v2/subscription/configuration verify delete ${taxTitle}`, verifyDeleteRes);

      expect(verifyDeleteRes.success).toBe(true);
      expect(verifyDeleteRes.code ?? 200).toBe(200);

      const remainingTax = findTaxByTitle(
        resolveTaxes(resolveConfigurationRecord(verifyDeleteRes.data)),
        taxTitle,
      );

      expect(remainingTax).toBeUndefined();
      createdTaxId = undefined;
      expectNoSensitiveFields(verifyDeleteRes);
    } catch (error) {
      primaryError = error;
      throw error;
    } finally {
      if (createdTaxId) {
        try {
          const cleanupRes = await deleteTax(session, createdTaxId);
          if (![200, 204].includes(cleanupRes.status)) {
            throw new Error(`cleanup delete returned HTTP ${cleanupRes.status}`);
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (primaryError) {
            console.warn(`[CLEANUP] Failed to delete tax ${createdTaxId} after test failure: ${message}`);
            testInfo.annotations.push({
              type: 'observed',
              description: `Cleanup also failed while deleting created tax ${createdTaxId}: ${message}`,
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
