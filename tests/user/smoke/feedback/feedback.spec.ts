import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';

interface FeedbackEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

function expectSuccessfulEnvelope(envelope: FeedbackEnvelope, expectedCode = 200): void {
  expect(envelope.success).toBe(true);
  expect(envelope.code).toBe(expectedCode);
  expect(envelope.data).not.toBeUndefined();
}

async function newRawContext(): Promise<APIRequestContext> {
  return pwRequest.newContext({
    baseURL,
    extraHTTPHeaders: {
      accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });
}

function getAgencyAuthSource(ctx: APIRequestContext): string | AuthHelper {
  const agencyToken = process.env.QA_AGENCY_TOKEN;
  const agencyUsername = process.env.QA_AGENCY_EMAIL ?? process.env.QA_AGENCY_USERNAME;
  const agencyPassword = process.env.QA_AGENCY_PASSWORD;

  if (agencyUsername && agencyPassword) {
    return AuthHelper.fromAgencyEnv(ctx, baseURL);
  }

  if (agencyToken) {
    return agencyToken;
  }

  throw new Error(
    'Feedback smoke tests require QA_AGENCY_EMAIL/QA_AGENCY_USERNAME with QA_AGENCY_PASSWORD, or QA_AGENCY_TOKEN.'
  );
}

async function withAgencyApi<T>(run: (api: BotPenguinClient) => Promise<T>): Promise<T> {
  const ctx = await newRawContext();
  const api = new BotPenguinClient(ctx, getAgencyAuthSource(ctx), baseURL);

  try {
    return await run(api);
  } finally {
    await ctx.dispose();
  }
}

test.describe('User Service - Feedback smoke tests', () => {
  test('BP-TC-20160: GET /feedback returns user feedback for the authenticated customer @smoke @functional', async ({ api }) => {
    const res = await api.get('/feedback');
    api.debugResponse('GET /feedback', res);

    expectSuccessfulEnvelope(res);
  });

  test('BP-TC-20229: GET /feedback/agency returns agency feedback page for an agency token @smoke @functional', async () => {
    const res = await withAgencyApi(async (agencyApi) => {
      const response = await agencyApi.get('/feedback/agency', {
        params: { page: 1 },
      });
      agencyApi.debugResponse('GET /feedback/agency?page=1', response);
      return response;
    });

    expectSuccessfulEnvelope(res);
  });
});
