# Developer Guide — BotPenguin API Automation Framework

> A practical onboarding guide for new developers joining this project.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Start Here First](#2-start-here-first)
3. [Entry Point](#3-entry-point)
4. [Folder Structure](#4-folder-structure)
5. [Main Files and Their Usage](#5-main-files-and-their-usage)
6. [Execution Flow](#6-execution-flow)
7. [Adding a New Test Case](#7-adding-a-new-test-case)
8. [Best Practices](#8-best-practices)

---

## 1. Project Overview

### What is this project?

This is an **API test automation framework** for the BotPenguin platform — a chatbot/AI-agent SaaS product. It runs automated checks against BotPenguin's REST APIs to verify that the backend services behave correctly.

It does **not** test a web UI. There are no browsers involved. Every test sends HTTP requests and validates JSON responses.

### Main Purpose

| Goal | Description |
|------|-------------|
| Functional testing | Verify each API endpoint accepts valid inputs and rejects invalid ones |
| Security testing | Ensure one user cannot read or modify another user's data (cross-tenant isolation) |
| Regression safety | Catch regressions when backend code changes |
| Spec validation | Confirm the live API matches its OpenAPI documentation |

### High-Level Architecture

```
Test Runner (Playwright)
    │
    ├── playwright.config.ts  ←  global settings (base URL, retries, workers)
    │
    ├── src/auth/auth-helper.ts    ←  login and token lifecycle management
    │
    ├── src/core/fixtures.ts       ←  shared test setup (HTTP client, test users)
    │
    ├── src/core/client.ts         ←  typed HTTP wrapper (BotPenguinClient)
    │
    ├── src/helpers/*-helpers.ts   ←  service-specific reusable CRUD helpers
    │
    └── tests/functional/     ←  test files, organised by microservice
```

The framework uses **Playwright Test** (originally a browser-testing tool) purely for its powerful API testing and fixture capabilities. No browser is downloaded or launched.

### Target Environment

All tests run against the **E2 (staging) environment**: `https://e2-api.botpenguin.com`

---

## 2. Start Here First

Before executing any actions in this repository, read these references first:

| File or folder | Why it matters |
|------|------|
| `AGENTS.md` | Repository operating rules for human contributors and AI coding agents |
| `ARCHITECTURE.md` | Current framework structure, runtime boundaries, and fixture/client responsibilities |
| `CONVENTIONS.md` | Naming, coding, and repository working conventions |
| `docs/test-cases/` | Manual API test cases that should drive implementation when a user asks for coverage |
| `docs/api-documentation/` | API-level documentation that should be treated as the documentation source of truth |

### Documentation source of truth

When a user asks to add, update, or expand API coverage:

1. Start with the relevant file in `docs/test-cases/` to understand the intended manual coverage.
2. Use `docs/api-documentation/` to understand the documented endpoint-level contract.
3. Then align the implementation with the live framework patterns in `src/core/fixtures.ts`, `src/core/client.ts`, and any existing service helpers.

This repo still expects tests to record observed live behavior and spec drift, but the `docs/` folder should be the first documentation reference for test intent and API details.

---

## 3. Entry Point

### Where does it all start?

When you run `npm test`, Node.js executes Playwright, which reads `playwright.config.ts` first.

```
npm test
  └── npx playwright test
        └── reads playwright.config.ts
              ├── discovers test files in configured Playwright projects
              ├── loads environment variables from .env
              └── runs test files using shared fixtures from src/core/fixtures.ts
```

### First Files Executed

1. **`playwright.config.ts`** — Playwright reads this before running anything. It defines base URL, timeouts, retries, worker count, and which folders contain tests.

2. **`src/core/fixtures.ts`** — Playwright automatically imports this for every test file that imports from it. It sets up the `api`, `userFactory`, and `testUser` fixtures before each test and tears them down after.

3. **Individual `.spec.ts` files** — Playwright runs each test file in `tests/functional/**/*.spec.ts`. These files describe the actual test cases.

---

## 4. Folder Structure

```
api-automation-playwright/
│
├── playwright.config.ts        ← Global Playwright configuration
├── package.json                ← npm scripts and dependencies
├── tsconfig.json               ← TypeScript compiler settings
├── .env                        ← Secret credentials (NOT in git)
│
├── src/                        ← Shared utilities (used by all tests)
│   ├── auth/
│   │   └── auth-helper.ts      ← Login and token lifecycle management
│   ├── core/
│   │   ├── client.ts           ← HTTP client wrapper
│   │   └── fixtures.ts         ← Playwright fixtures (test setup/teardown)
│   └── helpers/
│       ├── agent-helpers.ts    ← AI agent CRUD helpers
│       ├── bot-helpers.ts      ← Bot builder CRUD helpers
│       └── inbox-helpers.ts    ← Inbox service CRUD helpers
│
├── tests/
│   ├── functional/             ← Layer 2: designed API test cases
│   │   ├── user-service/       ← Tests for user auth, profiles, roles (21 files)
│   │   ├── bot-builder-service/← Tests for bots, flows, analytics (6 files)
│   │   ├── ai-agent-automation-service/ ← Tests for AI agents (4 files)
│   │   └── inbox-service/      ← Tests for inbox, tags, segments (3 files)
│   │
│   └── e2e/                    ← Layer 3: cross-service end-to-end flows (planned)
│
├── reports/                    ← Output reports and historical results
│   ├── PHASE1-REPORT.md        ← Per-phase completion summaries
│   ├── SECURITY-BUGS-*.md      ← Security vulnerabilities found during testing
│   ├── contract/               ← Schemathesis contract test results
│   └── playwright/             ← Playwright JUnit XML output (for CI)
│
├── plans/                      ← Phase execution planning documents
├── docs/                       ← Source-of-truth documentation inputs for coverage work
│   ├── test-cases/             ← Manual API test cases by service
│   └── api-documentation/      ← API-level documentation and endpoint references
│
├── AGENTS.md                   ← Repository rules for agents and contributors
├── ARCHITECTURE.md             ← Architecture and runtime boundaries
├── CONVENTIONS.md              ← Naming and coding conventions
├── STRATEGY.md                 ← Testing strategy and roadmap
├── DECISIONS.md                ← Architecture decisions log
└── README-suite.md             ← Quick-start reference (commands, fixtures, tags)
```

### What Goes Where — Summary

| Location | Contains |
|----------|----------|
| `src/` | Reusable code shared across all tests |
| `tests/functional/<service>/` | Test files for that specific microservice |
| `docs/test-cases/` | Manual API test case definitions |
| `docs/api-documentation/` | API-level documentation source of truth |
| `reports/` | Test results, phase summaries, security findings |
| `plans/` | Phase planning notes (not code) |
| `.env` | Secret tokens and base URL (never commit this) |

---

## 5. Main Files and Their Usage

### `playwright.config.ts` — Global Configuration

Controls how Playwright runs all tests.

Key settings:
- **Base URL:** `https://e2-api.botpenguin.com` (reads `E2_BASE_URL` from `.env`)
- **Timeout:** 30 seconds per test
- **Retries:** reads `PLAYWRIGHT_RETRIES` from `.env`, defaulting to 1
- **Workers:** reads `PLAYWRIGHT_WORKERS` from `.env`, defaulting to 4
- **Projects:** `functional`, `e2e`, and `service-structure` are defined in config, but the maintained suite currently lives under `tests/functional/`
- **Reporters:** Generates an HTML report and a JUnit XML file

---

### `src/core/client.ts` — BotPenguinClient

A typed HTTP wrapper that all tests use to make API calls. You never call Playwright's HTTP API directly — you always use this class.

```typescript
// Basic usage inside a test
const envelope = await api.get<UserProfile>('/customer');
const envelope = await api.post<Agent>('/ai-agents-automation/agents', {
  data: { name: 'My Agent', instruction: 'Help users' }
});
```

**Key methods:**

| Method | What it does |
|--------|-------------|
| `get<T>(path)` | GET request with auth header |
| `post<T>(path, { data })` | POST with JSON body and auth |
| `put<T>(path, { data })` | PUT with JSON body and auth |
| `delete<T>(path)` | DELETE with auth |
| `rawGet(path)` | GET **without** auth — used to test that 401 is returned |
| `assertOk(envelope, status?)` | Throws if `success` is false or status code mismatches |

**Every response follows the BotPenguin envelope format:**
```json
{
  "success": true,
  "message": "Fetched successfully",
  "code": 200,
  "data": { ... }
}
```

---

### `src/core/fixtures.ts` — Test Fixtures

Fixtures are pre-built test helpers that Playwright injects into every test automatically. Think of them like shared `beforeEach`/`afterEach` logic.

#### `api` fixture — Read-only HTTP client

A pre-authenticated `BotPenguinClient` using `AuthHelper` with `QA_EMAIL` and `QA_PASSWORD` from `.env`. Use this only for **read-only** calls (GET requests, list operations).

```typescript
test('list roles', async ({ api }) => {
  const envelope = await api.get('/role');
  expect(envelope.success).toBe(true);
});
```

> **Important:** The `api` fixture uses a shared QA seed account. Never use it for POST/PUT/DELETE — use `userFactory` instead.

#### `userFactory` fixture — Disposable test user factory

Creates a **fresh, isolated test user** for each test. After the test ends, the user is automatically deleted. This ensures tests never interfere with each other.

```typescript
test('create agent', async ({ userFactory }) => {
  const user = await userFactory('my-test-purpose');
  // user.api     → authenticated BotPenguinClient for this user
  // user.client  → same as user.api (alias)
  // user.userId  → the user's MongoDB _id
  // user.email   → qa-auto-my-test-purpose-<timestamp>@relinns.com
  // user.token   → Bearer JWT for this user

  const res = await user.client.post('/ai-agents-automation/agents', {
    data: { name: 'Test Agent', instruction: 'Help' }
  });
  expect(res.success).toBe(true);
  // Cleanup: user + agent deleted automatically after test
});
```

#### `testUser` fixture — Convenience single user

Shorthand for `userFactory`. Use it when you only need one user and do not need a custom purpose label.

```typescript
test('update profile', async ({ testUser }) => {
  const res = await testUser.api.put('/customer', { data: { name: 'New Name' } });
  expect(res.success).toBe(true);
});
```

---

### `src/helpers/agent-helpers.ts`, `src/helpers/bot-helpers.ts`, `src/helpers/inbox-helpers.ts` — Service Helpers

These files contain reusable functions for creating and deleting resources in each service. They encode the **verified, working API contracts** so each test does not have to rediscover them.

```typescript
// From agent-helpers.ts
import { createAgent, deleteAgent, AA_PREFIX } from '../../../src/helpers/agent-helpers';

const agent = await createAgent(user.client, 'My Agent Name');
// agent.agentId → use this ID in the test
await deleteAgent(user.client, agent.agentId); // cleanup
```

**Why use helpers?**
- The live API sometimes differs from its OpenAPI spec (spec drift)
- Helpers capture the correct, tested request body so tests do not break
- Avoids copying boilerplate into every test file

---

### `tests/functional/<service>/*.spec.ts` — Test Files

These are the actual test files. Each file tests one domain area of a microservice.

**Anatomy of a test file:**

```typescript
import { test, expect } from '@playwright/test';
import { createAgent, deleteAgent, AA_PREFIX } from '../../../src/helpers/agent-helpers';

// Every file starts with a describe block and a tag
test.describe('AI Agent Automation — agent CRUD @functional', () => {

  test('TC-AA-001: list agents returns paginated results @smoke @functional', 
    async ({ api }) => {
      const res = await api.get(`${AA_PREFIX}/agents?limit=10`);
      expect(res.success).toBe(true);
    }
  );

  test('TC-AA-004: create agent (happy path) @functional @destructive', 
    async ({ userFactory }, testInfo) => {
      const user = await userFactory('aa004');
      let agentId: string | undefined;
      try {
        const agent = await createAgent(user.client, `qa-auto-agent-${Date.now()}`);
        agentId = agent.agentId;
        expect(agentId).toBeTruthy();
      } finally {
        if (agentId) await deleteAgent(user.client, agentId);
      }
    }
  );

});
```

---

### `docs/test-cases/` and `docs/api-documentation/` — Coverage Inputs

These folders should be reviewed before implementing test coverage from a user request.

- `docs/test-cases/` contains the manual API test cases by service area
- `docs/api-documentation/` contains the API-level documentation and endpoint references

Use them as the documentation source of truth for deciding what to implement, then validate the implementation against the repository's actual fixtures, helpers, and observed live behavior.

---

## 6. Execution Flow

Here is what happens step-by-step when you run `npm test`:

```
1. npm test
   └── PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npx playwright test

2. Playwright reads playwright.config.ts
   ├── Loads .env (base URL, tokens, retries, workers)
   ├── Sets timeout = 30s and reads retries/workers from env
   └── Discovers all *.spec.ts files in tests/functional/

3. Playwright starts up to the configured worker count

4. Each worker picks a test file and runs it:
   a. Playwright loads src/core/fixtures.ts (imports it automatically)
   b. For each test in the file:
      i.   Fixture SETUP: 
           - `api` fixture creates a BotPenguinClient with AuthHelper-managed credentials
           - `userFactory` fixture prepares the factory function
      ii.  TEST BODY runs:
           - Calls API endpoints via BotPenguinClient
           - Asserts response fields with expect()
      iii. Fixture TEARDOWN:
           - All users created by userFactory are deleted
           - API context is closed

5. After all tests complete:
   ├── Playwright generates HTML report → playwright-report/index.html
   └── Playwright writes JUnit XML → reports/playwright/junit.xml
```

### Running Specific Tests

```bash
# Run all tests
npm test

# Run only smoke tests (fast health checks)
npm run test:smoke

# Run only functional tests
npm run test:functional

# Run tests for one service
npx playwright test tests/functional/ai-agent-automation-service/

# Run one specific test file
npx playwright test tests/functional/ai-agent-automation-service/agent.spec.ts

# Run tests matching a name pattern
npx playwright test --grep "TC-AA-004"

# Run with visible output (no parallelism)
npx playwright test --workers=1 --reporter=list
```

---

## 7. Adding a New Test Case

Follow these steps to add a test case for a new or existing API endpoint.

### Step 1 — Read the documentation sources first

Before choosing a spec file, review the relevant docs:

| What to read | Why |
|---------|-------------|
| `docs/test-cases/<service>_test_cases.md` | Understand the intended manual API scenarios and TC coverage |
| `docs/api-documentation/` | Understand the documented API behavior and endpoint contract |
| `AGENTS.md`, `ARCHITECTURE.md`, `CONVENTIONS.md` | Align the implementation with repo workflow, structure, and coding conventions |

If the docs and live behavior do not match, implement the most appropriate test for the user request, then record the observed drift in the test using annotations or comments where useful.

### Step 2 — Identify the right spec file

Find the spec file for the service you are testing:

| Service | Spec folder |
|---------|-------------|
| User auth, profiles, roles | `tests/functional/user-service/` |
| Bots and flows | `tests/functional/bot-builder-service/` |
| AI agents | `tests/functional/ai-agent-automation-service/` |
| Inbox, tags, segments | `tests/functional/inbox-service/` |

Pick the most relevant `.spec.ts` file within that folder. For example, if you are adding a test for AI agent **training**, open `tests/functional/ai-agent-automation-service/training.spec.ts`.

### Step 3 — Check for existing helpers

Before writing raw API calls, check if a helper already exists in `src/`:

```bash
# Look for helpers related to your service
cat src/helpers/agent-helpers.ts
cat src/helpers/bot-helpers.ts
cat src/helpers/inbox-helpers.ts
```

If a helper already handles create/delete for your resource, use it. If not, write your API call directly and consider extracting a helper if it will be reused.

### Step 4 — Write the test

Add your test inside the existing `test.describe()` block in the spec file.

**Template for a happy-path test (creates data):**

```typescript
test('TC-AA-020: create training FAQ (happy path) @functional @destructive',
  async ({ userFactory }, testInfo) => {
    const user = await userFactory('aa020');
    const ts = Date.now();
    let faqId: string | undefined;

    try {
      // 1. Make the API call
      const res = await user.client.post<{ _id: string }>('/ai-agents-automation/faqs', {
        data: {
          question: `qa-auto-faq-aa020-${ts}`,
          answer: 'This is a test answer',
        },
      });

      // 2. Annotate what the server returned (helpful for debugging)
      testInfo.annotations.push({
        type: 'observed',
        description: `success=${res.success}, faqId=${res.data?._id}`,
      });

      // 3. Assert
      expect(res.success).toBe(true);
      faqId = res.data?._id;
      expect(faqId).toBeTruthy();

    } finally {
      // 4. Always clean up — even if the test fails
      if (faqId) {
        await user.client.delete(`/ai-agents-automation/faqs/${faqId}`);
      }
    }
  }
);
```

**Template for a read-only test:**

```typescript
test('TC-AA-021: list FAQs returns paginated results @smoke @functional',
  async ({ api }) => {
    const res = await api.get<unknown[]>('/ai-agents-automation/faqs?limit=10');
    expect(res.success).toBe(true);
    expect(Array.isArray(res.data)).toBe(true);
  }
);
```

**Template for a negative/validation test:**

```typescript
test('TC-AA-022: missing required field returns error @functional',
  async ({ userFactory }) => {
    const user = await userFactory('aa022');
    const res = await user.client.post('/ai-agents-automation/faqs', {
      data: { answer: 'No question provided' }, // 'question' field is missing
    });
    expect(res.success).toBe(false);
  }
);
```

**Template for a cross-tenant security test:**

```typescript
test('TC-AA-023: cross-tenant — userB cannot read userA FAQ 🔒 @functional @destructive',
  async ({ userFactory }, testInfo) => {
    testInfo.setTimeout(90000); // security tests need more time (2 users)
    const userA = await userFactory('aa023a');
    const userB = await userFactory('aa023b');
    const ts = Date.now();

    // userA creates a FAQ
    const resCreate = await userA.client.post<{ _id: string }>('/ai-agents-automation/faqs', {
      data: { question: `qa-auto-faq-aa023-${ts}`, answer: 'secret' },
    });
    const faqId = resCreate.data?._id;

    try {
      // userB tries to read userA's FAQ directly by ID
      const resB = await userB.client.get(`/ai-agents-automation/faqs/${faqId}`);
      // Should be rejected or return no data
      expect(resB.success).toBe(false);
    } finally {
      if (faqId) await userA.client.delete(`/ai-agents-automation/faqs/${faqId}`);
    }
  }
);
```

### Step 5 — Choose the right fixture

| Situation | Use |
|-----------|-----|
| Read-only GET (listing, fetching shared data) | `{ api }` |
| Creating/modifying data, single user | `{ testUser }` |
| Creating/modifying data, need a named user or multiple users | `{ userFactory }` |

### Step 6 — Tag your test correctly

Add tags at the end of the test name string:

| Tag | When to use |
|-----|------------|
| `@smoke` | Fast check, runs in < 5 seconds, safe to run frequently |
| `@functional` | All designed test cases (add this to every test) |
| `@destructive` | Test creates or modifies data (always use `userFactory`, not `api`) |
| `@security` | Security-focused coverage such as auth rejection or cross-tenant probes |
| `@p0` | Highest-priority risk coverage, used sparingly |

### Step 7 — Run and verify your test

```bash
# Run just your new test by its TC number
npx playwright test --grep "TC-AA-020"

# Run the whole file it belongs to
npx playwright test tests/functional/ai-agent-automation-service/training.spec.ts

# Open the HTML report after the run
npx playwright show-report
```

Check the HTML report to confirm:
- The test passed (green)
- The `testInfo.annotations` show the response values you expected
- No other tests in the file turned red (regression check)

### Step 8 — Assign a test case number

Test case numbers follow the pattern `TC-<SERVICE>-<NUMBER>`:

| Service | Prefix |
|---------|--------|
| user-service | TC-US |
| bot-builder-service | TC-BB |
| ai-agent-automation-service | TC-AA |
| inbox-service | TC-IB |

Look at the highest existing number in the spec file and increment it. For example, if the last test is `TC-AA-019`, your new test is `TC-AA-020`.

---

## 8. Best Practices

### Naming Conventions

- **Test names:** `TC-<SERVICE>-<NUMBER>: <what it does> (happy path / missing field / cross-tenant) <tags>`
- **Test data:** Always prefix with `qa-auto-` so it is identifiable: `qa-auto-agent-aa020-1718700000000`
- **Fixtures:** `userFactory('purpose')` — give a short, readable purpose string matching the TC number: `userFactory('aa020')`
- **File names:** Match the domain: `authentication.spec.ts`, `tags.spec.ts`, `agent.spec.ts`

### Where to Place Reusable Code

| What | Where |
|------|-------|
| Reusable CRUD for a resource | `src/helpers/<service>-helpers.ts` |
| Shared HTTP client logic | `src/core/client.ts` |
| Shared test setup | `src/core/fixtures.ts` |
| One-off test logic | Inside the test body (do not over-abstract) |

### How to Avoid Duplication

1. **Before writing a raw API call**, check `src/helpers/*-helpers.ts` for an existing helper.
2. **Before implementing coverage**, read the relevant files in `docs/test-cases/` and `docs/api-documentation/`.
3. **Before starting work**, read `AGENTS.md`, `ARCHITECTURE.md`, and `CONVENTIONS.md`.
4. **If you repeat the same 3+ lines across tests**, extract a helper function in `src/`.
5. **Do not copy the base URL** — it is already set globally in `playwright.config.ts`. Use relative paths: `/ai-agents-automation/agents`, not `https://e2-api.botpenguin.com/ai-agents-automation/agents`.

### Data Safety Rules (Hard Rules — Do Not Break)

1. **Never mutate the shared QA seed account.** Only use `api` for GET/read-only requests.
2. **All mutations go through `userFactory` or `testUser`.** These create isolated disposable users.
3. **Always clean up in a `finally` block.** If you create a resource, delete it even if the test fails.
4. **Name test data with `qa-auto-` prefix and a timestamp** so it can be identified and swept up by cleanup jobs.
5. **Never hardcode IDs or assume shared data exists.** Always create what you need within the test.

### Dos and Don'ts

| Do | Don't |
|----|-------|
| Use `userFactory` for any write operation | Use `api` for POST/PUT/DELETE |
| Clean up in a `finally` block | Leave resources behind after the test |
| Use `testInfo.annotations` to log observed values | Use `console.log` (it gets lost in parallel runs) |
| Assign a TC number to every test | Write unnamed or numbered tests |
| Use helpers from `src/` for common CRUD | Repeat the same request body in multiple tests |
| Call `testInfo.setTimeout(90000)` for security tests that create two users | Let cross-tenant tests time out silently |
| Keep each test independent | Make tests depend on another test's output |
| Use the `@destructive` tag on tests that write data | Forget to tag so others know what a test does |
| Check the HTML report after running | Assume passing exit code = all is well |

### Understanding Spec Drift

The BotPenguin OpenAPI specs do not always match the live E2 API. Known differences are documented in the helper files (`src/helpers/*-helpers.ts`) with comments. When a request fails unexpectedly:

1. Check if a helper exists in `src/` with a note about the correct contract
2. Check the relevant `docs/api-documentation/` and `docs/test-cases/` file to understand the documented expectation
3. Check `DECISIONS.md` and phase reports in `reports/` for known issues
4. Try the minimal required fields (some endpoints enforce fields not listed as required in the spec)
5. Document your finding with a `testInfo.annotations` entry

---

## Quick Reference

### Environment Setup

```bash
# 1. Install dependencies
npm install

# 2. Create .env file with your credentials
cat > .env << 'EOF'
E2_BASE_URL=https://e2-api.botpenguin.com
QA_EMAIL=<shared-qa-seed-email>
QA_PASSWORD=<shared-qa-seed-password>
QA_AGENCY_TOKEN=<root-agency-bearer-jwt>
QA_AGENCY_ID=<root-agency-mongo-id>
EOF

# 3. Run smoke tests to verify setup
npm run test:smoke
```

### Common Commands

```bash
npm run test:smoke          # Fast smoke tests only
npm run test:functional     # All functional tests
npm test                    # Everything

npx playwright test --grep "TC-AA"              # All AI agent tests
npx playwright test --grep "@smoke"             # All smoke-tagged tests
npx playwright test --workers=1 --reporter=list # Sequential, verbose
npx playwright show-report                      # Open HTML report
```

### Key File Locations at a Glance

| File | Role |
|------|------|
| `playwright.config.ts` | Global config (URL, timeout, workers) |
| `src/core/client.ts` | HTTP client — use this for all API calls |
| `src/core/fixtures.ts` | `api`, `userFactory`, `testUser` fixtures |
| `src/helpers/agent-helpers.ts` | `createAgent`, `deleteAgent` helpers |
| `src/helpers/bot-helpers.ts` | `createBot`, bot request body helpers |
| `src/helpers/inbox-helpers.ts` | `usersListBody`, `emptySegmentFilters` |
| `tests/functional/` | All test spec files |
| `docs/test-cases/` | Manual API test case definitions |
| `docs/api-documentation/` | API-level documentation reference |
| `AGENTS.md` | Repo operating rules before taking action |
| `ARCHITECTURE.md` | Framework boundaries and execution model |
| `CONVENTIONS.md` | Naming and coding rules |
| `reports/` | Test results, security findings, phase summaries |
| `README-suite.md` | Quick-start cheat sheet |
| `STRATEGY.md` | Full testing strategy and roadmap |
