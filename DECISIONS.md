# BotPenguin API Testing — Decision Log

**Purpose:** Lock agreed decisions for the QA API testing project. Changes require explicit agreement from Arun and a dated entry appended here.

---

## 1. Environment: E2 Only

**Decision:** Target environment is E2 only (`https://e2-api.botpenguin.com`). Authentication via Bearer JWT tokens.

**Status:** LOCKED (2026-06-10)

**Rationale:** E2 is the shared QA environment. All test automation runs against E2 to validate against production-like state. Bearer JWT auth aligns with the existing API design.

**Revisit when:** A development/staging environment is spun up and QA opts to test against it; or auth mechanism changes (e.g., OAuth or API keys).

---

## 2. Phase-1 Scope: Core User Journey Services

**Decision:** Phase 1 targets 487 core endpoints across four services: user-service (221), bot-builder-service (88), ai-agent-automation-service (112), inbox-service (66). See `inventory-core.csv`. Other 17 services deferred to later phases.

**Status:** LOCKED (2026-06-10)

**Rationale:** Core services cover the critical user journey (signup, login, bot creation, inbox). Testing these 487 endpoints first delivers highest value and enables the team to establish tooling and patterns before expanding scope.

**Revisit when:** Core services reach stable coverage (all four Layer 2 + Layer 3 tests passing) and team appetite grows for subscription, channels, or other services.

---

## 3. /internal/* Endpoints Excluded (For Now)

**Decision:** All `/internal/*` endpoints (169 in core services) are excluded from contract and functional testing. These require service-to-service auth and include dangerous operations (migrations, admin creation). May revisit later as auth-rejection security checks only.

**Status:** LOCKED (2026-06-10)

**Rationale:** Lack of S2S auth means we cannot safely test these endpoints in E2. Testing them requires either mocking auth or obtaining special credentials; both add complexity. Security value (checking that 401 is returned without credentials) can be added incrementally.

**Revisit when:** Service-to-service auth mechanism is documented and credentials are provisioned for QA; or team decides auth-rejection checks are worth the effort.

---

## 4. Tooling Stack: schemathesis + Playwright + k6

**Decision:** Contract/fuzz testing via **schemathesis** (Layer 1). Designed functional and E2E tests via **Playwright + TypeScript** (Layers 2–3). Load testing via **k6** (Layer 4, nightly only, requires team sign-off for E2 impact).

**Status:** LOCKED (2026-06-10)

**Rationale:** schemathesis is purpose-built for spec-driven contract testing and eliminates the need for hand-written happy-path tests. Playwright provides typed, version-controlled functional and E2E tests with excellent IDE support. k6 is lightweight and cloud-native. Together, they avoid reinventing and reduce maintenance burden.

**Revisit when:** A critical tool reaches EOL, unsustainable performance issues arise, or team standardizes on a different stack (e.g., Cypress instead of Playwright).

---

## 5. Newman/Postman Explicitly Dropped

**Decision:** Postman/Newman are dropped. Playwright functional tests fill the role of manual/exploratory request collection. No Postman JSON exports will be maintained.

**Status:** LOCKED (2026-06-10)

**Rationale:** Maintaining Postman JSON exports alongside 2,000+ OpenAPI endpoints is a maintenance trap. Playwright tests are version-controlled, reviewable, and typed — far superior for CI/CD. Per prior team docs: "pick one, not both."

**Revisit when:** Team decides exploratory/manual testing requires a dedicated collection tool (outside this repo); Postman then used only locally, never checked in.

---

## 6. Test Case Documentation in Markdown

**Decision:** Test case documentation lives in markdown under `test-cases/` (template: `test-cases/TEMPLATE.md`), versioned in this repo alongside automation code.

**Status:** LOCKED (2026-06-10)

**Rationale:** Markdown is versionable, reviewable in PRs, and decoupled from any proprietary tool. Designs stay in sync with code. Easier for team collaboration and knowledge transfer.

**Revisit when:** Test case tooling (e.g., internal QA platform) is centralized and team agrees cases should live there; repository cases then auto-synced.

---

## 7. CI: GitLab CI with Rollout Order

**Decision:** CI platform is GitLab CI. Rollout order: (1) nightly report-only schemathesis + Playwright runs; (2) Swagger-change triggers from service repos (schemathesis only, no gates yet); (3) MR gate once functional suite is stable.

**Status:** LOCKED (2026-06-10)

**Rationale:** GitLab is BotPenguin's VCS. Report-only phase lets us accumulate baseline data and fix flaky tests before gating PRs. Service-repo triggers enable spec-driven validation (e.g., a new endpoint triggers a contract run).

**Revisit when:** Service repos add spec-change detection and QA has reviewed flakiness logs; or team moves CI to another platform.

---

## 8. Test Data Safety Rules (HARD RULES)

**Decision:**
- Never change password of or disable the seed user `Suraj1` (suraj@relinns.com).
- All mutating tests use freshly created test users named `qa-auto-<purpose>-<timestamp>@relinns.com`.
- Tests create their own resources and clean up after (failures logged; teardown job sweeps stranded data).
- Never assume exclusive data on shared E2; count by created markers, not totals.

**Status:** LOCKED (2026-06-10)

**Rationale:** E2 is shared QA. These rules prevent test interference and data pollution. Seed user is read-only bootstrap; test users are ephemeral. Cleanup discipline keeps the environment stable.

**Revisit when:** A private/dedicated QA environment is spun up for test isolation; or team changes data retention policy.

---

## 9. Ownership Split: Developers vs. QA

**Decision:** Developers own Jest + Supertest unit/integration tests in each service repo (plus `express-openapi-validator` in test env). QA owns this repo: contract testing, functional tests, E2E tests, and load tests. No duplication of dev-owned happy-path tests.

**Status:** LOCKED (2026-06-10)

**Rationale:** Clear boundary reduces duplication and maintenance burden. Developers validate changes at the code level; QA validates behavior across services via APIs. `express-openapi-validator` provides schema checks for free in dev tests.

**Revisit when:** Team changes testing philosophy (e.g., all tests in one repo) or developers stop maintaining integration tests.

---

## 10. Multi-Agent Model for This Project

**Decision:** Fable model handles planning and code review. Haiku handles documentation. Sonnet handles everything else (execution, coding, debugging).

**Status:** LOCKED (2026-06-10)

**Rationale:** Aligns model usage with task complexity. Fable for high-level decisions, Sonnet for detailed work, Haiku for documentation ensures efficient resource allocation and consistent output quality.

**Revisit when:** Model capabilities change, team preferences shift, or cost/latency constraints require rebalancing.

---

## Changing a Locked Decision

To reopen a decision:
1. **Explicit agreement required:** from Arun (arun@relinns.com).
2. **Append an entry below** with the new date, decision number, reason, and (if applicable) new decision.

### Reopenings

*None yet.*

---

**Document version:** 1.0 | **Last updated:** 2026-06-10 | **Locked by:** Arun/QA
