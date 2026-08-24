# AGENTS.md

This file is the repository guidance for AI coding agents working in this project.

## Project Overview

This repository is a generic API automation framework built with Playwright Test and TypeScript.

It is API-only. Do not introduce browser/page-object patterns unless the project intentionally adds UI automation later.

## Core Structure

| Path | Purpose |
| --- | --- |
| `src/core/client.ts` | Thin API client wrapper around Playwright requests |
| `src/core/fixtures.ts` | Shared `api` and `authApi` fixtures |
| `src/auth/` | Optional authentication and password helpers |
| `src/reporters/` | Custom compact API reporter |
| `tests/functional/` | Sample functional specs |
| `tests/smoke/` | Sample smoke specs |
| `docs/api-documentation/` | Placeholder API documentation |
| `docs/test-cases/` | Placeholder test case tables |

## Environment

Use generic variables only:

```bash
API_BASE_URL=
API_TOKEN=
API_EMAIL=
API_USERNAME=
API_PASSWORD=
API_LOGIN_PATH=
```

Do not commit real tokens, passwords, private hostnames, customer data, internal endpoint names, or production payloads.

## Test Conventions

- Use TypeScript for maintained tests.
- Import `test` and `expect` from `src/core/fixtures`.
- Use stable case ids in test names, such as `TC-SAMPLE-001`.
- Use `@functional` and `@smoke` tags where they help selection.
- Prefer direct Playwright assertions.
- Keep sample data generic and synthetic.

## Commands

| Command | Purpose |
| --- | --- |
| `npm test` | Run all tests |
| `npm run test:smoke` | Run smoke project tests |
| `npm run test:functional` | Run functional project tests |
| `npm run test:list` | List configured tests |
| `npm run typecheck` | Type-check the project |
| `npm run check` | Type-check and list tests |

## Completion Checklist

Before finishing code changes:

- Run `npm run typecheck` when feasible.
- Run `npm run test:list` or a focused Playwright command when feasible.
- Search for private/product-specific strings before public release.
- Keep generated reports and local `.env` files out of git.
