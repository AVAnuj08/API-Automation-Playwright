# Phase 3 Plan — Finish user-service (functional + woven-in cross-tenant authz)

**Author:** Fable orchestrator, 2026-06-10. Models per DECISIONS.md #10 (fable designs/reviews, sonnet implements, haiku docs).
**Goal:** Cover the remaining 23 user-service definitions (147 endpoints, 97 mutating). Slice 1 (authentication, customer, role, custom-user) is done — 131 passing tests.

## Standing requirement for ALL slices — cross-tenant authz by default
Phase 2 found a systemic BOLA/IDOR pattern (6 endpoints). Therefore **every mutating endpoint that takes a resource id/owner id MUST get an explicit cross-tenant case**: two disposable tenants (userFactory), tenant A acts on tenant B's resource by id, step-2 verifies whether B's resource actually changed. Record-as-`security-finding` + pass (the established convention, like TC-USR-CUST-022); flip to enforce-403 once fixed. A 2xx that does NOT mutate the victim → softer `observed` finding. This is non-negotiable for slice acceptance.

Reuse known facts: envelope `{success,message,data}`; agency-scoped writes need AGENCY token (QA_AGENCY_TOKEN); customer writes use disposable users; `GET /custom-user/{id}` returns `success:false` but populated `data` (drift); spec is often wrong about required fields — verify live, don't trust the spec blindly.

## Slices (each: fable design → orchestrator review → sonnet implement)

### Slice 3A — agency (80 endpoints, 61 mutating) — HIGHEST PRIORITY
The agency definition. Security-critical: agency-level IDOR would let one agency affect another. Design needs AGENCY-token cases AND cross-agency authz attempts where a second agency context is available (note: we currently have ONE agency token — cross-AGENCY cases are designed but marked blocked/pending a 2nd agency token; cross-CUSTOMER and customer-vs-agency vertical cases run now). Given size, design agent should group by sub-resource (core agency CRUD, whatsapp-keys, impersonate, branding/whitelabel, countries/config, etc.) and prioritize P0 on: anything mutating another agency's/customer's data, impersonation endpoints, key management.

### Slice 3B — structural/RBAC group (~34 endpoints): department, business-hour, agent, domain-management, admin-team-members, admin-roles, partner-onboarding
These are multi-tenant resource CRUD — prime IDOR candidates, same class as role/custom-user. Heavy cross-tenant emphasis.

### Slice 3C — long tail (~33 endpoints): analytics, super, cron, feedback, certificate, chatGPT, permissions, table-configurations, credential, admin-partner-assignments, lambda, required-actions, agency-public, public, external. Mostly small; many read-only or admin/internal-ish. Design lighter; still cross-tenant cases for any mutating, tenant-scoped one. Some (super, lambda, cron, required-actions) may be admin/service-scoped — design auth-rejection cases (CUSTOMER token → 403) rather than positive flows if our tokens can't legitimately reach them.

## Outputs
- Design: `test-cases/user-service/<definition>.md` per TEMPLATE.md (concrete payloads, cross-tenant cases, priorities, cleanup, fixture/token).
- Implement: `tests/functional/user-service/<definition>.spec.ts`; reuse userFactory; clean run (pass/expected-fail/explicit-skip); update Automated fields; record security findings.
- After all slices: haiku updates a Phase-3 section in reports + appends any NEW security findings to reports/SECURITY-BUGS-user-service.md.

## Sequencing
Design 3A, 3B, 3C can run in parallel (independent files). Orchestrator reviews each before its implementation. Implementation agents must not edit the same files concurrently — one spec file per agent; fixtures.ts changes (if any) happen once and are coordinated. Each new confirmed IDOR is verified by the orchestrator before it goes in the dev report (lesson from Phase 2: don't ship unverified security claims).
