# BotPenguin API Test Suite — Playwright + TypeScript

**Environment:** E2 (`https://e2-api.botpenguin.com`)
**Stack:** Playwright Test, TypeScript, dotenv
**Layer:** Functional (Layer 2) + E2E (Layer 3) per `STRATEGY.md`

---

## Quick start

```bash
# 1. Install dependencies (no browser binaries — API-only)
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install

# 2. Ensure .env is present with E2_BASE_URL, PLAYWRIGHT_RETRIES, PLAYWRIGHT_WORKERS, QA_EMAIL, QA_PASSWORD, QA_AGENCY_ID, and QA_AGENCY_TOKEN (never commit this file)

# 3. Run all tests
npm test

# 4. Run only smoke tests
npm run test:smoke

# 5. Run only functional tests (tests/functional/)
npm run test:functional

# 6. Run only E2E tests (tests/e2e/)
npm run test:e2e
```

Reports are written to:
- `playwright-report/index.html` — rich HTML report, open in any browser
- `reports/playwright/junit.xml` — JUnit XML for GitLab CI

## GitLab CI environment file

The pipeline expects a GitLab CI/CD **file** variable named `API_ENV`.
Its file content should use the same `KEY=value` format as local `.env`, for example:

```bash
E2_BASE_URL=https://e2-api.botpenguin.com
PLAYWRIGHT_RETRIES=1
PLAYWRIGHT_WORKERS=4
QA_EMAIL=...
QA_PASSWORD=...
QA_AGENCY_EMAIL=...
QA_AGENCY_PASSWORD=...
QA_AGENCY_ID=...
```

During the CI job, `.gitlab-ci.yml` copies that temporary file to `.env` before Playwright starts.
`playwright.config.ts` also loads `API_ENV` directly when the variable is present. The pipeline also defines default `PLAYWRIGHT_RETRIES` and `PLAYWRIGHT_WORKERS` CI/CD variables, which can be overridden per run or moved into the `API_ENV` file variable.

---

## Directory structure

```
src/
  auth/
    auth-helper.ts  Centralized login and token lifecycle management
  core/
    client.ts       Typed API client wrapper (auth injection, JSON parsing, assertOk)
    fixtures.ts     Playwright fixtures: `api` (AuthHelper client) and `testUser`
  helpers/
    agent-helpers.ts
    bot-helpers.ts
    inbox-helpers.ts

tests/
  functional/     Layer 2 — designed functional test cases (per service)
    user-service/
      smoke.spec.ts   First smoke tests: GET /role, auth check, GET /customer
  e2e/            Layer 3 — cross-service business flow tests (empty, coming later)

playwright.config.ts  Projects, reporters, timeouts
tsconfig.json         TypeScript configuration
.env                  E2_BASE_URL + Playwright runtime settings + QA credentials (never committed; CI uses masked vars)
```

---

## Fixtures

### `api` fixture

An authenticated worker-scoped `BotPenguinClient` using `AuthHelper` with `QA_EMAIL` and `QA_PASSWORD` (the shared QA seed account).

- Safe for all **read-only** calls.
- Logs in lazily once per Playwright worker and refreshes once after an HTTP 401.
- **Never** use this fixture to change the password, disable, or delete the shared QA seed account.
- Never use for mutating tests — use `testUser` instead.

```typescript
import { test } from '../../src/core/fixtures';

test('list roles', async ({ api }) => {
  const envelope = await api.get('/role');
  expect(envelope.success).toBe(true);
});
```

### `testUser` fixture

Creates a fresh customer `qa-auto-fixture-<timestamp>@relinns.com`, logs in as that user, and tears the user down after the test.

- Uses `POST /customer` (authenticated with **QA_AGENCY_TOKEN**, type=AGENCY) then `AuthHelper` login.
- The exposed `.api` client is authenticated **as the test user**, not as the shared QA seed account.
- **Unblocked (2026-06-10):** `QA_AGENCY_TOKEN` is now available. All `testUser` tests pass.
- `userId` is taken from the login response (`data.userId`), **not** from the POST /customer response `_id`
  (those two IDs differ on E2 — the login `userId` matches `GET /customer` profile `_id`).
- Teardown uses `DELETE /customer/{userId}` (not `DELETE /customer` — the no-param form returns 404).
- If the test body already deleted the user, teardown detects the 401 response and logs "already deleted" (info, not warn).
- Agency ID is read from `QA_AGENCY_ID` env var (falls back to decoding `_id` from `QA_AGENCY_TOKEN` JWT).

```typescript
test('my mutating test @destructive', async ({ testUser }) => {
  // testUser.userId — Mongo _id of the created account
  // testUser.email  — qa-auto-fixture-<ts>@relinns.com
  // testUser.api    — BotPenguinClient authenticated as the test user
  const profile = await testUser.api.get('/customer');
  expect(profile.success).toBe(true);
});
```

---

## BotPenguinClient (`src/core/client.ts`)

```typescript
const client = new BotPenguinClient(playwrightRequestContext, authHelperOrToken, baseURL);

await client.get<T>(path, options?)    // GET with auth
await client.post<T>(path, options?)   // POST with auth
await client.put<T>(path, options?)    // PUT with auth
await client.delete<T>(path, options?) // DELETE with auth
await client.rawGet(path, options?)    // GET without auth (returns raw APIResponse)

client.assertOk(envelope, expectedCode?)  // Fails test if success=false or code mismatch
```

All methods inject `Authorization: Bearer <token>` and `Content-Type: application/json`.
The token value is **never logged** — only method + path + HTTP status appear in output.

---

## Tagging conventions

| Tag | Meaning |
|-----|---------|
| `@smoke` | Fast health-check — run first in any pipeline stage |
| `@functional` | Layer 2 designed tests |
| `@e2e` | Layer 3 cross-service flow tests |
| `@destructive` | Test creates or mutates data (use `testUser` fixture; requires approval) |
| `@contract` | schemathesis contract tests (separate tool, see `contract/`) |

Run by tag:
```bash
npx playwright test --grep "@smoke"
npx playwright test --grep "@functional"
npx playwright test --grep "@destructive"
```

---

## Discovered signup / login endpoints

The following endpoints were found by reading `specs/user-service/`:

| Method | Path | Spec file | Key fields |
|--------|------|-----------|------------|
| POST | `/auth/login` | authentication.openapi.json | `username` (email), `password`, `_agency` (MongoId) → `{ access_token, userId, type }` |
| POST | `/auth/login/v2` | authentication.openapi.json | Same as above + social login variant |
| POST | `/customer` | customer.openapi.json | `username` (email), `password`, `name` — **requires QA_AGENCY_TOKEN (type=AGENCY)** → `{ _id, name, status }` |
| POST | `/customer/create` | customer.openapi.json | Same shape as POST /customer — newer agency-driven flow |
| DELETE | `/customer` | customer.openapi.json | Spec says "delete authenticated customer" — **returns 404 on E2 for agency-created users** |
| DELETE | `/customer/{userId}` | customer.openapi.json | **Use this path.** Deletes by explicit id; works with user's own token → HTTP 200. |

There is **no public, auth-free signup endpoint** in the current specs — see Blockers.

**E2 behaviour notes (verified 2026-06-10):**
- `POST /auth/login` → `data.userId` is the canonical `_id` (matches `GET /customer` profile `_id`).
  The `_id` in `POST /customer` response is a different internal record id.
- After `DELETE /customer/{userId}`, the issued JWT is immediately invalidated (subsequent calls → HTTP 401).

---

## Blockers

### 1. QA_TOKEN is type=CUSTOMER — cannot create sub-customers (**RESOLVED 2026-06-10**)

**Issue (resolved):** `POST /customer` returned HTTP 403 with `QA_TOKEN` (type=CUSTOMER).

**Resolution:** `QA_AGENCY_TOKEN` (type=AGENCY, Root Agency `614c81464774d71b1fad621f`) added to
`.env`.  The `testUser` fixture now uses `QA_AGENCY_TOKEN` for `POST /customer`.  All testUser
tests pass.

**Additional discovery during resolution:**
- `DELETE /customer` (no path param) returns **404** for agency-created sub-customers on E2.
  The correct endpoint is `DELETE /customer/{userId}`.
- The `_id` in the `POST /customer` response does **not** match the authenticated user's `_id`.
  The canonical user `_id` comes from `POST /auth/login` → `data.userId` (which matches `GET /customer` → `data._id`).
- After `DELETE /customer/{userId}`, the old JWT is invalidated: subsequent `GET /customer` returns HTTP 401.

### 2. No public self-service signup endpoint (informational)

All customer-creation endpoints (`POST /customer`, `POST /customer/create`) require an existing
agency Bearer token.  The `PUT /auth/account-verify/{code}` flow implies email-verification that
cannot be automated without inbox access.  The agency-token path (Blocker 1 above) is the correct
automated approach once the agency token is provisioned.

### 3. `QA_AGENCY_ID` — resolved

`QA_AGENCY_ID=614c81464774d71b1fad621f` is now set in `.env`.  The `testUser` fixture prefers this
value over decoding `_parent` from the JWT.  This resolves the fragile JWT-decode concern.

### 3. Rate limiting on E2 unknown

The default workers setting is 4.  If E2 starts returning 429s, reduce `PLAYWRIGHT_WORKERS` in `.env` or in the GitLab CI/CD variables.

---

## Test data policy (summary — see `DECISIONS.md` for full rules)

- **Never** change password / disable the shared QA seed account.
- All mutating tests must use `qa-auto-<purpose>-<timestamp>@relinns.com` users via the `testUser` fixture.
- Tests must clean up resources they create; cleanup failures are logged (teardown job sweeps stranded data).
- Never assume exclusive data ownership on E2 (shared env); assert on created markers, not totals.
