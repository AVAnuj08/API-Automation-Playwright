/**
 * Scope: Messaging analytics smoke coverage for documented count endpoints.
 * Spec source: docs/test-cases/messaging-service_test_cases.md
 */

import { test, expect } from '../../../../src/core/fixtures';

interface MessagingAnalyticsEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

const ANALYTICS_BOT_ID = process.env.QA_MESSAGING_ANALYTICS_BOT_ID ?? '69c26498ecbe7c17b9eecf25';
const ANALYTICS_CUSTOMER_ID = process.env.QA_MESSAGING_ANALYTICS_CUSTOMER_ID ?? '690f3a15a4d71f5e604d999f';

function isoDate(daysAgo: number): string {
  const value = new Date();
  value.setUTCDate(value.getUTCDate() - daysAgo);
  return value.toISOString().slice(0, 10);
}

function analyticsParams(): Record<string, string> {
  return {
    _customer: ANALYTICS_CUSTOMER_ID,
    _bot: ANALYTICS_BOT_ID,
    from: isoDate(30),
    to: isoDate(0),
  };
}

function expectSuccessfulEnvelope(envelope: MessagingAnalyticsEnvelope): void {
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

test.describe('Messaging Service - Analytics smoke tests', () => {
  test('BP-TC-09108: GET /analytics/messages/count returns message counts for a customer bot pair @smoke @functional', async ({ api }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 200, but observed E2 behavior on July 10, 2026 is HTTP 404 for GET /analytics/messages/count with the configured _customer/_bot query pair.',
    });

    const params = analyticsParams();
    const res = await api.get('/analytics/messages/count', { params });

    api.debugResponse(
      `GET /analytics/messages/count?_customer=${params._customer}&_bot=${params._bot}&from=${params.from}&to=${params.to}`,
      res,
    );

    if (res.success !== true || (res.code ?? 200) !== 200) {
      testInfo.annotations.push({
        type: 'observed',
        description: `Observed GET /analytics/messages/count returning success=${String(res.success)} code=${String(res.code)} message="${String(res.message)}".`,
      });
    }

    expectSuccessfulEnvelope(res);
    expectNoSensitiveFields(res);
  });

  test('BP-TC-09143: GET /analytics/user/count returns chat window user counts for a customer bot pair @smoke @functional', async ({ api }, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 200, but observed E2 behavior on July 10, 2026 is HTTP 404 for GET /analytics/user/count with the configured _customer/_bot query pair.',
    });

    const params = analyticsParams();
    const res = await api.get('/analytics/user/count', { params });

    api.debugResponse(
      `GET /analytics/user/count?_customer=${params._customer}&_bot=${params._bot}&from=${params.from}&to=${params.to}`,
      res,
    );

    if (res.success !== true || (res.code ?? 200) !== 200) {
      testInfo.annotations.push({
        type: 'observed',
        description: `Observed GET /analytics/user/count returning success=${String(res.success)} code=${String(res.code)} message="${String(res.message)}".`,
      });
    }

    expectSuccessfulEnvelope(res);
    expectNoSensitiveFields(res);
  });
});
