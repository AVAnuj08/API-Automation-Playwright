# API Automation Playwright Starter

Generic API automation framework built with Playwright Test and TypeScript.

The repository contains only sample tests and placeholder API documentation. Configure `API_BASE_URL` and credentials in `.env` when adapting it to a real service.

## Quick Start

```bash
npm install
cp .env.example .env
npm run check
npm test
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm test` | Run all tests |
| `npm run test:smoke` | Run smoke project tests |
| `npm run test:functional` | Run functional project tests |
| `npm run test:list` | List configured tests |
| `npm run typecheck` | Type-check without emitting files |
| `npm run check` | Type-check and list tests |

## Structure

```text
src/
  auth/                 Optional login/token helper
  core/                 API client, fixtures, logging
  reporters/            Compact API reporter
tests/
  functional/sample-api/ Sample functional tests
  smoke/health/          Sample smoke test
docs/
  api-documentation/     Placeholder API docs
  test-cases/            Placeholder test cases
```

## Environment

```bash
API_BASE_URL=https://jsonplaceholder.typicode.com
API_TOKEN=
API_EMAIL=
API_USERNAME=
API_PASSWORD=
API_LOGIN_PATH=/auth/login
```

`API_TOKEN` is optional and is attached as a bearer token when set. Login-based tests use `API_EMAIL` or `API_USERNAME` plus `API_PASSWORD`.
