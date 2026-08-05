# Phase 5 Plan: ai-agent-automation-service

**Date:** 2026-06-16  
**Scope:** 130 total endpoints, 113 testable (17 excluded: internal.openapi.json × 13, internal-tools.openapi.json × 4), 30 spec files  
**Status:** In Progress

---

## Slices

### Slice 5A — Agent Core + Installation + Settings (HIGH PRIORITY)
**Priority: P0** — Most likely BOLA surface (ID-based lookups)

Specs:
- `agent.openapi.json` (13 endpoints) — CRUD, draft, clone, export, import, status, menus
- `agent-installation.openapi.json` (2 endpoints) — `GET /installation/{agentId}`
- `agent-settings.openapi.json` (8 endpoints) — `GET /settings/{agentId}` + mutations
- `agent-voice-settings.openapi.json` (3 endpoints) — `GET /voice-settings/{agentId}`
- `install-website.openapi.json` (1 endpoint)
- `install-facebook.openapi.json` (2 endpoints)
- `install-instagram.openapi.json` (2 endpoints)
- `install-telegram.openapi.json` (2 endpoints)
- `install-whatsapp.openapi.json` (5 endpoints)

Cross-tenant focus:
- `GET /agents/{customerId}` — path param IS a customerId (direct tenant-ID exposure)
- `PUT/DELETE /agents/{id}` — BOLA write/delete
- `GET /installation/{agentId}` — same pattern as bot-builder verify/installation BOLA
- `GET /settings/{agentId}` — sub-resource read by agentId (same pattern)
- `GET /voice-settings/{agentId}` — sub-resource read by agentId

Test file: `tests/functional/ai-agent-automation-service/agent.spec.ts`

---

### Slice 5B — AI Training Data (HIGH PRIORITY)
**Priority: P0** — Training data (FAQs, websites, files) are tenant-scoped resources

Specs:
- `training-categories.openapi.json` (7 endpoints)
- `training-faqs.openapi.json` (6 endpoints)
- `training-website.openapi.json` (5 endpoints)
- `training-file.openapi.json` (4 endpoints)
- `training-google-sheets.openapi.json` (6 endpoints)
- `training-categorization.openapi.json` (2 endpoints)
- `training-response-analytics.openapi.json` (3 endpoints)

Cross-tenant focus:
- All training data CRUDs take `agentId` or `_agent` — cross-tenant read/write/delete
- Deletion of another tenant's training data = DoS on their AI agent

Test file: `tests/functional/ai-agent-automation-service/training.spec.ts`

---

### Slice 5C — Messaging + Templates + Tools (MEDIUM PRIORITY)
**Priority: P1**

Specs:
- `messages.openapi.json` (8 endpoints)
- `templates.openapi.json` (8 endpoints)
- `whatsapp-flows.openapi.json` (8 endpoints)
- `whatsapp-templates.openapi.json` (1 endpoint)
- `tools.openapi.json` (1 endpoint)
- `tools-mapping.openapi.json` (5 endpoints)

Test file: `tests/functional/ai-agent-automation-service/messaging.spec.ts`

---

### Slice 5D — Voice + Widgets + Misc (LOWER PRIORITY)
**Priority: P2**

Specs:
- `voice.openapi.json` (3 endpoints)
- `widgets.openapi.json` (2 endpoints)
- `public.openapi.json` (3 endpoints)
- `sqs.openapi.json` (1 endpoint)
- `tracing.openapi.json` (1 endpoint)

Test file: `tests/functional/ai-agent-automation-service/misc.spec.ts`

---

### Excluded
- `internal.openapi.json` (13 endpoints) — `/internal/*` excluded per DECISIONS.md Decision 3
- `internal-tools.openapi.json` (4 endpoints) — same
- `internal-voice.openapi.json` (1 endpoint) — same

---

## Key Unknowns to Probe First

1. **Agent creation contract** — `POST /agents` body shape (same discovery-first approach as bot-builder)
2. **Base URL prefix** — is this service at `/agents/...` or a different base path?
3. **`GET /agents/{customerId}` semantics** — does `{customerId}` really mean list agents for a given customer (direct BOLA), or is it an agent-id alias?
4. **Training data agent-id linkage** — confirm training endpoints scope by `_agent` field or path param

## Conventions (same as Phases 2–4)

- Disposable tenants via `userFactory()` for all cross-tenant tests
- Bounded timeouts (20s) + try/catch for slow/fragile endpoints
- Two-step victim verification for all confirmed findings (attack → step-2 reads from victim's token)
- `security-finding` annotation fires only when victim-side impact confirmed
- Never touch the shared QA seed account or Root Agency
- Internal endpoints: auth-rejection probes only (expect 401/403 with CUSTOMER token)
- `test.skip()` for prerequisite failures with inline reason
