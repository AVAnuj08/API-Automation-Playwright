# Developer Guide

## Add A New Test

1. Add a `.spec.ts` file under `tests/functional/<area>/` or `tests/smoke/<area>/`.
2. Import `test` and `expect` from `src/core/fixtures`.
3. Use `api.get`, `api.post`, `api.put`, `api.delete`, or `api.rawGet`.
4. Add a matching row in `docs/test-cases/` if you are tracking manual-to-automated coverage.

```ts
import { expect, test } from '../../src/core/fixtures';

test('TC-EXAMPLE-001: endpoint returns success @functional', async ({ api }) => {
  const response = await api.get<Record<string, unknown>>('/example');
  expect(response).toBeTruthy();
});
```

## Configure A Real API

Set `API_BASE_URL` in `.env`.

Use `API_TOKEN` for a static bearer token, or set `API_EMAIL`/`API_USERNAME`, `API_PASSWORD`, and `API_LOGIN_PATH` for login-based authentication.
