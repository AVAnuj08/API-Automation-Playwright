# BotPenguin API Automation Framework

API test automation framework for BotPenguin's backend microservices, built with **Playwright Test** and **TypeScript**.

> Tests run against REST APIs only — no browser, no UI.

---

## Table of Contents

- [What This Does](#what-this-does)
- [Tech Stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Setup](#setup)
- [Running Tests](#running-tests)
- [Project Structure](#project-structure)
- [Environment Variables](#environment-variables)
- [Writing Tests](#writing-tests)
- [Reports](#reports)

---

## What This Does

| Goal | Description |
|------|-------------|
| Functional testing | Verify API endpoints accept valid inputs and reject invalid ones |
| Security testing | Ensure one user cannot read or modify another user's data |
| Regression safety | Catch regressions when backend code changes |
| Spec validation | Confirm the live API matches its OpenAPI documentation |

**Target environment:** E2 staging — `https://e2-api.botpenguin.com`

---

## Tech Stack

| Tool | Purpose |
|------|---------|
| [Playwright Test](https://playwright.dev/docs/api-testing) | Test runner and HTTP client |
| TypeScript | Language (strict mode, ES2020) |
| Node.js | Runtime |

---

## Prerequisites

- Node.js v18+
- npm v8+
- Access to `.env` file with valid credentials (ask the team)

---

## Setup

```bash
# Clone the repo
git clone https://gitlab.relinns.in/botpenguin/qa/api-automation-playwright.git
cd api-automation-playwright

# Install dependencies
npm install

# Create your .env file (copy from the team and fill in your values)
cp .env.example .env
```

---

## Running Tests

```bash
# Run all tests
npm test

# Run only smoke tests
npm run test:smoke

# Run functional tests only
npm run test:functional

# Run E2E tests only
npm run test:e2e

# Run a single file
npx playwright test tests/functional/user-service/auth.spec.ts

# Run tests matching a tag
npx playwright test --grep @smoke
npx playwright test --grep @destructive
```

---

## Project Structure

```
api-automation-playwright/
│
├── playwright.config.ts        ← Global config (base URL, retries, workers, reporters)
├── package.json                ← npm scripts and dependencies
├── tsconfig.json               ← TypeScript settings
├── .env                        ← Secrets — never commit this file
│
├── src/                        ← Shared utilities used by all tests
│   ├── auth/
│   │   └── auth-helper.ts      ← Login and token lifecycle management
│   ├── core/
│   │   ├── client.ts           ← BotPenguinClient — typed HTTP wrapper
│   │   └── fixtures.ts         ← Playwright fixtures: api, userFactory, testUser
│   └── helpers/
│       ├── agent-helpers.ts    ← Reusable helpers for AI Agent service
│       ├── bot-helpers.ts      ← Reusable helpers for Bot Builder service
│       └── inbox-helpers.ts    ← Reusable helpers for Inbox service
│
├── tests/
│   ├── functional/             ← Feature-level API tests (organised by microservice)
│   │   ├── user-service/       ← Auth, profiles, roles, business hours, etc.
│   │   ├── bot-builder-service/← Bot CRUD, flows, analytics, security
│   │   ├── ai-agent-automation-service/ ← Agent CRUD, training, messaging
│   │   └── inbox-service/      ← Tags, segments, attributes
│   └── e2e/                    ← Cross-service end-to-end flows
│
└── reports/                    ← Generated after each test run
    ├── html/                   ← Open index.html for a visual report
    └── junit.xml               ← For CI/CD integration
```

---

## Environment Variables

Create a `.env` file at the project root with:

```env
E2_BASE_URL=https://e2-api.botpenguin.com
QA_EMAIL=<email for the shared QA account>
QA_PASSWORD=<password>
QA_AGENCY_TOKEN=<root-agency-bearer-jwt>
QA_AGENCY_ID=<root-agency-mongo-id>
```

> **Never commit `.env` to git.** It is in `.gitignore`.

---

## Writing Tests

See [DEVELOPER-GUIDE.md](DEVELOPER-GUIDE.md) for a full walkthrough including:
- How to pick the right fixture (`api` vs `testUser` vs `userFactory`)
- Test file naming and TC numbering conventions (`TC-<SERVICE>-<NUMBER>`)
- Tagging rules (`@smoke`, `@functional`, `@destructive`, `@e2e`, `@contract`)
- 4 ready-to-paste code templates (happy path, read-only, negative, cross-tenant security)

**Quick example — a minimal functional test:**

```typescript
import { test, expect } from '../../../src/core/fixtures';

test('TC-XX-001 should return user profile @smoke @functional', async ({ testUser }) => {
  const res = await testUser.client.get<{ data: { email: string } }>('/user/profile');
  testUser.client.assertOk(res);
  expect(res.data.data.email).toBe(testUser.email);
});
```

---

## Reports

After any test run, open the HTML report:

```bash
npx playwright show-report reports/html
```

For CI/CD pipelines, consume `reports/junit.xml`.

---

## Need Help?

Read [DEVELOPER-GUIDE.md](DEVELOPER-GUIDE.md) — it covers everything from project architecture to best practices.
