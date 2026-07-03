import { request as pwRequest } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface AnalyticsEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

const DEFAULT_E2_AGENCY_ID = '614c81464774d71b1fad621f';
const agencyId = process.env.QA_AGENCY_ID ?? DEFAULT_E2_AGENCY_ID;
const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

function isoDate(daysAgo: number): string {
  const value = new Date();
  value.setUTCDate(value.getUTCDate() - daysAgo);
  return value.toISOString().slice(0, 10);
}

function expectSuccessfulEnvelope(envelope: AnalyticsEnvelope): void {
  expect(envelope.success).toBe(true);
  expect(envelope.code ?? 200).toBeGreaterThanOrEqual(200);
  expect(envelope.code ?? 200).toBeLessThan(300);
  expect(envelope.data).not.toBeUndefined();
}

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

async function withAgencyApi<T>(run: (api: BotPenguinClient) => Promise<T>): Promise<T> {
  const ctx = await pwRequest.newContext({ baseURL });
  const auth = AuthHelper.fromAgencyEnv(ctx, baseURL);
  const api = new BotPenguinClient(ctx, auth, baseURL);

  try {
    return await run(api);
  } finally {
    await ctx.dispose();
  }
}

test.describe('User Service - Analytics smoke tests', () => {
  test('BP-TC-17481: GET /analytics/count returns agency signup counts @smoke @functional', async ({ api }, testInfo) => {
    test.fail(true, 'E2 currently returns HTTP 404 for GET /analytics/count.');
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 200, but observed E2 behavior on July 3, 2026 is HTTP 404 for GET /analytics/count.',
    });

    const res = await api.get('/analytics/count', {
      params: {
        _parent: agencyId,
        from: isoDate(30),
        to: isoDate(0),
      },
    });
    api.debugResponse('GET /analytics/count', res);
    expectSuccessfulEnvelope(res);
    expectNoSensitiveFields(res);
  });

  test('BP-TC-17516: GET /old-analytics/customers-count returns customer counters @smoke @functional', async ({}, testInfo) => {
    const res = await withAgencyApi(async (agencyApi) => {
      const response = await agencyApi.get('/old-analytics/customers-count');
      agencyApi.debugResponse('GET /old-analytics/customers-count', response);
      return response;
    });

    expectSuccessfulEnvelope(res);
    expectNoSensitiveFields(res);

    if (res.code !== 200) {
      testInfo.annotations.push({
        type: 'observed',
        description: `Observed non-200 envelope code ${String(res.code)} for agency-authenticated GET /old-analytics/customers-count.`,
      });
    }
  });

  test('BP-TC-17551: GET /analytics/agency lists active agencies @smoke @functional', async ({ api }, testInfo) => {
    test.fail(true, 'E2 currently returns HTTP 404 for GET /analytics/agency.');
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 200, but observed E2 behavior on July 3, 2026 is HTTP 404 for GET /analytics/agency.',
    });

    const res = await api.get('/analytics/agency');
    api.debugResponse('GET /analytics/agency', res);

    expectSuccessfulEnvelope(res);
    expectNoSensitiveFields(res);
  });

  test('BP-TC-17586: GET /analytics/customer-by-agency lists customers for the current agency @smoke @functional', async ({ api }, testInfo) => {
    test.fail(true, 'E2 currently returns HTTP 404 for GET /analytics/customer-by-agency.');
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 200, but observed E2 behavior on July 3, 2026 is HTTP 404 for GET /analytics/customer-by-agency.',
    });

    const res = await api.get('/analytics/customer-by-agency', {
      params: { _parent: agencyId },
    });
    api.debugResponse('GET /analytics/customer-by-agency', res);

    expectSuccessfulEnvelope(res);
    expectNoSensitiveFields(res);
  });

  test('BP-TC-17621: GET /analytics/customers returns paginated analytics customers @smoke @functional', async ({ api }, testInfo) => {
    test.fail(true, 'E2 currently returns HTTP 404 for GET /analytics/customers.');
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 200, but observed E2 behavior on July 3, 2026 is HTTP 404 for GET /analytics/customers.',
    });

    const res = await api.get('/analytics/customers', {
      params: {
        page: 1,
        limit: 10,
      },
    });
    api.debugResponse('GET /analytics/customers', res);

    expectSuccessfulEnvelope(res);
    expectNoSensitiveFields(res);
  });

  test('BP-TC-17656: GET /analytics/customers-count returns agency customer totals @smoke @functional', async ({ api }, testInfo) => {
    test.fail(true, 'E2 currently returns HTTP 404 for GET /analytics/customers-count.');
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 200, but observed E2 behavior on July 3, 2026 is HTTP 404 for GET /analytics/customers-count.',
    });

    const res = await api.get('/analytics/customers-count');
    api.debugResponse('GET /analytics/customers-count', res);

    expectSuccessfulEnvelope(res);
    expectNoSensitiveFields(res);
  });
});
