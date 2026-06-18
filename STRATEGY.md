# BotPenguin API Testing Strategy

**Status:** Approved plan — June 10, 2026 (v2: merged with prior team docs, see `docs/`)
**Environment:** E2 (`https://e2-api.botpenguin.com`)
**Swagger source:** https://bp-api-doc.relinns.website/ (all 300 specs mirrored in `specs/`)

## 1. The landscape

| Metric | Value |
|---|---|
| Microservices | 21 |
| OpenAPI definition files | 300 |
| Total endpoints | 2,023 (717 GET, 702 POST, 489 PUT, 105 DELETE, 10 other) |
| Auth | Bearer JWT (`Authorization: Bearer <token>`) |

**Phase-1 scope (core user journey): 487 endpoints** — see `inventory-core.csv`

| Service | In-scope endpoints |
|---|---|
| user-service | 221 |
| ai-agent-automation-service | 112 |
| bot-builder-service | 88 |
| inbox-service | 66 |

`/internal/*` endpoints (169 in core services) are **excluded** — service-to-service auth, includes dangerous operations (migrations, admin creation). Revisit later as auth-rejection security checks only.

## 2. Ownership model (from prior team docs)

| Layer | Owner | Where |
|---|---|---|
| Unit + integration (Jest + Supertest) | Developers | Each service repo (already happening) — add `express-openapi-validator` in test env for free schema validation |
| Contract/fuzz, functional, E2E, load | QA / this repo | This repo, GitLab CI |

This repo must not duplicate dev-owned happy-path integration tests. Newman/Postman is **dropped** (the prior doc's own "pick one, not both" rule — Playwright fills that role with better version control).

## 3. Approach — four layers, fastest first

### Layer 1 — Contract/fuzz sweep: **schemathesis** (week 1)
Purpose-built tool, zero test code to write. Runs against each spec in `specs/`:
- Checks: `not_a_server_error`, `status_code_conformance`, `content_type_conformance`, `response_schema_conformance`
- Fuzzes malformed inputs (expect 4xx, never 5xx)
- `--stateful=links` chains POST→GET→DELETE lifecycles — requires adding OpenAPI `links` to specs (coordinate with devs; +15–20% coverage)
- Auth via `--auth-type bearer` with the QA token; plus a no-token pass asserting 401s

Coverage ladder (from prior analysis): basic ~35–40% → +stateful/links ~55–65% → +hooks for real IDs/auth ~80–85%. The rest is business logic — always manual (Layers 2–3).

### Layer 2 — Designed functional test cases: **Playwright + TS** (weeks 2–4)
Hand-designed cases for CRUD resources and business rules, documented as markdown in `test-cases/` (template: `test-cases/TEMPLATE.md`). Per endpoint group:
- **Positive:** valid create/read/update/delete with verification of persisted state
- **Negative:** missing/invalid fields, wrong types, boundary values, malformed IDs
- **AuthZ:** role/permission boundaries (bot manager role vs owner), cross-tenant access (user A reading user B's resources)
- **Idempotency/state:** double-create, delete-then-read, update-deleted

### Layer 3 — E2E business flows: **Playwright + TS** (weeks 3–5)
Chained scenarios across services, the flows every customer touches:
1. Signup → verify → login → profile
2. Create bot → configure → install website → widget loads
3. AI agent: create → settings → install channel → send message → response
4. Inbox: incoming message → assign agent → reply → resolve
5. Team: create custom user/role → permission enforcement
6. Limits: plan limit consumption and enforcement

### Layer 4 — Load tests: **k6** (later phase, nightly only)
Scenarios for critical endpoints with hard thresholds: `p95 < 300ms`, `error rate < 1%`. Failing threshold = failed build. Never run on MRs — nightly schedule only. Confirm with the team that load testing E2 is acceptable before the first run (shared QA env).

## 4. Repo structure

```
api-testing/
├── docs/                   # prior strategy/flow docs (reference)
├── specs/                  # mirrored OpenAPI specs (source of truth)
├── inventory-core.csv      # endpoint inventory, phase-1 scope
├── test-cases/             # markdown test case docs (per service/definition)
├── contract/
│   ├── config.yaml         # which services/specs schemathesis targets
│   └── hooks.py            # auth + real-ID injection hooks (optional, later)
├── src/
│   ├── client.ts           # typed API client wrapper (base URL, auth, logging)
│   └── fixtures.ts         # auth tokens, test users, seeded data
├── tests/
│   ├── functional/         # layer 2 (per service)
│   └── e2e/                # layer 3 (business flows)
├── k6/scenarios/           # layer 4 load scenarios
├── playwright.config.ts    # projects per layer, retries, HTML+JUnit reporters
├── .gitlab-ci.yml          # contract on schedule/trigger; functional+e2e nightly; k6 nightly
└── .env                    # E2_BASE_URL, tokens (never committed; CI vars in GitLab, masked)
```

Conventions:
- Tags: `@smoke`, `@contract`, `@functional`, `@e2e`, `@destructive`
- CI (GitLab): schemathesis nightly + manual (later: triggered from service repos on Swagger change, then MR gate once stable); Playwright functional/e2e nightly; k6 nightly only
- Reporting: Playwright HTML + JUnit XML; schemathesis JUnit output

## 5. Test data policy

- **Never** change the password of or disable the seed user (`Suraj1` / suraj@relinns.com). Its token is read/bootstrap only.
- All mutating tests run against **dedicated test users** created via signup API, named `qa-auto-<purpose>-<timestamp>@relinns.com`.
- Tests create their own resources (bots, agents, roles) and clean up after; cleanup failures logged, swept by a teardown job.
- E2 is shared QA — assertions must not assume exclusive data (count by created markers, not totals).

## 6. Roadmap

| Phase | Deliverable | Effort |
|---|---|---|
| 0 ✅ | Spec mirror, endpoint inventory, token smoke test | done |
| 1 | schemathesis contract sweep over 487 core endpoints (basic mode, report-only) + Playwright scaffold | ~2–3 days |
| 2 | Layer-2 test case docs + Playwright automation: user-service, bot-builder | ~1–2 weeks |
| 3 | Layer-2: ai-agent-automation, inbox + Layer-3 E2E flows | ~1–2 weeks |
| 4 | OpenAPI `links` in specs (with devs) → schemathesis stateful mode; GitLab CI nightly | ~3–4 days |
| 5 | Expand scope: subscription (revenue), channels (whatsapp/fb/telegram); k6 load scenarios | next cycle |
| 6 | Swagger-change triggers from service repos → eventually MR gate; flakiness triage, dashboards | ongoing |

## 7. Risks / open items

- Spec accuracy unknown — Layer 1 will quantify drift between Swagger and live API. Long-term fix (prior doc): `swagger-jsdoc` generation or a CI spec-diff check in service repos, else drift silently invalidates contract tests.
- Rate limiting on E2 unknown — throttle schemathesis/Playwright workers if 429s appear.
- Stateful schemathesis needs OpenAPI `links` added to specs — requires dev coordination.
- Some flows need external accounts (WhatsApp/FB/Telegram) — channel testing may need sandbox credentials.
- Internal endpoints excluded; decide later whether to add auth-rejection checks.
- Load testing a shared QA env (E2) needs team sign-off before the first k6 run.
