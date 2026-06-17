# Security Bug Report: bot-builder-service Authorization Vulnerabilities

**Date:** 2026-06-11 (Phase 4); Report finalized 2026-06-16  
**Environment:** E2 (https://e2-api.botpenguin.com)  
**Status:** 3 Confirmed sub-resource BOLA vulnerabilities — live and reproducible; additional conditional findings documented below  
**Audience:** BotPenguin engineering team (fix owners)

---

## Summary

Three confirmed broken-object-level-authorization (BOLA/IDOR) vulnerabilities exist in bot-builder-service on **sub-resource endpoints**. The main bot CRUD layer (`GET/PUT/PATCH/DELETE /bots/{_id}`) correctly enforces tenant-scoped access. However, the sub-resource endpoints — installation verification and legacy flow reads — perform **no ownership check** before returning or mutating a bot's data. Any authenticated CUSTOMER can supply another customer's botId to read their installation status, overwrite their installation verification state, or read their conversation flows.

Additionally, several conditional findings were recorded where cross-tenant attacks returned `200` but victim-side mutation could not be confirmed via step-2 verification; these are documented separately and should be investigated alongside the confirmed findings.

---

## Severity & Impact

**Rank: CRITICAL**

- **Information Disclosure:** `GET /bots/verify/installation/{_id}` leaks a victim bot's installation verification status (including platform, domain, and snippet placement confirmation) to any authenticated customer.
- **State Tampering:** `PUT /bots/verify/installation/{_id}` allows an attacker to overwrite a victim bot's installation verification status (e.g., set to `HACKED`, `FAILED`, or `SUCCESS`) — disrupting onboarding dashboards and support workflows.
- **Information Disclosure:** `GET /bots/flow/{_id}` leaks a victim bot's full conversation flow structure (questions, logic branches, AI configuration) to any authenticated customer.

---

## The 3 Confirmed Vulnerabilities

### 1. GET /bots/verify/installation/{_id} — Cross-Tenant Installation Status Leak (TC-BB-042)

**Endpoint:** `GET /bots/verify/installation/{_id}`

**What Happens:**  
Attacker (tenant A) supplies victim's (tenant B) botId in the path. Server returns `200` with B's installation verification data — platform type, domain, snippet status, and verification result — without checking that the bot belongs to tenant A.

**Evidence:**
- Tenant A executes: `GET /bots/verify/installation/{B_botId}`
- Expected: `403` or `404`
- Observed: **`200 OK`** — B's installation status returned in full
- Victim verification: response `data` is non-null; `data._id` or equivalent confirms it belongs to B's bot

**Reproduce:**
1. Create two disposable customers; capture tokens for both.
2. As tenant B: `POST /bots` → capture `botId`. Optionally trigger installation flow to populate status.
3. As tenant A: `GET /bots/verify/installation/{B_botId}`.
4. Observe `200` with B's installation data returned to A.

**Proven By:**  
`tests/functional/bot-builder-service/bot-builder-service.spec.ts` — TC-BB-042 (line 1176, currently recording; flip to enforce 403/404)

---

### 2. PUT /bots/verify/installation/{_id} — Cross-Tenant Installation Status Mutation (TC-BB-044)

**Endpoint:** `PUT /bots/verify/installation/{_id}`

**What Happens:**  
Attacker (tenant A) calls `PUT /bots/verify/installation/{B_botId}` with a forged `installVerificationStatus`. Server returns `200` and persists the attacker-supplied status on the victim's bot. Victim's onboarding dashboard shows incorrect/attacker-controlled verification state.

**Evidence:**
- Tenant A executes: `PUT /bots/verify/installation/{B_botId}` body `{"installVerificationStatus": "HACKED"}`
- Expected: `403` or `404`
- Observed: **`200 OK`**
- Victim verification (step-2): tenant B's `GET /bots/verify/installation/{B_botId}` returns `installVerificationStatus: "HACKED"` — mutation persisted on victim's resource

**Reproduce:**
1. Create two disposable customers; capture tokens for both.
2. As tenant B: `POST /bots` → capture `botId`.
3. As tenant A: `PUT /bots/verify/installation/{B_botId}` body `{"installVerificationStatus": "HACKED"}`.
4. As tenant B: `GET /bots/verify/installation/{B_botId}` → confirm status is now `"HACKED"`.
5. Observe `200` on attack + mutation confirmed.

**Proven By:**  
`tests/functional/bot-builder-service/bot-builder-service.spec.ts` — TC-BB-044 (line 1230, currently recording; flip to enforce 403/404)

---

### 3. GET /bots/flow/{_id} — Cross-Tenant Conversation Flow Read (TC-BB-062)

**Endpoint:** `GET /bots/flow/{_id}` *(legacy endpoint)*

**What Happens:**  
Attacker (tenant A) supplies victim's (tenant B) botId. Server returns `200` with B's full conversation flow configuration — questions, branches, AI model settings — without checking ownership.

**Evidence:**
- Tenant A executes: `GET /bots/flow/{B_botId}`
- Expected: `403` or `404`
- Observed: **`200 OK`** — B's flow data (non-empty array or object) returned to A
- Victim verification: `data` is non-empty, confirming actual flow content leaked (not an empty/default response)

**Reproduce:**
1. Create two disposable customers; capture tokens for both.
2. As tenant B: `POST /bots` → capture `botId`.
3. As tenant A: `GET /bots/flow/{B_botId}`.
4. Observe `200` with non-empty flow data belonging to B's bot.

**Proven By:**  
`tests/functional/bot-builder-service/bot-builder-service.spec.ts` — TC-BB-062 (line 1802, currently recording; flip to enforce 403/404)

---

## Conditional Findings — 200 Returned, Victim Impact Unconfirmed

These endpoints returned `200` to cross-tenant attacks during testing but QA could **not** confirm victim-side mutation via step-2 verification. They share the same missing-ownership-check pattern and must be investigated alongside the confirmed findings.

| Test Case | Endpoint | Cross-tenant attack result | Victim-side confirmed? |
|-----------|----------|---------------------------|----------------------|
| TC-BB-009 (bot-builder-service.spec.ts) | `POST /bots` mass-assignment via `_user`/`_customer` body fields | 200 — bot created | Conditional: bot appeared in B's list only if server honored the injected owner id |
| TC-BB-032 | `PUT /bots/menus` caller-supplied botId | 200 | Menu tracking write not confirmable via GET |
| TC-BBBOT-009 (bot.spec.ts) | `PUT /bots/menus` cross-tenant | 200 | Softer finding — tracking-only write |
| TC-BBBOT-010 (bot.spec.ts) | `PUT /bots/version-alert` cross-tenant | 200 | `versionAlertViewed` flag change not confirmed |
| TC-BB-line-1437 | `PUT /bots/version-alert` caller-supplied ids | 200 | Flag mutation not confirmable via GET |
| TC-BB-line-1619 | `PUT /bots/set-default-persona` cross-tenant | 200 | Persona mutation not confirmed via B's GET |
| TC-BB-line-1752 | `PUT /bots/direct-whitelabel` cross-tenant | 200 | Both privilege escalation + cross-tenant; mutation not confirmed |
| TC-BB-line-1078 | `PUT /bots/conversational-bot` cross-tenant | 200 | qaMarker write — confirmable field; depends on test run outcome |

---

## What's Correctly Scoped (For Context)

The following main CRUD endpoints **correctly block** cross-tenant access (tested live on E2):

- `GET /bots/{_id}` — returns `400` cross-tenant (server-level block; cross-tenant isolation holds even if the error code is not ideal)
- `PUT /bots/{_id}` — returns non-200 cross-tenant in test runs; mutation not confirmed
- `PATCH /bots/{_id}` — cross-tenant blocked
- `DELETE /bots/{_id}` — cross-tenant blocked
- `POST /bots` — owner derived from authenticated token when `_user`/`_customer` not injected (normal flow safe)

This makes the pattern clear: the **main router** has ownership checks; the **sub-resource layer** does not inherit them.

---

## Root Cause

**Pattern: Sub-resource handlers skip the ownership check present in main bot CRUD.**

The sub-resource endpoints (`/bots/verify/installation/{_id}`, `/bots/flow/{_id}`) likely execute `Bot.findById(botId)` directly from the path parameter without asserting `bot._customer === req.user._customer`. The main `/bots/{_id}` CRUD handler has this check; the sub-resource handlers were added later (or by a different author) and did not inherit it.

Three root-cause families are in play:

- **(a) Path-id, no tenant scope** — `findById(botId)` then return/mutate, no ownership check: `verify/installation`, `bots/flow`. Fix: scope the lookup by the caller's customer id.
- **(b) Caller-supplied owner id trusted** — `_user`/`_customer` taken from request body and used as the owner: `POST /bots` mass-assignment, `PUT /bots/menus`. Fix: derive owner from the JWT, never from the request body; strip/ignore client-supplied owner fields.
- **(c) Missing authz gate on sub-resource** — ownership gate present on main endpoint, absent on sibling sub-resource endpoint. Fix: apply the same middleware/guard already used by the main handler.

---

## Recommended Fix

1. **Scope every sub-resource lookup by tenant:**  
   Replace `Bot.findById(botId)` with `Bot.findOne({ _id: botId, _customer: req.user._customer })` (or equivalent). Return `403` or `404` on mismatch.

2. **Strip caller-supplied owner fields on POST/PUT:**  
   For `POST /bots` and `PUT /bots/menus`, ignore `_user` and `_customer` in the request body entirely. Always derive ownership from the authenticated token (`req.user._customer`, `req.user._id`).

3. **Apply the main-router ownership guard to all sub-resource routes:**  
   Audit every route under `/bots/*` that takes a botId and verify the same ownership middleware that protects `/bots/:id` is also applied.

4. **Add the `v2` variant to the fix scope:**  
   `PUT /bots/verify/installation/v2/{_id}/{platform}` is a variant of finding #2 — apply the same fix.

---

## How to Verify the Fix

1. **Re-run the Playwright suite:** the three confirmed test cases currently *record* the bypass. After the fix lands, flip each to enforced assertions:
   - TC-BB-042 line 1192: change `if (res.code === 200 && ...)` block to `expect(res.code).toBe(403)` (or 404)
   - TC-BB-044 line 1254: change `if (attackRes.code === 200 && status === 'HACKED')` block to `expect(attackRes.code).toBe(403)`
   - TC-BB-062 line 1819: change `if (res.code === 200 && hasData)` block to `expect(res.code).toBe(403)`

2. **Verify the v2 variant too:** TC-BB-line-1348 (`PUT /bots/verify/installation/v2/{_id}/{platform}`) — confirm cross-tenant returns `403`.

3. **No CI gate yet** — suite runs on-demand against E2. Once fixed and enforced, these become regression gates.

---

## Test Coverage Summary

| Test Case | Endpoint | Impact | File |
|-----------|----------|--------|------|
| TC-BB-042 | GET /bots/verify/installation/{_id} | ✅ info disclosure confirmed | bot-builder-service.spec.ts:1176 |
| TC-BB-044 | PUT /bots/verify/installation/{_id} | ✅ mutation confirmed | bot-builder-service.spec.ts:1230 |
| TC-BB-062 | GET /bots/flow/{_id} | ✅ flow data leak confirmed | bot-builder-service.spec.ts:1802 |
| TC-BB-009 | POST /bots `_user` mass-assignment | ⚠️ conditional — depends on server owner-id handling | bot-builder-service.spec.ts:~220 |
| TC-BBBOT-009 | PUT /bots/menus cross-tenant | ⚠️ 200 returned, mutation not confirmed | bot.spec.ts |
| TC-BBBOT-010 | PUT /bots/version-alert cross-tenant | ⚠️ 200 returned, flag change not confirmed | bot.spec.ts |
| TC-BB-line-1619 | PUT /bots/set-default-persona cross-tenant | ⚠️ 200 returned, mutation not confirmed | bot-builder-service.spec.ts:1619 |
| TC-BB-line-1752 | PUT /bots/direct-whitelabel cross-tenant | ⚠️ 200 returned + privilege escalation; mutation not confirmed | bot-builder-service.spec.ts:1752 |

All confirmed findings reproduce on-demand via named Playwright tests against E2.

---

**Report prepared:** 2026-06-16  
**Prepared for:** BotPenguin Engineering Team  
**Companion report:** `reports/SECURITY-BUGS-user-service.md` (11 findings across user-service)
