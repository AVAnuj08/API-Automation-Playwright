/**
 * Scope: Subscription v2 smoke coverage for partner configuration APIs.
 * Spec source: docs/test-cases/subscription-v2-service_test_cases.md
 *
 * Notes:
 * - The manual subscription-v2 docs describe GET /partner/configuration.
 * - The requested live routes use the /v2/subscription prefix.
 * - BP-TC-13422 creates one uniquely named tax and deletes that same tax in-test.
 */

import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface PartnerConfigurationEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface SuperAdminSession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

interface PartnerTax {
  title: string;
  percentage: number;
  amount: number;
  type: string;
  applicableOnExport: boolean;
  _id?: string;
}

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const PARTNER_CONFIGURATION_PATH = '/v2/subscription/partner/configuration';
const PARTNER_CONFIGURATION_TAX_PATH = '/v2/subscription/partner/configuration/tax';
const PARTNER_USED_CURRENCIES_PATH = '/v2/subscription/partner/configuration/used-currencies';

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function skipWhenMissingSuperAdminAuth(): void {
  const hasToken = Boolean(process.env.QA_SUPER_ADMIN_TOKEN);
  const hasCredentials = Boolean(
    (process.env.QA_SUPER_ADMIN_EMAIL || process.env.QA_SUPER_ADMIN_USERNAME)
      && process.env.QA_SUPER_ADMIN_PASSWORD,
  );

  test.skip(!hasToken && !hasCredentials, 'Super-admin auth is not configured in .env');
}

async function newSuperAdminSession(): Promise<SuperAdminSession> {
  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: {
      accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });

  const authSource = process.env.QA_SUPER_ADMIN_TOKEN
    ? process.env.QA_SUPER_ADMIN_TOKEN
    : AuthHelper.fromSuperAdminEnv(ctx, BASE_URL);
  const client = new BotPenguinClient(ctx, authSource, BASE_URL);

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

  const candidates = ['docs', 'items', 'results', 'rows', 'data', 'configurations'];
  for (const key of candidates) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return undefined;
}

function isConfigurationRecord(record: Record<string, unknown>): boolean {
  return (
    typeof record._id === 'string' ||
    typeof record.id === 'string' ||
    Array.isArray(record.taxes) ||
    Array.isArray(record.currencies) ||
    Boolean(asRecord(record.currencies))
  );
}

function resolveConfigurationRecord(data: unknown): Record<string, unknown> | undefined {
  const directRecord = asRecord(data);
  if (directRecord && isConfigurationRecord(directRecord)) {
    return directRecord;
  }

  const dataArray = resolveDataArray(data);
  if (dataArray && dataArray.length > 0) {
    return asRecord(dataArray[0]);
  }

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

function resolveTaxes(record: Record<string, unknown> | undefined): PartnerTax[] {
  if (!record || !Array.isArray(record.taxes)) {
    return [];
  }

  return record.taxes
    .map((tax) => asRecord(tax))
    .filter((tax): tax is Record<string, unknown> => Boolean(tax))
    .map((tax) => ({
      title: typeof tax.title === 'string' ? tax.title : '',
      percentage: typeof tax.percentage === 'number' ? tax.percentage : 0,
      amount: typeof tax.amount === 'number' ? tax.amount : 0,
      type: typeof tax.type === 'string' ? tax.type : 'percentage',
      applicableOnExport: tax.applicableOnExport === true,
      _id: typeof tax._id === 'string' ? tax._id : undefined,
    }));
}

function findTaxByTitle(taxes: PartnerTax[], title: string): PartnerTax | undefined {
  return taxes.find((tax) => tax.title === title);
}

function hasPaginationMetadata(payload: PartnerConfigurationEnvelope): boolean {
  if (payload.meta !== undefined && payload.meta !== null) {
    return true;
  }

  const record = asRecord(payload.data);
  if (!record) {
    return false;
  }

  return ['page', 'totalPages', 'totalCount', 'count', 'nextPage', 'limit'].some((key) => key in record);
}

function expectNonEmptyCurrencyData(data: unknown): void {
  if (Array.isArray(data)) {
    expect(data.length, 'used currencies response should include at least one currency').toBeGreaterThan(0);
    return;
  }

  const record = asRecord(data);
  expect(record, 'used currencies response should contain an object or array').toBeDefined();

  const codeValue = record?.code;
  if (Array.isArray(codeValue)) {
    expect(codeValue.length, 'used currencies code array should not be empty').toBeGreaterThan(0);
    return;
  }

  const nestedCurrencies = asRecord(record?.currencies);
  const nestedCodeValue = nestedCurrencies?.code;
  if (Array.isArray(nestedCodeValue)) {
    expect(nestedCodeValue.length, 'used currencies nested code array should not be empty').toBeGreaterThan(0);
    return;
  }

  expect(Object.keys(record ?? {}).length, 'used currencies object should not be empty').toBeGreaterThan(0);
}

test.describe('Subscription v2 - Partner configuration smoke tests', () => {
  test('BP-TC-13352: GET /v2/subscription/partner/configuration returns 200 with partner configuration data @smoke @functional', async ({ }, testInfo) => {
    skipWhenMissingSuperAdminAuth();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-13352 documents GET /partner/configuration, while requested live smoke coverage targets GET /v2/subscription/partner/configuration.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: 'This smoke check uses QA_SUPER_ADMIN_TOKEN when available; otherwise it falls back to the configured super-admin login flow.',
    });

    const session = await newSuperAdminSession();

    try {
      const res = await session.client.get(PARTNER_CONFIGURATION_PATH, {
        params: { page: 1, limit: 10 },
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse('GET /v2/subscription/partner/configuration?page=1&limit=10', res);

      expect(res.success).toBe(true);
      expect(res.code ?? 200).toBe(200);
      expect(typeof res.message).toBe('string');
      expect(res.data).toBeTruthy();

      const dataArray = resolveDataArray(res.data);
      const configRecord = resolveConfigurationRecord(res.data);

      if (dataArray) {
        expect(dataArray.length, 'partner configuration response should contain at least one record').toBeGreaterThan(0);
      } else {
        expect(configRecord, 'partner configuration response should contain a configuration record').toBeDefined();
      }

      if (!hasPaginationMetadata(res)) {
        testInfo.annotations.push({
          type: 'spec-drift',
          description: 'Observed on July 14, 2026: GET /v2/subscription/partner/configuration returns configuration data without pagination metadata, even when page=1 and limit=10 are supplied.',
        });
      }

      expectNoSensitiveFields(res);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-13422: create and delete tax from /v2/subscription/partner/configuration/tax @smoke @functional @destructive', async ({ }, testInfo) => {
    skipWhenMissingSuperAdminAuth();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-13422 documents DELETE /partner/configuration/tax, while the live smoke flow first creates a tax with PUT /v2/subscription/partner/configuration and then deletes it from /v2/subscription/partner/configuration/tax.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: 'This destructive smoke check mutates only the taxes array and deletes the uniquely named tax during cleanup.',
    });

    const session = await newSuperAdminSession();
    const taxTitle = `qa-auto-tax-${Date.now()}`;
    let createdTaxId: string | undefined;

    try {
      const beforeRes = await session.client.get(PARTNER_CONFIGURATION_PATH, {
        headers: { accept: 'application/json' },
      });

      expect(beforeRes.success).toBe(true);
      expect(beforeRes.code ?? 200).toBe(200);

      const configRecord = resolveConfigurationRecord(beforeRes.data);
      const configurationId = resolveStringId(configRecord, '_id', 'id');
      const existingTaxes = resolveTaxes(configRecord);

      expect(configurationId, 'partner configuration id is required to create a tax').toBeDefined();
      expect(existingTaxes.length, 'existing taxes should be available before appending a smoke tax').toBeGreaterThan(0);

      const createRes = await session.client.put(PARTNER_CONFIGURATION_PATH, {
        headers: { accept: 'application/json' },
        data: {
          _id: configurationId,
          requestType: 'taxes',
          taxes: [
            ...existingTaxes,
            {
              title: taxTitle,
              type: 'percentage',
              applicableOnExport: false,
              percentage: 1,
              amount: 0,
            },
          ],
        },
      });

      session.client.debugResponse('PUT /v2/subscription/partner/configuration create tax', createRes);

      expect(createRes.success).toBe(true);
      expect(createRes.code ?? 200).toBe(200);

      const afterCreateRes = await session.client.get(PARTNER_CONFIGURATION_PATH, {
        headers: { accept: 'application/json' },
      });
      const afterCreateConfig = resolveConfigurationRecord(afterCreateRes.data);
      const createdTax = findTaxByTitle(resolveTaxes(afterCreateConfig), taxTitle);
      createdTaxId = createdTax?._id;

      expect(createdTax, 'created tax should be present after PUT /partner/configuration').toBeDefined();
      expect(createdTaxId, 'created tax should have an id for DELETE /partner/configuration/tax').toBeDefined();

      const deleteRes = await session.client.delete(PARTNER_CONFIGURATION_TAX_PATH, {
        headers: { accept: 'application/json' },
        data: { _tax: createdTaxId },
      });

      session.client.debugResponse('DELETE /v2/subscription/partner/configuration/tax', deleteRes);

      expect(deleteRes.success).toBe(true);
      expect(deleteRes.code ?? 200).toBe(200);
      createdTaxId = undefined;

      const afterDeleteRes = await session.client.get(PARTNER_CONFIGURATION_PATH, {
        headers: { accept: 'application/json' },
      });
      const afterDeleteConfig = resolveConfigurationRecord(afterDeleteRes.data);
      const deletedTax = findTaxByTitle(resolveTaxes(afterDeleteConfig), taxTitle);

      expect(deletedTax, 'created smoke tax should not remain after delete').toBeUndefined();
      expectNoSensitiveFields(deleteRes);
    } finally {
      if (createdTaxId) {
        await session.client.delete(PARTNER_CONFIGURATION_TAX_PATH, {
          headers: { accept: 'application/json' },
          data: { _tax: createdTaxId },
        });
      }

      await session.ctx.dispose();
    }
  });

  test('BP-TC-13455: GET /v2/subscription/partner/configuration/used-currencies returns 200 with used currency data @smoke @functional', async ({ }, testInfo) => {
    skipWhenMissingSuperAdminAuth();
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case BP-TC-13455 documents GET /partner/configuration/used-currencies, while requested live smoke coverage targets GET /v2/subscription/partner/configuration/used-currencies.',
    });
    testInfo.annotations.push({
      type: 'observed',
      description: 'This smoke check uses QA_SUPER_ADMIN_TOKEN when available; otherwise it falls back to the configured super-admin login flow.',
    });

    const session = await newSuperAdminSession();

    try {
      const res = await session.client.get(PARTNER_USED_CURRENCIES_PATH, {
        headers: { accept: 'application/json' },
      });

      session.client.debugResponse('GET /v2/subscription/partner/configuration/used-currencies', res);

      expect(res.success).toBe(true);
      expect(res.code ?? 200).toBe(200);
      expect(res.data).toBeTruthy();
      expectNonEmptyCurrencyData(res.data);
      expectNoSensitiveFields(res);
    } finally {
      await session.ctx.dispose();
    }
  });
});
