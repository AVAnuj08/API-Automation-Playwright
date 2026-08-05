import { test, expect } from '../../../../src/core/fixtures';

interface AgencyPublicEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

const DEFAULT_E2_AGENCY_ID = '614c81464774d71b1fad621f';
const agencyId = process.env.QA_AGENCY_ID ?? DEFAULT_E2_AGENCY_ID;

function expectSuccessfulEnvelope(envelope: AgencyPublicEnvelope): void {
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

test.describe('User Service - Agency Public smoke tests', () => {
  test('BP-TC-17446: GET /agency-public/details/{_id} returns agency public details @smoke @functional', async ({ api }, testInfo) => {
    test.fail(true, 'E2 public agency-details response currently exposes confidential fields in a public payload.');
    testInfo.annotations.push({
      type: 'security-finding',
      description: 'Observed on July 3, 2026: GET /agency-public/details/{_id} returned public agency data including secret-bearing fields such as secretKey, clientSecret, appSecret, and API keys.',
    });

    const res = await api.get(`/agency-public/details/${agencyId}`);

    expectSuccessfulEnvelope(res);
    api.debugResponse('GET /agency-public/details/{_id}', res);
    expectNoSensitiveFields(res);
  });
});
