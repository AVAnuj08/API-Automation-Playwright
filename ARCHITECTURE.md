# Architecture Overview

This repository is an API automation framework for BotPenguin's E2 environment. It uses Playwright Test as the execution engine, TypeScript for the maintained API suites, and a small set of shared helpers to keep destructive API tests isolated and repeatable.

The architecture is intentionally simple:

```text
npm script
  -> Playwright runner
    -> playwright.config.ts
      -> environment variables from .env
      -> project selection
      -> shared request defaults / reporters / workers
    -> test files
      -> src/core/fixtures.ts
        -> BotPenguinClient
          -> E2 REST APIs
      -> src/helpers/*-helpers.ts
        -> verified service-specific request contracts
```

## Purpose And Scope

The framework exists to test backend API behavior, not UI behavior. It is aimed at:

- Functional API testing for key BotPenguin services
- Security-oriented checks such as auth rejection and cross-tenant access probes
- Regression protection for known live contracts on E2
- Documentation of observed server behavior when the live API differs from the OpenAPI specs

Based on the current repository state, active TypeScript coverage exists in `tests/functional/` and broad service smoke folders under `tests/<service>/smoke/`, including:

- `user-service`
- `bot-builder-service`
- `ai-agent-automation-service`
- `inbox-service`
- `subscription-v2`
- `messaging`, `messaging-automation`, `integration`, and `upload`

## Runtime Architecture

### 1. Test Runner Layer

`package.json` exposes a small set of entry points:

- `npm test` runs the full Playwright suite
- `npm run check` runs the lightweight local quality gate
- `npm run typecheck` runs TypeScript compile checking without emitting files
- `npm run test:list` lists configured Playwright tests without executing live API calls
- `npm run test:smoke` runs all `@smoke` tagged tests
- `npm run test:smoke:service` runs the `smoke` Playwright project
- `npm run test:functional` runs the `functional` project
- `npm run test:e2e` runs the `e2e` project
- `npm run test:service-structure` runs older JavaScript tests under `tests/user/**` and `tests/inbox/**`

`playwright.config.ts` is the runtime control plane. It defines:

- Global timeout and retry policy
- Parallel worker count
- Reporters:
  - HTML report in `playwright-report/`
  - JUnit XML in `reports/playwright/junit.xml`
  - JSON report in `reports/playwright/results.json`
  - custom API pipeline reporter for compact terminal summaries
- Default `baseURL` from `E2_BASE_URL`, with fallback to `https://e2-api.botpenguin.com`
- Four Playwright projects:
  - `functional`
  - `e2e`
  - `smoke`
  - `service-structure`

### 2. Client Layer

`src/core/client.ts` contains `BotPenguinClient`, the shared HTTP abstraction used by the TypeScript tests.

Its responsibilities are:

- Add `Authorization: Bearer <token>` and JSON headers
- Build URLs relative to the configured base URL
- Send `GET`, `POST`, `PUT`, and `DELETE` requests through Playwright's `APIRequestContext`
- Parse BotPenguin-style response envelopes
- Log request method, path, and HTTP status without exposing tokens
- Provide `assertOk()` for envelope-level success checks

This client is intentionally thin. It does not try to hide service differences; it standardizes transport concerns and leaves service behavior to tests and helpers.

### 3. Fixture Layer

`src/core/fixtures.ts` is the most important architectural boundary in the repository. It separates safe read-only access from destructive test execution.

It provides three fixtures:

- `api`
  - Authenticated through `AuthHelper` using shared seed credentials
  - Worker-scoped, so each Playwright worker reuses one in-memory token until refresh is needed
  - Intended for read-only checks against the shared seed account
- `userFactory`
  - Creates disposable customer users through `POST /customer` using agency credentials from `QA_AGENCY_EMAIL` / `QA_AGENCY_USERNAME` and `QA_AGENCY_PASSWORD`
  - Logs in through `AuthHelper`
  - Returns a dedicated authenticated client for the new user
  - Tracks created users and deletes them during teardown
- `testUser`
  - Convenience wrapper around `userFactory('fixture')`

This fixture design is what makes parallel functional testing possible in a shared E2 environment. Tests can mutate data without touching long-lived QA accounts, and cleanup is centralized instead of being reimplemented in every spec.

### 4. Service Helper Layer

The helper files under `src/helpers/` capture live, verified contracts that are known to work on E2:

- `src/helpers/agent-helpers.ts`
- `src/helpers/bot-helpers.ts`
- `src/helpers/inbox-helpers.ts`

These helpers are not generic SDKs. Their purpose is narrower and practical:

- Encode request bodies that have already been proven against the live service
- Hide known spec drift from individual tests
- Keep create/delete flows consistent across many specs

This is especially valuable in areas where the OpenAPI docs and live server behavior do not match.

### 5. Test Layer

The current test layout has mixed generations and execution shapes:

- Framework-focused TypeScript suite:
  - `tests/functional/<service>/*.spec.ts`
- Broad service smoke suites:
  - `tests/<service>/smoke/**/*.spec.ts`
- Legacy or placeholder JavaScript still wired into Playwright:
  - selected files under `tests/user/**` and `tests/inbox/**`

Within the TypeScript suites, each service folder groups tests by business area or endpoint family. The tests use:

- `api` for safe authenticated reads
- `userFactory` or `testUser` for destructive operations
- service helpers when the live request contract is non-obvious

The suite is also used for security-focused assertions, not just happy paths. Several specs explicitly probe:

- no-token behavior
- cross-tenant reads and writes
- mass-assignment risks
- delete and cleanup safety

## Request And Data Flow

The most important lifecycle in the repo is the disposable-user flow:

```text
Test
  -> userFactory()
    -> agency-authenticated POST /customer
    -> login via POST /auth/login
    -> BotPenguinClient bound to the new user's token
    -> test performs API calls
    -> fixture teardown DELETE /customer/{userId}
```

This pattern gives the suite isolation without needing a dedicated environment per test run.

For read-only tests, the shorter flow is:

```text
Test
  -> api fixture
    -> AuthHelper login with shared seed credentials
    -> BotPenguinClient with AuthHelper-managed token
    -> GET/list/read endpoints on E2
```

## Directory Responsibilities

Current repository responsibilities, based on checked-in files:

- `src/`
  - shared runtime code for API access, fixtures, and service helpers
- `tests/functional/`
  - framework-focused and maintained functional specs
- `tests/<service>/smoke/`
  - service smoke suites runnable through the `smoke` project and GitLab pipeline
- `tests/user/` and `tests/inbox/`
  - user and inbox service tests, including legacy-compatible paths
- `docs/test-cases/`
  - markdown test case design artifacts by service
- `plans/`
  - phased execution plans
- `README-suite.md`
  - operational quick start for running the suite
- `DEVELOPER-GUIDE.md`
  - onboarding-oriented explanation of how the framework works
- `DECISIONS.md`
  - locked project-level testing decisions
- `STRATEGY.md`
  - broader multi-layer testing strategy for the program, beyond only the checked-in TypeScript tests
- `.gitlab-ci.yml`
  - GitLab smoke test and email summary pipeline

## Architectural Characteristics

The current architecture has a few clear strengths:

- Low ceremony: only a small number of shared abstractions
- Good safety model for a shared QA environment
- Strong bias toward observed live contracts over speculative spec correctness
- Easy extension model: add a helper when a service contract is tricky, otherwise write plain specs
- Playwright fixtures make auth, setup, and cleanup reusable without introducing a large framework

## Observations And Drift

A few things are worth documenting because they affect how new work should be understood:

- The repository contains framework-focused functional specs, broad service smoke suites, and a small amount of older JavaScript. This is a transitional architecture, not a fully unified one.
- `playwright.config.ts` defines an `e2e` project, but no `tests/e2e/` files are currently present in the checked-in tree.
- Strategy documents describe a larger long-term platform including contract testing and load testing, but the code currently present in this repo is primarily the Playwright API layer.
- Some docs describe directories such as `test-cases/` or `specs/`, while the current visible tree uses `docs/test-cases/` and does not show a checked-in `specs/` folder.
- `tsconfig.json` uses repository-local module resolution. Runtime API routing belongs to Playwright's `baseURL`, not TypeScript module resolution.

These are not necessarily problems, but they do mean the documentation set reflects both current implementation and planned architecture.

## How To Extend The Architecture

The existing design suggests a straightforward path for new work:

1. Add or update a test case document in `docs/test-cases/` when the behavior needs to be defined first.
2. Add a helper under `src/` only when a service needs shared contract knowledge or repeated create/delete flows.
3. Prefer `userFactory` for any mutating test.
4. Keep `api` reserved for read-only checks on the shared QA account.
5. Put framework-level functional coverage in `tests/functional/<service>/`, and extend `tests/<service>/smoke/` when the work belongs to the current service smoke pipeline.
6. Treat spec drift as first-class information: document it in the spec and helper rather than hiding it.

## Summary

At its core, this repository is a Playwright-powered API test harness with three architectural pillars:

- a thin authenticated client
- a strong fixture-based test data isolation model
- service helpers that preserve proven live contracts

That combination keeps the framework practical for a shared staging environment while still supporting deeper functional and security testing.
