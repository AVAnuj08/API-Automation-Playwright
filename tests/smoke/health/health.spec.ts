/**
 * Scope: Sample smoke test for lightweight API availability checks.
 */

import { expect, test } from '../../../src/core/fixtures';

test.describe('Sample API smoke', () => {
  test('TC-SMOKE-001: public endpoint is reachable @smoke', async ({ api }) => {
    const response = await api.rawGet('/posts/1');

    expect(response.status()).toBe(200);
  });
});
