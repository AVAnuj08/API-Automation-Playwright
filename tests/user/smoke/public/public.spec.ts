import { request as pwRequest } from '@playwright/test';
import { test, expect } from '../../../../src/core/fixtures';

interface PublicEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

function expectSuccessfulEnvelope(envelope: PublicEnvelope): void {
  expect(envelope.success).toBe(true);
  expect(envelope.code ?? 200).toBeGreaterThanOrEqual(200);
  expect(envelope.code ?? 200).toBeLessThan(300);
  expect(envelope.data).toBeTruthy();
}

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

test.describe('User Service - Public smoke tests', () => {
  test('BP-TC-20469: GET /public/uptime-monitor returns uptime monitor details without authentication @smoke @functional', async ({}, testInfo) => {
    const ctx = await pwRequest.newContext({
      baseURL,
      extraHTTPHeaders: { accept: 'application/json' },
    });

    try {
      const response = await ctx.get('/public/uptime-monitor');
      console.log(`[API] GET /public/uptime-monitor -> ${response.status()}`);

      const res = await response.json() as PublicEnvelope;
      console.log('[API DEBUG] GET /public/uptime-monitor');
      console.log(JSON.stringify(res, null, 2));

      if (response.status() !== 200 || res.success !== true) {
        testInfo.annotations.push({
          type: 'observed',
          description: `Observed GET /public/uptime-monitor returning HTTP ${response.status()} with code=${String(res.code)} and message="${String(res.message)}".`,
        });
      }

      expect(response.status()).toBe(200);
      expectSuccessfulEnvelope(res);
      expectNoSensitiveFields(res);
    } finally {
      await ctx.dispose();
    }
  });
});
