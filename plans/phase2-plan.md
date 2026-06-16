# Phase 2 Plan — Mutating Sweep + Layer-2 Functional Tests (user-service slice 1)

**Author:** Fable orchestrator, 2026-06-10. Execution per DECISIONS.md #10 (fable plans/reviews, haiku documents, sonnet executes).

## Workstream A — Mutating-method contract sweep (sonnet)

**Goal:** Complete the contract picture: fuzz POST and PUT endpoints of the 4 core services under a disposable user so fuzz data never touches real QA accounts.

**Method decision (locked for this run):** POST and PUT only. **DELETE is excluded from fuzzing** — specs may embed real example IDs, and a broken-authz DELETE on a shared env destroys other testers' data. DELETE behavior gets tested deterministically in Layer 2 against resources we created ourselves.

Steps:
1. Create disposable user `qa-auto-fuzz-<timestamp>@relinns.com` via `POST /customer` with `QA_AGENCY_TOKEN`; login via `POST /auth/login` (canonical id = `login.data.userId`, NOT the POST /customer `_id`); use this user's token for the whole sweep.
2. Reuse `contract/run-contract.sh` pattern: per-spec base URL from `servers[]` (host → e2-api, keep path prefix), `--include-method POST --include-method PUT`, same 4 checks, `--max-examples 5`, `--workers 1`, `--rate-limit 5/s`, JUnit per spec → `reports/contract-mutating/`.
3. Exclusions: all `internal*` specs and `/internal` paths; in user-service additionally exclude paths matching `/auth/reset-password`, `/auth/forgot-password`, `/customer/password` or similar password endpoints when run could affect non-disposable users — verify per spec; anything targeting agency-level mutation (`/agencies/*` POST/PUT) since the disposable user is a customer, expect 403 (keep those — 403 is the expected, valuable result; a 2xx there is a critical authz finding).
4. Teardown: `DELETE /customer/{userId}` for the fuzz user (its resources die with it); verify 401 on subsequent profile GET.
5. Extend `contract/summarize.py` (or copy) for the mutating report → `reports/contract-mutating/SUMMARY.md`; same notable-findings format, PLUS a dedicated section "authz escapes": any 2xx from an endpoint expected to be agency/admin-only.

## Workstream B — Layer-2 test case design, user-service slice 1 (fable)

**Scope (slice 1):** definitions `authentication`, `customer`, `role`, `custom-user` from user-service (core account + RBAC). Remaining user-service definitions and bot-builder come in slice 2 after review of slice 1.

**Output:** `test-cases/user-service/<definition>.md` per TEMPLATE.md. Per endpoint: positive, negative (missing/invalid/boundary), authz (no token, wrong-type token CUSTOMER vs AGENCY, cross-tenant id access), state (double-create, read-after-delete) cases with concrete payloads, expected status + envelope, cleanup steps, priority P0–P2, automation file mapping.

**Known E2 facts to encode in cases (discovered Phase 1):**
- Response envelope `{success, message, data}`; some endpoints drift (missing `data`, raw arrays) — test cases assert the OBSERVED-correct contract and flag spec drift explicitly.
- `POST /customer` requires AGENCY token; CUSTOMER token → 403 (this is itself an authz test case).
- `POST /customer` response `_id` ≠ real user id; canonical id from `login.data.userId` (known bug — case must assert the ids match and is EXPECTED-FAIL until fixed).
- `DELETE /customer` (no param) → 404 for agency-created users; `DELETE /customer/{id}` works; JWT invalidated immediately on deletion.
- Known 500s: `GET /auth/check-email/super-admin` (expected-fail case).

**Review gate:** Fable orchestrator reviews slice-1 docs before implementation starts.

## Workstream C — Layer-2 implementation (sonnet, after B review)

Implement slice-1 cases as Playwright specs under `tests/functional/user-service/`, one file per definition, using `api`/`testUser` fixtures; every mutating test uses a disposable user or cleans up its resources; tags per TEMPLATE; update each test-case doc's "Automated" field. Run full suite green (expected-fail cases via `test.fail()`).

## Sequencing

A and B run in parallel now. C dispatches after B passes fable review. Mutating sweep findings feed back into B's slice 2.
