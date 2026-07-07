import { test, expect } from '../../../../src/core/fixtures';

interface TableConfigurationEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

const tableConfigurationUserId = process.env.QA_TABLE_CONFIGURATION_USER_ID ?? '690f3a15a4d71f5e604d999f';
const configTypes = ['INBOX-CONTACT', 'INBOX-CHAT'] as const;

function expectSuccessfulEnvelope(envelope: TableConfigurationEnvelope): void {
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

function expectReturnedConfigType(envelope: TableConfigurationEnvelope, expectedConfigType: string): void {
  expect(envelope.data).toEqual(expect.objectContaining({ configType: expectedConfigType }));
}

test.describe('User Service - Table Configurations smoke tests', () => {
  test('BP-TC-20538: GET /table-configurations returns table configuration for contact and chat config types @smoke @functional', async ({ api }, testInfo) => {
    for (const configType of configTypes) {
      const res = await api.get('/table-configurations', {
        params: {
          _user: tableConfigurationUserId,
          configType,
        },
      });

      api.debugResponse(`GET /table-configurations?_user=${tableConfigurationUserId}&configType=${configType}`, res);

      if (res.success !== true || (res.code ?? 200) !== 200) {
        testInfo.annotations.push({
          type: 'observed',
          description: `Observed GET /table-configurations for configType=${configType} returning success=${String(res.success)} code=${String(res.code)} message="${String(res.message)}".`,
        });
      }

      expectSuccessfulEnvelope(res);
      expectReturnedConfigType(res, configType);
      expectNoSensitiveFields(res);
    }
  });
});
