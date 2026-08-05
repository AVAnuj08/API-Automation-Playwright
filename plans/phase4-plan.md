# Phase 4 Plan — bot-builder-service (functional + woven-in cross-tenant authz)

**Author:** Fable orchestrator, 2026-06-11. Models per DECISIONS.md #10 (fable designs/reviews, sonnet implements, haiku docs).
**Goal:** Cover bot-builder-service: 7 definitions, 88 endpoints (57 mutating). E2 base `https://e2-api.botpenguin.com`, NO path prefix (verified: GET /bots/list → 200). Auth: Bearer; shared QA seed CUSTOMER token (`api`) already owns bots to read.

## Standing requirements (carried from Phase 2/3)
- **Cross-tenant authz by default**: every mutating endpoint taking a resource id OR a caller-supplied owner id (`_user`, `_bot`, `botId`, `_agency`, `_customer`) gets an explicit cross-tenant case — two disposable tenants (userFactory), A acts on B's resource/id, step-2 verifies victim state actually changed. Record-as-`security-finding` + pass; flip to enforce-403 once fixed. 2xx WITHOUT confirmed victim mutation → softer `observed`/bypass finding (do NOT label confirmed).
- **Orchestrator re-verifies every confirmed finding** before it enters the dev report (Phase-3 lesson: 2 of 5 agent "confirmeds" failed independent repro).
- Specs under-specify required fields — probe the 400 message and adjust (precedent: custom-user needed password/roleName/picture; phone uses `prefix` not `code`).
- Conventions: copy tests/functional/user-service/role.spec.ts & custom-user.spec.ts (case-ID titles + @tags; annotations observed/spec-drift/security-finding; test.fail() expected-fail; test.skip(true,reason); record-don't-throw; bounded per-request timeouts + try/catch for slow endpoints — bot-builder had 5xx/hangs in the contract sweep, e.g. GET /bots/heartbeat 500).
- Safety: never mutate shared QA seed data destructively beyond what we recreate; prefer disposable users' bots for destructive cases; never touch Root Agency; destructive authz probes target synthetic non-existent ids; no /internal calls (different auth) EXCEPT as auth-rejection probes where flagged; never log tokens.

## Slices (each: fable design → orchestrator review → sonnet implement)

### Slice 4A — bot-builder-service.json (40 endpoints, the main definition)
Bot CRUD, /bots/menus, /bots/templates, /bots/conversational-bot, /bots/list, versioning. Full functional + cross-tenant. P0 = bot create/update/delete cross-tenant (a bot is the central tenant-owned resource), conversational-bot config, template access. Disposable users can create their own bots for destructive/state cases.

### Slice 4B — bot.json (22) + flow.json (9)
Bot lifecycle + conversation flow. Flow endpoints often take `_bot`/flow ids — prime BOLA. Heavy cross-tenant emphasis on flow read/write across tenants. P0 = cross-tenant flow read/write, bot mutation.

### Slice 4C — vulnerability-apis.json + analytics.json (5) + admin.json (4) — SECURITY-FOCUSED
`vulnerability-apis.json` is the API team's OWN documented list of vuln-prone endpoints (summaries literally say "caller-supplied _user", "without controller-level request-body validation"). The non-`/internal` ones are reachable and are PRIME targets:
- `GET /admin/get-bots-super-copy/{_user}` — caller-supplied _user → cross-tenant bot read
- `POST /admin/super-copy-bot` — clone bot with caller-supplied payload → cross-tenant clone / injection
- `GET /analytics/bot-per-user` (caller-supplied user id), `POST /analytics/bots-count` / `removed-bots-count` / `installed-bots` (caller-supplied customers) → cross-tenant analytics read
- `POST /bots` (no controller-level body validation) → injection / mass-assignment (e.g. set `_user`/`_customer`/owner fields)
Design these as confirmed-mechanism cross-tenant/injection probes with step-2 verification. The `/internal/*` entries in vulnerability-apis are OUT of scope for positive testing but design auth-rejection probes (our CUSTOMER token → expect 401/403) since they take caller-supplied owner ids. analytics.json + admin.json: functional + cross-tenant for any caller-supplied-id endpoint.

## Outputs
- Design: `test-cases/bot-builder-service/<definition>.md` per TEMPLATE.md.
- Implement: `tests/functional/bot-builder-service/<definition>.spec.ts`; reuse userFactory; clean run; update Automated fields; record + (orchestrator) verify security findings.
- After all slices: haiku writes reports/PHASE4-REPORT.md; orchestrator appends verified findings to a new reports/SECURITY-BUGS-bot-builder.md (mirror the user-service one).

## Sequencing
Design 4A/4B/4C in parallel (independent files). Orchestrator reviews each before its implementation. Implementation agents: one set of spec files each, workers≤2, stagger to respect E2 load. New mkdir: tests/functional/bot-builder-service/ and test-cases/bot-builder-service/.
