/**
 * Scope: Sample authenticated API test.
 *
 * Set API_EMAIL/API_USERNAME, API_PASSWORD, and API_LOGIN_PATH to enable this
 * pattern for your own application. It is skipped by default in the public starter.
 */

import { expect, test } from '../../../src/core/fixtures';

test.describe('Sample authenticated API', () => {
  test.skip(!process.env.API_PASSWORD, 'Set API credentials to run login-based sample coverage.');

  test('TC-SAMPLE-AUTH-001: authApi fixture can call protected endpoints @functional', async ({ authApi }) => {
    const profile = await authApi.get<Record<string, unknown>>('/me');
    expect(profile).toBeTruthy();
  });
});
