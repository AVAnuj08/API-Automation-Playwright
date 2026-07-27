# [AGENTS.md](http://AGENTS.md)

This file is the single source of truth for AI coding agents working in this repository. Read it before making changes.

Before executing any actions in this repository, also read and use these companion references:

- `ARCHITECTURE.md` for the current framework structure and runtime boundaries
- `CONVENTIONS.md` for coding, naming, and repository working conventions
- `docs/test-cases/` for manual API test cases that should drive test implementation when relevant to the user query
- `docs/api-documentation/` for API-level documentation that should be treated as the documentation source of truth when relevant to the user query

---

## 1. Project Overview

### What this repository is

This repository is an API automation framework for BotPenguin backend services. It uses Playwright Test as an API runner, not as a browser automation framework.

The current checked-in implementation focuses on:

- TypeScript-based API tests under `tests/functional/` and service smoke folders under `tests/<service>/smoke/`
- Shared request/fixture utilities under `src/`
- Service-specific helper modules for proven live contracts
- GitLab smoke execution and report/email artifacts
- Documentation and planning artifacts describing current coverage and future expansion



### What this repository is not

- It is not a UI automation framework
- It does not currently implement Page Objects
- It does not currently contain active `tests/e2e/` specs, even though an `e2e` Playwright project exists in config
- It does not currently contain an ESLint or Prettier configuration
- It does not currently contain a dedicated contract-testing or load-testing implementation



### Primary goals

- Validate live API behavior against the E2 environment
- Catch regressions in key backend flows
- Document spec drift between OpenAPI expectations and observed live behavior
- Exercise authorization, tenant isolation, and security-sensitive scenarios



### Target environment

- E2 only: `https://e2-api.botpenguin.com`

This repository assumes a shared QA environment and is designed to avoid damaging shared accounts or shared data.

---



## 2. Tech Stack And Dependencies

### Core stack


| Item            | Current usage                                 |
| --------------- | --------------------------------------------- |
| Node.js         | Runtime for Playwright and TypeScript         |
| TypeScript      | Main language for the maintained test suite   |
| Playwright Test | Test runner and HTTP client                   |
| dotenv          | Loads `.env` values in `playwright.config.ts` |




### Important dependencies from `package.json`


| Package            | Purpose                               |
| ------------------ | ------------------------------------- |
| `@playwright/test` | Runner, assertions, APIRequestContext |
| `typescript`       | TS compiler and type-checking support |
| `dotenv`           | Environment variable loading          |
| `@types/node`      | Node type definitions                 |




### Observed configuration facts

- `playwright.config.ts` sets:
  - timeout: `30_000`
  - retries: `1`
  - workers: `4`
  - reporters: `html`, `junit`, `json`, and a custom API pipeline reporter
- `tsconfig.json` is strict and targets `ES2020`
- `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` is used in npm scripts because this is API-only



### Important configuration boundary

`tsconfig.json` uses repository-local module resolution. Playwright's runtime API base URL is configured separately in `playwright.config.ts` through `E2_BASE_URL`, with a fallback to `https://e2-api.botpenguin.com`.

---



## 3. Repository Structure

### High-level layout


| Path                   | Purpose                                                 |
| ---------------------- | ------------------------------------------------------- |
| `src/`                 | Shared runtime utilities, fixtures, and service helpers |
| `tests/functional/`    | Maintained TypeScript functional and framework-focused specs |
| `tests/<service>/smoke/` | Broad service smoke suites wired through the `smoke` Playwright project |
| `tests/user/`          | User-service smoke/regression tests and legacy-compatible structure |
| `tests/inbox/`         | Inbox smoke/regression tests and legacy-compatible structure |
| `docs/`                | Documentation source of truth for API coverage inputs   |
| `docs/test-cases/`     | Test-case design and planning documents                 |
| `docs/api-documentation/` | API-level documentation and endpoint references      |
| `plans/`               | Phase-based execution plans                             |
| `playwright.config.ts` | Global Playwright runtime configuration                 |
| `package.json`         | Scripts and dependencies                                |
| `README.md`            | General project overview                                |
| `README-suite.md`      | Practical runbook for the suite                         |
| `DEVELOPER-GUIDE.md`   | Onboarding and framework walkthrough                    |
| `ARCHITECTURE.md`      | Current architecture summary                            |
| `CONVENTIONS.md`       | Coding and repository conventions                       |
| `STRATEGY.md`          | Broader testing strategy and future-state roadmap       |
| `.gitlab-ci.yml`       | GitLab smoke test and email summary pipeline            |




### `src/` responsibilities


| File                   | Responsibility                                           |
| ---------------------- | -------------------------------------------------------- |
| `src/core/client.ts`        | Thin authenticated API client wrapper                    |
| `src/core/fixtures.ts`      | Shared Playwright fixtures and disposable user lifecycle |
| `src/helpers/agent-helpers.ts` | Verified AI-agent helper contracts                       |
| `src/helpers/bot-helpers.ts`   | Verified bot-builder helper contracts                    |
| `src/helpers/inbox-helpers.ts` | Shared inbox request-body builders                       |




### Current test layout


| Folder                         | Current focus                                                            |
| ------------------------------ | ------------------------------------------------------------------------ |
| `tests/functional/`            | Framework-focused and maintained functional specs                        |
| `tests/user/smoke/`            | User-service smoke coverage                                              |
| `tests/inbox/smoke/`           | Inbox-service smoke coverage                                             |
| `tests/bot-builder/smoke/`     | Bot-builder and admin smoke coverage                                     |
| `tests/ai-agents-automation/smoke/` | AI-agent automation smoke coverage                                  |
| `tests/subscription-v2/smoke/` | Subscription v2 smoke coverage                                           |
| Other `tests/<service>/smoke/` folders | Additional service smoke coverage such as upload, messaging, and integration |




### Transitional state

This repository currently has mixed generations and structures:

- Maintained TypeScript tests in `tests/functional/`
- Broad TypeScript smoke suites under `tests/<service>/smoke/`
- A small amount of legacy or placeholder JavaScript still wired into Playwright

When adding new work, prefer TypeScript and follow the closest existing service structure. Use `tests/functional/` for framework-level or explicitly functional-suite work, and use `tests/<service>/smoke/` when extending the current service smoke pipeline.

### Documentation source of truth

The `docs/` folder is a required reference area for agents before implementing tests from a user request.

- `docs/test-cases/` contains the manual API test cases
- `docs/api-documentation/` contains API-level documentation

When a user asks to add, update, or expand API coverage, use these folders as the primary documentation source of truth for deciding what to implement, while still validating behavior against the live framework conventions and existing helpers.

Manual test-case tables under `docs/test-cases/` must include an `Is Automated` column. Whenever a test case is automated, update its manual test-case row to `Yes` in that column as part of the same change.

---



## 4. Framework Architecture

### Execution model

The runtime flow is:

```text
npm script
  -> Playwright runner
    -> playwright.config.ts
      -> load .env
      -> choose project
      -> configure workers/timeouts/reporters
    -> test file
      -> shared fixture setup from src/core/fixtures.ts
      -> API calls through BotPenguinClient
      -> service helper use where needed
      -> fixture teardown and report generation
```



### Core architectural boundaries



#### 1. `BotPenguinClient` in `src/core/client.ts`

Use this as the standard request abstraction.

Responsibilities:

- inject bearer auth
- set JSON headers
- normalize relative URL building
- parse envelope-style JSON responses
- provide `get`, `post`, `put`, `delete`
- provide `rawGet` for unauthenticated probes or raw status checks
- log method, path, and status without logging tokens

Do not bypass this client in normal authenticated tests unless you specifically need:

- a raw unauthenticated request
- unusual request handling not supported by the wrapper
- direct control over an `APIRequestContext`



#### 2. Fixture layer in `src/core/fixtures.ts`

This is the most important safety boundary in the repo.

Fixtures:


| Fixture       | Use it for                                                                  |
| ------------- | --------------------------------------------------------------------------- |
| `api`         | Read-only calls using `QA_TOKEN`                                            |
| `userFactory` | Any test that needs one or more disposable users                            |
| `testUser`    | A single disposable user when naming/custom multi-user setup is unnecessary |




#### 3. Service helper layer

These helpers encode observed live contracts when the OpenAPI spec is unreliable.

Use existing helpers before inventing new setup logic.


| Helper file            | Prefer it for                                             |
| ---------------------- | --------------------------------------------------------- |
| `src/helpers/agent-helpers.ts` | create/delete AI agents, standard AI-agent request bodies |
| `src/helpers/bot-helpers.ts`   | create/delete bots, standard bot request body             |
| `src/helpers/inbox-helpers.ts` | segment filter bodies and inbox user-search bodies        |




### Design pattern summary

This repo prefers:

- thin shared infrastructure
- plain test specs over layered abstractions
- helper modules only where live API behavior is tricky or repeated
- explicit setup/verification/cleanup in the test file
- annotations for observed behavior rather than hiding drift

This repo does not currently use:

- Page Objects
- Locator abstractions
- UI models
- generic service SDK layers

---



## 5. Coding Standards And Naming Conventions

### General TypeScript style observed in repo

- Use `import` syntax in TypeScript tests
- Use explicit constants for base URLs and synthetic IDs when needed
- Use `Record<string, unknown>` when response shapes are unstable
- Use inline comments to capture observed live behavior and spec drift
- Use `expect(...)` directly from Playwright
- Keep helpers small and service-specific



### Naming conventions


| Item                           | Convention                                                            |
| ------------------------------ | --------------------------------------------------------------------- |
| Test files                     | `<domain>.spec.ts`                                                    |
| Test titles                    | Start with `TC-...` case ID                                           |
| Disposable user purpose string | short lower-case mnemonic such as `aa004`, `ib036a`, `cust012`        |
| Temporary variables            | `ts` for timestamp, `res` for response, `ctx` for raw request context |
| Shared path prefixes           | constants like `AA_PREFIX` and `IB_PREFIX`                            |
| Synthetic IDs                  | uppercase constants like `SYNTHETIC_ID` or `SYNTH_ID`                 |




### Test title pattern

Common pattern:

```ts
test('TC-AA-004: create agent (happy path) @smoke @functional @destructive', async ({ userFactory }) => {
  // ...
});
```



### Safety-oriented naming pattern

For multi-user security tests, use:

- `userA` = attacker / caller
- `userB` = victim / comparison tenant

This pattern appears consistently across security tests and should be preserved.

---



## 6. Playwright Framework Guidelines

### This is an API-only Playwright project

Do not introduce UI-centric Playwright patterns unless the repository explicitly evolves to include browser testing.

### Page Objects

- There are no Page Objects in the current repo
- Do not create Page Objects for API tests
- If a user asks for UI/browser automation later, that would be a new architectural direction, not an extension of the current pattern



### Fixtures



#### Prefer fixture usage over manual auth setup

Use:

- `api` for safe authenticated reads
- `userFactory` for mutations, isolation, or multi-user scenarios
- `testUser` for simple one-user destructive tests

Avoid duplicating disposable-user creation logic already present in `src/core/fixtures.ts` unless a spec requires a very specialized flow.

#### Agency auth in tests

- This framework does not store or rely on a checked-in `agencyToken` / `QA_AGENCY_TOKEN` for test specs
- Do not add `agencyToken` fallback logic inside test-case files
- For agency-authenticated tests, use `QA_AGENCY_EMAIL` or `QA_AGENCY_USERNAME` together with `QA_AGENCY_PASSWORD` via the existing auth helper patterns

### Helpers

Before writing repeated setup code, check:

- `src/helpers/agent-helpers.ts`
- `src/helpers/bot-helpers.ts`
- `src/helpers/inbox-helpers.ts`

Only create a new helper if:

- the request contract is non-trivial
- multiple specs need the same setup/teardown behavior
- the helper will remove duplicated, fragile logic



### Assertions



#### Use envelope-aware assertions

Patterns used in the repo:

- `expect(res.success).toBe(true)` for normal success flows
- `expect(res.success).toBe(false)` for negative flows
- `expect(res.code).toBe(...)` when the service returns an envelope `code`
- `expect(response.status()).toBe(...)` for raw unauthenticated or direct HTTP probes



#### Important nuance

Not all services behave the same way.

- Many user-service and bot-builder tests inspect `res.code`
- AI-agent tests explicitly note that some endpoints do not return a `code` field reliably

Do not assume all services expose the same response shape.

### Raw requests

Use direct `pwRequest.newContext()` or `api.rawGet()` only when needed, such as:

- no-token checks
- malformed token probes
- plain-text or non-envelope responses
- direct status-code verification before JSON parsing



### Timeouts

Increase timeout per test when needed using `testInfo.setTimeout(...)`.

Observed cases:

- cross-tenant tests often use `60_000` to `90_000`
- some flaky or slow E2 endpoints use custom timeouts

Do not increase global timeouts unless the whole suite truly needs it.

### Timeout guarding for risky endpoints

Some tests use:

```ts
await Promise.race([
  client.get('/some/endpoint'),
  new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), REQ_TIMEOUT)),
]);
```

Use this pattern for endpoints known to hang or behave unpredictably on E2, especially admin or vulnerability surfaces.

### Annotations

Use `testInfo.annotations.push(...)` heavily and consistently.

Current annotation types used in the repo include:

- `observed`
- `spec-drift`
- `security-finding`

Guidance:

- `observed`: record what the server actually did
- `spec-drift`: record mismatch between live behavior and documented/spec expectation
- `security-finding`: use only when you have confirmed real impact, not just a suspicious response



### Expected failures and skips

Use:

- `test.fail(...)` for known bugs where failing is currently expected
- `test.skip(...)` when setup failed, environment behavior blocks the case, or the route is absent on E2

Do not silently swallow important conditions. Record the reason.

---



## 7. Reusable Utilities And Existing Helpers

### Always check these first



#### `src/core/client.ts`

Preferred methods:

- `client.get<T>(path, opts?)`
- `client.post<T>(path, opts?)`
- `client.put<T>(path, opts?)`
- `client.delete<T>(path, opts?)`
- `client.rawGet(path, opts?)`
- `client.assertOk(envelope, expectedStatus?)`

Use this instead of rebuilding auth headers in normal tests.

#### `src/core/fixtures.ts`

Preferred patterns:

- `api` for read-only calls
- `userFactory('purpose')` for disposable users
- `testUser` for one-user mutation scenarios

Important behavior already implemented:

- `POST /customer` creation using agency credentials from `QA_AGENCY_EMAIL` / `QA_AGENCY_USERNAME` and `QA_AGENCY_PASSWORD`
- login using `POST /auth/login`
- canonical `userId` selection from login response
- teardown using `DELETE /customer/{userId}`

Do not duplicate this unless you need a deliberately custom flow.

#### `src/helpers/agent-helpers.ts`

Prefer:

- `AA_PREFIX`
- `agentCreateBody(...)`
- `createAgent(...)`
- `deleteAgent(...)`



#### `src/helpers/bot-helpers.ts`

Prefer:

- `botCreateBody(...)`
- `createBot(...)`
- `deleteBot(...)`

Important note:

`botCreateBody(...)` encodes a live-working request contract that differs from the spec. Reuse it instead of reconstructing bot payloads ad hoc.

#### `src/helpers/inbox-helpers.ts`

Prefer:

- `IB_PREFIX`
- `usersListBody(...)`
- `emptySegmentFilters()`

These helpers exist specifically because inbox request bodies are verbose and drift-prone.

### When to create a new helper

Create a helper only if all of these are true:

- the payload or flow is reused or likely to be reused
- the helper captures tricky live behavior or shared cleanup
- the helper reduces duplication without hiding important test intent

Do not create helpers for one-off trivial request bodies.

---



## 8. Test Organization And Tagging Strategy

### Current primary structure

The maintained suite is organized by service:

- `tests/functional/user-service/`
- `tests/functional/bot-builder-service/`
- `tests/functional/ai-agent-automation-service/`
- `tests/functional/inbox-service/`

Within a service, specs are grouped by endpoint family or business area.

### Core tags actually used and worth continuing


| Tag            | Meaning                                      |
| -------------- | -------------------------------------------- |
| `@functional`  | Standard tag for maintained designed tests   |
| `@smoke`       | Fast/high-value checks                       |
| `@destructive` | Creates or mutates data                      |
| `@security`    | Security-focused checks                      |
| `@p0`          | High-priority security or important coverage |




### Tags mentioned in docs but not actively implemented as main suite structure


| Tag         | Status                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------- |
| `@e2e`      | Mentioned in docs/config, but there are no checked-in `tests/e2e/` specs                          |
| `@contract` | Mentioned in docs/strategy, but no active contract-testing code is present in the checked-in tree |




### Ad hoc tags exist

The repo also contains ad hoc tags such as:

- `@relinns`
- `@example`
- `@12345`
- `@evil`
- `@cron-exposure`

These are not consistent framework-level tags. Do not copy them into new work unless the task explicitly requires continuity with an existing file's local convention.

### Recommended tagging rule for new tests

Default to:

- always include `@functional`
- add `@smoke` only for fast, high-value checks
- add `@destructive` for any mutation or created resource
- add `@security` only for genuine security-oriented probes
- add `@p0` sparingly for top-priority risk coverage

---



## 9. Commands And Reporting

### Commands that actually exist in `package.json`


| Command                          | Purpose                                                        |
| -------------------------------- | -------------------------------------------------------------- |
| `npm test`                       | Run full Playwright suite                                      |
| `npm run test:smoke`             | Run smoke-tagged tests                                         |
| `npm run test:functional`        | Run `functional` project                                       |
| `npm run test:e2e`               | Run `e2e` project                                              |
| `npm run test:service-structure` | Run legacy JS tests under `tests/user/**` and `tests/inbox/**` |




### Valid direct Playwright commands already aligned with repo usage


| Command                                                                    | Use case                |
| -------------------------------------------------------------------------- | ----------------------- |
| `npx playwright test tests/functional/user-service/authentication.spec.ts` | Run one file            |
| `npx playwright test --grep "@smoke"`                                      | Run by tag              |
| `npx playwright test --grep "TC-AA-004"`                                   | Run one case by case ID |
| `npx playwright show-report`                                               | Open latest HTML report |




### Commands that do not exist in this repo

Do not claim or document these as existing project commands:

- `npm run lint`
- `npm run format`
- `npm run build`
- `npm run typecheck`

If you need those capabilities in future work, add them explicitly rather than assuming they exist.

### Reports

Current report outputs:


| Output      | Path                           |
| ----------- | ------------------------------ |
| HTML report | `playwright-report/`           |
| JUnit XML   | `reports/playwright/junit.xml` |




### Install behavior

Current npm scripts set:

```bash
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
```

Preserve this unless the repo truly moves into browser testing.

---



## 10. CI/CD And Pipeline Considerations

### Current repo truth

There is no checked-in CI configuration file in the current repository tree.

### Documented project intent

`STRATEGY.md` and `DECISIONS.md` describe a GitLab CI direction, including:

- nightly report-style runs
- eventual MR gating
- JUnit output consumption



### How agents should treat CI information

- Treat GitLab CI as a documented target state, not as a checked-in current implementation
- Do not invent pipeline job names, stages, or scripts
- If asked to modify CI, first confirm whether the missing CI files should be created in this repo



### Reporting expectation

If you add or change tests, keep them compatible with:

- Playwright HTML reports
- JUnit XML generation at `reports/playwright/junit.xml`

---



## 11. Error Handling And Logging Conventions

### Logging conventions

Current code intentionally avoids logging secrets.

Rules:

- never log bearer tokens
- never log passwords
- do log HTTP method, route, and status when useful
- use annotations to capture observed behavior for later triage



### Error-handling style in tests

Observed patterns:

- cleanup in `finally`
- best-effort helper cleanup that does not crash the whole test when teardown fails
- `test.skip(...)` when prerequisites fail or the environment blocks the scenario
- `expect(...).not.toBeGreaterThanOrEqual(500)` in probes where exact behavior may drift but 5xx is unacceptable



### Security finding discipline

This is one of the most important repo conventions.

Only annotate `security-finding` when you have confirmed actual impact.

Good example:

- A cross-tenant write returned success
- You then verified the victim resource was actually modified or deleted

Bad example:

- A request returned 200
- You assumed that means impact without checking the victim side

If impact is uncertain, record it as `observed`, not `security-finding`.

---



## 12. Best Practices

### Do

- Read `src/core/fixtures.ts` before writing mutating tests
- Reuse `BotPenguinClient` and existing helpers
- Use disposable users for all mutations
- Keep the shared QA seed account read-only
- Record spec drift explicitly
- Use `testInfo.annotations` to preserve evidence
- Use `finally` for cleanup
- Use service-specific helper constants like `AA_PREFIX` and `IB_PREFIX`
- Keep test setup explicit and understandable
- Prefer the existing TypeScript functional suite structure



### Do not

- Mutate the shared seed account through `api`
- Introduce browser-only abstractions into API tests
- Hide environment instability behind vague assertions
- Add new framework commands that do not exist
- Invent CI details that are not checked in
- Add new generic abstractions without a real reuse case
- Log credentials or JWTs

---



## 13. Common Pitfalls And Anti-Patterns

### Pitfall: treating docs as more authoritative than live behavior

In this repo, live E2 behavior often differs from spec documentation. Tests are expected to capture that.

Do not blindly trust:

- planned directories mentioned in docs
- undocumented response fields
- expected status codes from a spec file not present in the checked-in tree



### Pitfall: bypassing fixtures for mutating tests

Avoid re-implementing user creation and cleanup when `userFactory` already exists.

### Pitfall: creating helpers too early

Do not turn every request body into a helper. Helpers exist here to encode tricky or reused contracts, not to wrap every endpoint.

### Pitfall: false-positive security findings

Never label a response as a confirmed vulnerability without victim-impact verification.

### Pitfall: copying ad hoc tags

Some files contain one-off tags. They are not a repository-wide standard.

### Pitfall: assuming the repo has UI testing structure

It does not. No Page Objects, no locators, no browser flows are active in the current codebase.

### Pitfall: assuming `tests/e2e/` exists because the config mentions it

It currently does not exist in the checked-in repository.

---



## 14. Rules For Modifying Existing Code Vs Creating New Code

### Prefer modifying existing code when

- the target service already has an appropriate spec file
- the required helper exists but needs a small extension
- the behavior belongs naturally in an existing service-focused spec



### Prefer creating new code when

- a new endpoint family clearly does not fit existing spec boundaries
- a new helper will genuinely be reused across multiple specs
- a new service area is being introduced under `tests/functional/`



### Modification rules

- preserve current safety conventions
- preserve existing tag style in the file unless it is clearly incorrect
- preserve annotation practices in security and drift-sensitive files
- do not refactor unrelated files while adding one test unless the user asked for cleanup



### When touching legacy JS tests

Be careful:

- they appear to be placeholders or older structure
- do not assume they reflect the preferred current framework style
- prefer not to expand them unless the task specifically targets legacy structure

---



## 15. Performance And Maintainability Guidelines

### Performance

- Keep smoke tests fast
- Use `api` for read-only checks where disposable-user setup is unnecessary
- Only create multiple users for tests that actually need isolation or attacker/victim modeling
- Use bounded request patterns for endpoints known to hang
- Respect that the suite runs in a shared E2 environment with `workers: 4`



### Maintainability

- Prefer small service-specific helpers over global abstractions
- Keep request bodies near the test unless reuse justifies extraction
- Use comments to explain live quirks, not obvious code
- Record drift with enough detail that the next person does not need to rediscover it
- Keep tests deterministic where possible by using timestamped resource names



### Deterministic naming

Current tests commonly use:

```ts
const ts = Date.now();
const name = `qa-auto-something-${ts}`;
```

Keep following this pattern for disposable resources in shared environments.

---



## 16. Git And Pull Request Conventions

### Observed commit style

Recent history includes messages like:

- `feat: ...`
- `docs: ...`
- `merge: ...`



### Recommended commit style

Prefer clear, scoped commit messages aligned with the existing style:

- `test: add inbox segment isolation checks`
- `fix: reuse bot helper for verified create payload`
- `docs: update AGENTS guidance for security annotations`
- `feat: add customer-service functional coverage`



### Branch and PR guidance

No checked-in PR template exists, so keep PR-level changes easy to review:

- keep changes scoped
- explain any spec drift you codified
- mention whether tests were run and which command was used
- call out environment limitations or skipped cases

Do not bundle unrelated refactors with test additions unless explicitly requested.

---



## 17. Planned / Not Yet Implemented

These are documented in repo docs but are not fully present in the checked-in implementation:

- active `tests/e2e/` coverage
- checked-in contract-testing implementation
- checked-in load-testing implementation
- checked-in GitLab CI pipeline definition
- checked-in mirrored `specs/` directory referenced by some docs

Agents should treat these as roadmap context, not as active repository capabilities.

---



## 18. Completion Checklist For AI Agents

Before considering any task complete, verify all applicable items below.

### Context and architecture

- Read this `AGENTS.md`
- Read `ARCHITECTURE.md` before executing actions so architectural boundaries guide the work
- Read `CONVENTIONS.md` before executing actions so naming and coding standards stay aligned
- Read the relevant files in `docs/test-cases/` before implementing API tests from a user request
- Read the relevant files in `docs/api-documentation/` before implementing API tests from a user request
- Confirm whether the work belongs in the maintained TypeScript suite or legacy structure
- Reuse existing helpers and fixtures where applicable



### Safety

- Did not mutate the shared `api` account in destructive tests
- Used `userFactory` or `testUser` for mutating flows
- Avoided logging tokens and passwords



### Code quality

- Followed existing naming and tagging conventions
- Kept helper additions small and justified
- Avoided inventing new architecture that does not exist in the repo



### Test logic

- Used the right assertion style for the service's actual response shape
- Added `testInfo.annotations` where observed behavior, spec drift, or security evidence matters
- Verified victim impact before labeling anything `security-finding`
- Added cleanup in `finally` or equivalent best-effort teardown



### Commands and verification

- Ran the most relevant Playwright command for the change when feasible
- If you could not run tests, stated that explicitly
- Did not claim commands exist when they do not



### Documentation

- Updated docs if the change materially affects framework usage or conventions
- Updated `docs/test-cases/` so any newly automated test case has `Is Automated` set to `Yes`
- Kept “current state” separate from “planned state”



### Final response

- Summarized what changed
- Reported what was verified
- Called out any residual risks, skips, or environment constraints

---



## 19. Quick Start Summary For Agents

If you only remember a few rules, remember these:

1. This is an API-only Playwright framework, not a UI framework.
2. Before executing actions, read `ARCHITECTURE.md`, `CONVENTIONS.md`, and the relevant files under `docs/`.
3. Treat `docs/test-cases/` as the source for manual API test cases and `docs/api-documentation/` as the source for API-level documentation when implementing user-requested coverage.
4. Use `src/core/fixtures.ts` and `src/core/client.ts` before writing custom setup.
5. Use `api` only for read-only work; use disposable users for mutations.
6. Reuse `agent-helpers`, `bot-helpers`, and `inbox-helpers` when relevant.
7. Record observed behavior and spec drift instead of hiding it.
8. Only call something a security finding when you proved real victim impact.
9. Prefer adding or updating TypeScript specs under `tests/functional/`.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
