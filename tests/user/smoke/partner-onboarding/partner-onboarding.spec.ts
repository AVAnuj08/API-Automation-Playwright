import { request as pwRequest } from '@playwright/test';
import { test, expect } from '../../../../src/core/fixtures';

interface PartnerOnboardingEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

function expectSuccessfulEnvelope(envelope: PartnerOnboardingEnvelope): void {
  expect(envelope.success).toBe(true);
  expect(envelope.code ?? 200).toBeGreaterThanOrEqual(200);
  expect(envelope.code ?? 200).toBeLessThan(300);
  expect(envelope.data).not.toBeUndefined();
}

test.describe('User Service - Partner Onboarding smoke tests', () => {
  test('BP-TC-20332: GET /auth/partner-onboarding/onboarding-does-exist checks onboarding record without authentication @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({
      baseURL,
      extraHTTPHeaders: { accept: 'application/json' },
    });

    try {
      const response = await ctx.get('/auth/partner-onboarding/onboarding-does-exist');
      console.log(`[API] GET /auth/partner-onboarding/onboarding-does-exist -> ${response.status()}`);

      const res = await response.json() as PartnerOnboardingEnvelope;
      console.log('[API DEBUG] GET /auth/partner-onboarding/onboarding-does-exist');
      console.log(JSON.stringify(res, null, 2));

      if (response.status() !== 200 || res.success !== true) {
        testInfo.annotations.push({
          type: 'observed',
          description: `Observed GET /auth/partner-onboarding/onboarding-does-exist returning HTTP ${response.status()} with code=${String(res.code)} and message="${String(res.message)}".`,
        });
      }

      if (JSON.stringify(res).includes('"password"')) {
        testInfo.annotations.push({
          type: 'observed',
          description: 'Public onboarding response includes a masked password field.',
        });
      }

      expect(response.status()).toBe(200);
      expectSuccessfulEnvelope(res);
    } finally {
      await ctx.dispose();
    }
  });
});
