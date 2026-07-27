# CONVENTIONS.md

This document captures the coding and development conventions currently used in this repository and recommends a single consistent standard where the codebase is mixed.

It is intended for both human developers and AI coding agents.

---

## How To Read This Document

Each rule is labeled as one of:

- `Mandatory`
  Must be followed because it reflects an established repository rule, safety requirement, or strong existing convention.
- `Recommended`
  Not fully enforced in the current codebase, but should be adopted for consistency going forward.
- `Example`
  A representative pattern taken from or aligned with the repository.

---

## 1. Scope Of These Conventions

### Current repository reality

- This is an API automation repository, not a UI automation repository.
- The maintained framework is TypeScript + Playwright API testing.
- Active TypeScript coverage lives under `tests/functional/` and service smoke folders such as `tests/user/smoke/`, `tests/inbox/smoke/`, `tests/subscription-v2/smoke/`, and similar `tests/<service>/smoke/` paths.
- A small amount of legacy or placeholder JavaScript still exists and should not be treated as the primary standard.

### Interpretation rule

- `Mandatory`: derive standards from `src/`, `tests/functional/`, active TypeScript smoke suites, `playwright.config.ts`, and current operational docs.
- `Recommended`: when the codebase is inconsistent, use the standard defined here for all new work.

---

## 2. File And Folder Naming Conventions

### File naming

- `Mandatory`: TypeScript test files use kebab-style or domain-style names ending in `.spec.ts`.
  Examples:
  - `authentication.spec.ts`
  - `bot-builder-service.spec.ts`
  - `vulnerability-apis.spec.ts`

- `Mandatory`: helper modules in `src/` use lower-kebab filenames.
  Examples:
  - `agent-helpers.ts`
  - `bot-helpers.ts`
  - `inbox-helpers.ts`

- `Recommended`: keep service/domain naming aligned with the endpoint family or business area, not with arbitrary task names.

### Folder naming

- `Mandatory`: maintained tests are organized either under `tests/functional/<service>/` for framework-level functional work or under `tests/<service>/smoke/` for the current service smoke pipeline.
  Current examples:
  - `tests/functional/user-service/`
  - `tests/user/smoke/`
  - `tests/inbox/smoke/`
  - `tests/bot-builder/smoke/`
  - `tests/ai-agents-automation/smoke/`
  - `tests/subscription-v2/smoke/`

- `Recommended`: put new tests in the existing service folder whenever possible instead of creating new cross-cutting folders.

- `Recommended`: treat JavaScript tests and placeholder regression files as legacy unless a task explicitly targets them.

---

## 3. Naming Conventions In Code

### Variables

- `Mandatory`: local variables use `camelCase`.
- `Mandatory`: disposable-user security tests use `userA` and `userB` consistently.
- `Mandatory`: response variables usually use short names like `res`, `res1`, `res2`, `body`, `ctx`, `ts`.

- `Recommended`: use descriptive names once a test gets complex.
  Prefer:
  - `attackRes`
  - `createRes`
  - `profileRes`
  Over:
  - `r`
  - `x`

### Constants

- `Mandatory`: constants use `UPPER_SNAKE_CASE`.
  Examples:
  - `BASE_URL`
  - `QA_AGENCY_ID`
  - `AA_PREFIX`
  - `IB_PREFIX`
  - `SYNTHETIC_ID`
  - `REQ_TIMEOUT`

- `Recommended`: use uppercase constants for:
  - path prefixes
  - environment-derived values
  - synthetic resource IDs
  - timeout values

### Functions

- `Mandatory`: functions use `camelCase`.
  Examples:
  - `createAgent`
  - `deleteBot`
  - `resolveAgencyId`
  - `usersListBody`

- `Recommended`: function names should describe behavior directly, especially in helpers.
  Prefer:
  - `createRole`
  - `deleteCustomUser`
  - `emptySegmentFilters`

### Classes

- `Mandatory`: classes use `PascalCase`.
  Current example:
  - `BotPenguinClient`

### Interfaces and types

- `Mandatory`: interfaces and type aliases use `PascalCase`.
  Examples:
  - `Envelope`
  - `RequestOptions`
  - `TestUserInfo`
  - `BotPenguinFixtures`
  - `DisposableUser`
  - `CreatedAgent`
  - `CreatedBot`

### Enums

- `Recommended`: no TypeScript `enum` declarations exist in the current codebase. If an enum is introduced later, prefer `PascalCase` enum names with `UPPER_SNAKE_CASE` or stable string members only when there is a clear reason.
- `Recommended`: prefer string literal unions or constants over adding enums unless reuse is real.

---

## 4. TypeScript Coding Standards

### Language style

- `Mandatory`: use TypeScript for maintained framework code and maintained tests.
- `Mandatory`: use `import`/`export` syntax in TypeScript files.
- `Mandatory`: use semicolons and single quotes, matching current source style.
- `Mandatory`: use strict TypeScript-compatible code; `tsconfig.json` has `strict: true`.

### Types

- `Mandatory`: use explicit interfaces for reusable shared shapes in `src/`.
- `Mandatory`: use `Record<string, unknown>` when response shapes are unstable or drift-prone.
- `Recommended`: prefer concrete interfaces for stable helper return values.
  Examples:
  - `CreatedAgent`
  - `CreatedBot`

- `Recommended`: use `unknown` rather than `any` when shape is uncertain.

### Generics

- `Mandatory`: `BotPenguinClient` methods use generic response typing and tests commonly pass explicit generic arguments.

### Example

```ts
const res = await api.get<Record<string, unknown>>('/customer');
expect(res.success).toBe(true);
```

---

## 5. Import And Export Conventions

### Imports

- `Mandatory`: place imports at the top of the file.
- `Recommended`: group imports in this order:
  1. Playwright imports
  2. local fixture import
  3. local helper imports
  4. local type-only imports

- `Recommended`: keep `type` imports explicit where appropriate.

### Existing inconsistency

One file currently imports `BotPenguinClient` after helper function declarations in [agency.spec.ts](/Users/relinns/Desktop/Automation Testing/Playwright API Automation/api-automation-playwright/tests/functional/user-service/agency.spec.ts:63). This should be treated as drift, not as the preferred style.

### Exports

- `Mandatory`: prefer named exports in repository TypeScript modules.
- `Mandatory`: the only current default export is `playwright.config.ts`, which is standard for Playwright config.
- `Recommended`: avoid introducing new default exports in helpers or test utilities.

### Example

```ts
export interface CreatedAgent {
  agentId: string;
  name: string;
}

export function createAgent(...) { ... }
```

---

## 6. File Organization Guidelines

### Test file structure

- `Mandatory`: file header comments document:
  - scope
  - spec/test-case source
  - environment notes
  - safety rules
  - drift notes where needed

- `Mandatory`: tests are grouped with `test.describe(...)`.
- `Mandatory`: helper functions, constants, and setup utilities are usually placed near the top of the file before `test.describe(...)` blocks.

- `Recommended`: keep this order inside test files:
  1. header block comment
  2. imports
  3. constants
  4. local helper functions
  5. `test.describe(...)` groups

### Source file structure

- `Mandatory`: `src/` files are small and focused.
- `Recommended`: keep one main responsibility per source file.

---

## 7. Playwright-Specific Conventions

## 7.1 API-only usage

- `Mandatory`: this repository uses Playwright for API testing only.
- `Mandatory`: do not introduce browser-centric patterns unless the repository explicitly evolves into UI testing.

## 7.2 Page Objects and components

- `Mandatory`: there are no Page Objects or UI components in the current framework.
- `Recommended`: do not create Page Objects for API tests.

## 7.3 Fixtures

- `Mandatory`: use shared fixtures from `src/core/fixtures.ts`.
- `Mandatory`: use:
  - `api` for read-only authenticated calls
  - `userFactory` for mutable and multi-user flows
  - `testUser` for simple single-user mutable flows

- `Mandatory`: do not mutate the shared seed account via `api`.

## 7.4 Test structure

- `Mandatory`: test names begin with a case ID such as `TC-USR-AUTH-007`.
- `Mandatory`: tags are appended inside the test title string.
- `Mandatory`: security tests commonly follow attacker/victim setup plus step-2 victim verification.

### Example

```ts
test('TC-AA-041: cross-tenant categories read 🔒 @smoke @functional @destructive', async ({ userFactory }, testInfo) => {
  // ...
});
```

## 7.5 Hooks

- `Mandatory`: there are no repository-wide `beforeEach`, `afterEach`, `beforeAll`, or `afterAll` patterns in the maintained suite.
- `Recommended`: prefer fixture-based setup and explicit per-test setup over hooks.
- `Recommended`: use local helper functions when setup repeats within one file.

## 7.6 Retries and timeouts

- `Mandatory`: global retries are configured in `playwright.config.ts` as `1`.
- `Mandatory`: global timeout is `30_000`.
- `Mandatory`: per-test timeouts are increased with `testInfo.setTimeout(...)` when needed.

- `Recommended`: use longer timeouts only for:
  - cross-tenant tests
  - slow E2 endpoints
  - known hanging surfaces

## 7.7 Waits

- `Mandatory`: no UI waits or locator waits are used in the maintained suite.
- `Mandatory`: do not add arbitrary sleep-based waits.
- `Recommended`: for unstable endpoints, use bounded request patterns such as `Promise.race(...)` with a timeout guard instead of passive waiting.

## 7.8 Assertions

- `Mandatory`: use Playwright `expect(...)`.
- `Mandatory`: choose assertions based on actual service response shape.
- `Mandatory`: for raw unauthenticated checks, use direct `response.status()`.
- `Mandatory`: for envelope-based checks, assert `success`, `code`, and data shape as appropriate.

## 7.9 Locators and selectors

- `Mandatory`: selector conventions are not applicable to the current maintained codebase because it is API-only.
- `Mandatory`: do not invent locator standards as if UI tests already exist.
- `Recommended`: if UI testing is added in the future, create a separate selector policy instead of extending this file silently.

---

## 8. Test Tagging Conventions

### Current tags actively used

- `Mandatory`: preserve these primary tags for new tests when applicable:
  - `@functional`
  - `@smoke`
  - `@destructive`
  - `@security`
  - `@p0`

### Tag meanings

| Tag | Meaning |
|---|---|
| `@functional` | designed API test case |
| `@smoke` | fast/high-value coverage |
| `@destructive` | creates or mutates data |
| `@security` | security-focused probe |
| `@p0` | highest-priority risk/coverage |

### Inconsistencies

- `Recommended`: avoid copying ad hoc tags such as `@relinns`, `@example`, `@12345`, `@evil`, or `@cron-exposure` into new tests unless there is a file-specific reason.

---

## 9. Commenting And Documentation Guidelines

### File headers

- `Mandatory`: keep the multi-line header block style for complex test files.
- `Mandatory`: document safety and spec-drift context at the file level when it affects many tests.

### Inline comments

- `Mandatory`: comments should explain observed behavior, environment drift, safety constraints, or non-obvious reasoning.
- `Recommended`: avoid comments that only restate obvious code.

### Documentation style

- `Mandatory`: use comments to preserve live E2 discoveries that would otherwise be rediscovered repeatedly.

### Example

```ts
// SPEC-DRIFT: GET /custom-user/{id} returns HTTP 200 but envelope.success=false even for a valid id.
```

---

## 10. Error Handling Conventions

### In source utilities

- `Mandatory`: throw explicit `Error` instances when a helper cannot safely continue.
- `Mandatory`: include route and message context where helpful.

### In tests

- `Mandatory`: use `test.skip(...)` when a prerequisite or environment capability is missing.
- `Mandatory`: use `test.fail(...)` for known expected-fail bugs.
- `Mandatory`: use `finally` or best-effort cleanup helpers for teardown.

### Best-effort cleanup

- `Mandatory`: cleanup helpers may swallow exceptions when teardown failure should not hide the main test result.

### Example

```ts
async function deleteRole(client: BotPenguinClient, roleId: string): Promise<void> {
  try {
    await client.delete(`/role/${roleId}`);
  } catch {
    // ignore
  }
}
```

---

## 11. Logging Conventions

### Current logging pattern

- `Mandatory`: never log bearer tokens or passwords.
- `Mandatory`: request logging in `BotPenguinClient` is limited to method, path, and status.
- `Mandatory`: teardown warnings use `console.warn(...)` when cleanup may have stranded data.

### Preferred logging approach

- `Mandatory`: prefer `testInfo.annotations` for test evidence instead of noisy console output.
- `Recommended`: use `console.log` or `console.warn` only in framework-level utilities or teardown warnings where annotations are not available.

---

## 12. Async/Await Usage Guidelines

- `Mandatory`: use `async`/`await`; promise chains are not the repository standard.
- `Mandatory`: dispose request contexts with `await ctx.dispose()`.
- `Mandatory`: `await` all API operations unless intentionally fire-and-forget is explicitly justified.
- `Recommended`: use `try/finally` when a test allocates resources that must be cleaned up.
- `Recommended`: use `Promise.race(...)` only for explicit timeout guarding, not for general control flow.

---

## 13. Utility And Helper Usage Conventions

### Preferred reuse order

- `Mandatory`: check existing utilities before creating new ones.
- `Mandatory`: prefer:
  - `BotPenguinClient`
  - `userFactory`
  - `testUser`
  - `createAgent` / `deleteAgent`
  - `createBot` / `deleteBot`
  - `usersListBody`
  - `emptySegmentFilters`

### Helper creation rule

- `Recommended`: create a helper only when:
  - the contract is drift-prone
  - the setup/teardown is repeated
  - the logic will be reused

- `Recommended`: do not add helpers for trivial one-off payloads.

---

## 14. Test Data Management Conventions

- `Mandatory`: all mutable tests should use disposable `qa-auto-*` resources.
- `Mandatory`: use timestamp-based unique names.
- `Mandatory`: the shared `QA_TOKEN` account is read-only.
- `Mandatory`: do not delete or mutate Root Agency or real shared QA entities.
- `Mandatory`: security victim entities must also be disposable unless the test explicitly documents a safer non-destructive alternative.

### Naming pattern

```ts
const ts = Date.now();
const email = `qa-auto-cust004-${ts}@relinns.com`;
```

### Cleanup

- `Mandatory`: delete what the test creates whenever feasible.
- `Recommended`: if cleanup can fail due to server drift or auth invalidation, handle it gracefully and log enough evidence.

---

## 15. Configuration Management

- `Mandatory`: runtime environment is configured through `playwright.config.ts` and `.env`.
- `Mandatory`: base URL comes from `process.env.E2_BASE_URL` with fallback to E2.
- `Recommended`: keep per-file `BASE_URL` constants derived from env in files that need raw request contexts.

### Current global config facts

- timeout: `30_000`
- retries: `1`
- workers: `4`
- reporters:
  - HTML
  - JUnit XML
  - line

### Recommendation

- `Recommended`: avoid duplicating configuration logic in tests unless the test specifically needs a raw context or alternate token.

---

## 16. Environment Variable Conventions

### Current variables actually used

- `Mandatory`: use these environment variables as documented in code and docs:
  - `E2_BASE_URL`
  - `QA_TOKEN`
  - `QA_AGENCY_TOKEN`
  - `QA_AGENCY_ID`

### Rules

- `Mandatory`: treat all token values as secrets.
- `Mandatory`: never commit `.env`.
- `Mandatory`: fail fast in shared utilities when required env vars are missing and the test cannot proceed safely.

### Current inconsistency

- `Recommended`: prefer `process.env.QA_AGENCY_ID ?? '614c81464774d71b1fad621f'` over hard-coding the agency ID repeatedly.
Some files still inline the literal value directly.

---

## 17. API Testing Conventions

### Client usage

- `Mandatory`: use `BotPenguinClient` for normal authenticated requests.
- `Mandatory`: use direct Playwright request contexts when:
  - checking no-token behavior
  - checking malformed-token behavior
  - handling non-envelope or plain-text responses

### Response handling

- `Mandatory`: do not assume all services share exactly the same envelope shape.
- `Mandatory`: assert observed live behavior, not theoretical spec behavior, when the two diverge.
- `Mandatory`: record `spec-drift` when live behavior differs materially from the documented contract.

### Security-finding discipline

- `Mandatory`: only annotate `security-finding` when victim impact is verified.
- `Mandatory`: suspicious success without verified impact should be recorded as `observed`.

### Example

```ts
if (attackRes.success && !stillExists) {
  testInfo.annotations.push({
    type: 'security-finding',
    description: 'CONFIRMED: cross-tenant delete removed victim resource.',
  });
}
```

---

## 18. Code Formatting And Linting

### Current repository truth

- `Mandatory`: there is no checked-in ESLint or Prettier configuration.
- `Mandatory`: there are no npm scripts for linting or formatting.

### Derived formatting standard

Use the existing source style for new code:

- `Mandatory`: 2-space indentation
- `Mandatory`: single quotes
- `Mandatory`: semicolons
- `Mandatory`: trailing commas in multiline objects/arrays where consistent with current code
- `Mandatory`: blank lines between logical sections

### Recommendation

- `Recommended`: do not introduce a formatting style that conflicts with the current code just because no formatter is enforced yet.

---

## 19. Reusability And DRY Principles

- `Mandatory`: centralize truly shared setup in fixtures or helper modules.
- `Recommended`: keep test intent visible; do not over-abstract every request.
- `Recommended`: only extract when it improves reuse, reliability, or readability.

### Current repository pattern

Good shared abstractions already exist for:

- auth + request transport
- disposable user lifecycle
- live-working create/delete contracts for bots and agents
- complex inbox payload builders

---

## 20. Performance And Maintainability Guidelines

- `Mandatory`: keep smoke tests lean and high-signal.
- `Mandatory`: avoid unnecessary disposable-user creation for read-only tests.
- `Recommended`: use `api` for safe reads to reduce setup cost.
- `Recommended`: isolate slow or hanging endpoints with bounded timeout patterns.
- `Recommended`: preserve small focused helpers over large generic abstractions.

### Maintainability rule

- `Mandatory`: when the live API drifts from the spec, document the drift in comments and/or annotations rather than hiding it in unexplained assertions.

---

## 21. Security-Related Coding Practices

- `Mandatory`: never log secrets.
- `Mandatory`: never mutate shared seed accounts through `api`.
- `Mandatory`: use synthetic or disposable IDs for destructive authz probes where possible.
- `Mandatory`: verify victim-side state before claiming a confirmed vulnerability.
- `Mandatory`: prefer disposable tenant A/B patterns for cross-tenant tests.

### Current security annotation vocabulary

- `observed`
- `spec-drift`
- `security-finding`

Use these consistently.

---

## 22. Git, Branch, Commit, And PR Conventions

### Commit messages observed in repo

- `feat: ...`
- `docs: ...`
- `merge: ...`

### Standard to follow

- `Recommended`: use concise scoped commit messages in the same style.
  Examples:
  - `feat: add user-service permissions coverage`
  - `fix: reuse bot helper for verified payload`
  - `docs: add conventions reference`

### Branch and PR conventions

- `Mandatory`: no checked-in branch naming or PR template conventions were found.
- `Recommended`: keep changes scoped and explain verification clearly when preparing a PR or handoff.

---

## 23. Common Anti-Patterns To Avoid

- `Mandatory`: do not mutate the `api` fixture account.
- `Mandatory`: do not assume OpenAPI docs are correct when live E2 behavior differs.
- `Mandatory`: do not call a suspicious response a security finding without impact verification.
- `Mandatory`: do not add browser-only patterns into API tests.
- `Recommended`: do not duplicate fixture logic in test files unless a file truly needs a special-case flow.
- `Recommended`: do not copy ad hoc tags into new code.
- `Recommended`: do not place imports below executable code.

---

## 24. Recommended Standard Where The Repo Is Inconsistent

### Import placement

- Current state: almost all files keep imports at the top, but there is at least one exception.
- Standard to adopt: `Recommended` imports must stay at the top of the file.
- Why: it improves readability and avoids hidden dependency drift.

### `expect` import source

- Current state: most tests import `expect` directly from `@playwright/test`, even though `src/core/fixtures.ts` re-exports `expect`.
- Standard to adopt: `Recommended` import `expect` directly from `@playwright/test` and import `test` from `src/core/fixtures`.
- Why: that is the dominant pattern already in use and keeps Playwright assertion origin explicit.

### Agency ID handling

- Current state: some files use `process.env.QA_AGENCY_ID`, some hard-code the ID literal.
- Standard to adopt: `Recommended` prefer env-driven constants with the existing fallback literal only when needed.
- Why: it keeps tests portable while preserving current E2 defaults.

### Hooks

- Current state: maintained tests avoid hooks and rely on fixtures + local helpers.
- Standard to adopt: `Recommended` continue preferring fixtures and explicit setup over hooks.
- Why: that is the clearest pattern in the current suite and avoids hidden shared state.

---

## 25. Quick Examples

### Example: standard import layout

```ts
import { request as pwRequest, expect } from '@playwright/test';
import { test } from '../../../src/core/fixtures';
import { createAgent, deleteAgent, AA_PREFIX } from '../../../src/helpers/agent-helpers';
import type { BotPenguinClient } from '../../../src/core/client';
```

### Example: standard test header

```ts
/**
 * @functional
 *
 * Layer-2 functional tests for user-service / authentication
 *
 * HARD SAFETY: mutations run on factory-created users only.
 */
```

### Example: standard cleanup shape

```ts
let agentId: string | undefined;
try {
  const agent = await createAgent(userA.client, `qa-auto-agent-${Date.now()}`);
  agentId = agent.agentId;
  expect(agentId).toBeTruthy();
} finally {
  if (agentId) await deleteAgent(userA.client, agentId);
}
```

### Example: standard observed behavior annotation

```ts
testInfo.annotations.push({
  type: 'observed',
  description: `status=${res.code} success=${res.success}`,
});
```

---

## 26. Final Working Rules

If you are adding or modifying code in this repository:

1. Use the fixture layer before writing custom auth/setup.
2. Prefer TypeScript under `tests/functional/`.
3. Reuse helpers when the contract is already encoded.
4. Preserve the safety model around `QA_TOKEN`, `QA_AGENCY_TOKEN`, and disposable users.
5. Record live behavior honestly, especially when the API drifts from spec.
6. Keep tests explicit, cleanup-focused, and evidence-rich.
