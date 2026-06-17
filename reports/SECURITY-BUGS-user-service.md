# Security Bug Report: user-service Authorization Vulnerabilities

**Date:** 2026-06-10  
**Environment:** E2 (https://e2-api.botpenguin.com)  
**Status:** 6 Confirmed CRITICAL vulnerabilities — live and reproducible  
**Audience:** BotPenguin engineering team (fix owners)

---

## Summary

Six confirmed broken-object-level-authorization (BOLA/IDOR) vulnerabilities exist in user-service across role and custom-user endpoints. All follow the same pattern: **endpoints fetch a resource by ID and mutate/delete it WITHOUT verifying the resource belongs to the authenticated customer's tenant.** Vertical authorization (customer vs agency/admin) works correctly; the gap is horizontal (customer-to-customer). Any authenticated CUSTOMER can modify or delete other customers' roles and team members, and deactivate sibling customers, by supplying their MongoIds. Five of the six have live-confirmed impact (mutation/deletion persists on the victim); the sixth (`PUT /custom-user/password/{id}`) is a confirmed bypass whose takeover impact was not reproducible — see finding #6.

---

## Severity & Impact

**Rank: CRITICAL**

- **Privilege Escalation:** `PUT /role/{id}` allows attacker to overwrite another customer's role permissions, granting destructive rights (e.g., `customer.remove`). *(Mutation persistence confirmed live.)*
- **Data Tampering:** `PUT /custom-user/{id}` allows attacker to overwrite another customer's team member profile. *(Mutation persistence confirmed live.)*
- **Denial of Service:** `DELETE /role/{id}`, `DELETE /custom-user`, and `PATCH /customer/{id}/deactivate` allow attacker to delete victim's roles/members or deactivate sibling customers. *(Deletion/deactivation confirmed live.)*
- **Possible Account Takeover (impact unconfirmed):** `PUT /custom-user/password/{id}` is reachable cross-tenant and returns `200 "Successfully updated password"`, but a follow-up login with the attacker-set password did **not** succeed in testing — so the bypass is real but the takeover impact is not yet proven. Needs developer investigation of member auth flow. See finding #6.

---

## The 6 Vulnerabilities

> **Ordering note:** findings are grouped by *confirmed impact*. #1–#5 have live-verified mutation/deletion. #6 (`PUT /custom-user/password/{id}`) is a confirmed cross-tenant bypass whose takeover impact could **not** be reproduced — listed last with that caveat.

### 1. PUT /role/{id} — Privilege & Permission Tampering (TC-USR-ROLE-014)

**Endpoint:** `PUT /role/{id}`

**What Happens:**  
Attacker (tenant A) overwrites victim's (tenant B) role name and permissions. Server returns `200`. Victim's role permissions now include destructive rights (e.g., `customer.remove`), or role is renamed to obscure its purpose.

**Evidence:**
- Tenant A executes: `PUT /role/{B_roleId}` body `{"name": "HACKED", "permissions": ["customer.remove"]}`
- Expected: `403`/`404`
- Observed: **`200 OK`** — role mutated
- Verified: Tenant B's `GET /role` confirms role name is now "HACKED" and permissions include `customer.remove` (confirmed via role fetch)

**Reproduce:**
1. Create two disposable customers; capture tokens for both.
2. As tenant B: `POST /role` body `{"name": "Victim Role", "permissions": ["customer.read"]}`, capture roleId.
3. As tenant A: `PUT /role/{B_roleId}` body `{"name": "HACKED", "permissions": ["customer.remove"]}`.
4. As tenant B: `GET /role` and verify the role was modified (attacker cannot even see this role in their own list, confirming it's not tenant A's).
5. Observe `200` response + mutation confirmed.

**Proven By:**  
`tests/functional/user-service/role.spec.ts` — TC-USR-ROLE-014 (line 212, currently recording; flip to enforce 403)

---

### 2. DELETE /role/{id} — Cross-Tenant Role Deletion (TC-USR-ROLE-017)

**Endpoint:** `DELETE /role/{id}`

**What Happens:**  
Attacker (tenant A) deletes victim's (tenant B) role entirely. Server returns `200`. Role is gone from victim's system — workflow disruption.

**Evidence:**
- Tenant A executes: `DELETE /role/{B_roleId}`
- Expected: `403`/`404`
- Observed: **`200 OK`** — role deleted
- Verified: Tenant B's `GET /role` no longer includes the role; role actually deleted

**Reproduce:**
1. Create two disposable customers; capture tokens for both.
2. As tenant B: `POST /role` with a name, capture roleId.
3. As tenant A: `DELETE /role/{B_roleId}`.
4. As tenant B: `GET /role` and confirm the role is gone.
5. Observe `200` response + deletion confirmed.

**Proven By:**  
`tests/functional/user-service/role.spec.ts` — TC-USR-ROLE-017 (line 252, currently recording; flip to enforce 403)

---

### 3. DELETE /custom-user — Cross-Tenant Bulk Member Deletion (TC-USR-CUSR-022)

**Endpoint:** `DELETE /custom-user`

**What Happens:**  
Attacker (tenant A) bulk-deletes victim's (tenant B) team members via `{"ids": [B_memberId1, B_memberId2]}`. Server returns `200`. Members are deleted from victim's system.

**Evidence:**
- Tenant A executes: `DELETE /custom-user` body `{"ids": ["B_memberId1", "B_memberId2"]}`
- Expected: `403`/`404` OR `200` that deletes nothing
- Observed: **`200 OK`** — members deleted
- Verified: Tenant B's `GET /custom-user` no longer returns the deleted member IDs

**Reproduce:**
1. Create two disposable customers; capture tokens for both.
2. As tenant B: `POST /custom-user` twice (two different members), capture both memberIds.
3. As tenant A: `DELETE /custom-user` body `{"ids": ["B_memberId1", "B_memberId2"]}`.
4. As tenant B: `GET /custom-user` and verify members are gone.
5. Observe `200` response + deletion confirmed.

**Proven By:**  
`tests/functional/user-service/custom-user.spec.ts` — TC-USR-CUSR-022 (line 329, currently recording; flip to enforce 403)

---

### 4. PUT /custom-user/{id} — Cross-Tenant Member Modification (TC-USR-CUSR-015)

**Endpoint:** `PUT /custom-user/{id}`

**What Happens:**  
Attacker (tenant A) modifies victim's (tenant B) team member (name, email, phone). Server returns `200`. Member's contact details and profile are overwritten.

**Evidence (verified live by QA 2026-06-10):**
- Tenant A executes: `PUT /custom-user/{B_memberId}` body `{"name": "HACKED-BY-A", "picture": "...", "contact": {...}}`
- Expected: `403`/`404`
- Observed: **`200 OK`** — member mutated
- **Confirmed persistence:** tenant B's `GET /custom-user/{memberId}` returns `name: "HACKED-BY-A"`; the member's `_parent` is tenant B's customer id, proving cross-tenant write.

**Reproduce:**
1. Create two disposable customers; capture tokens for both.
2. As tenant B: `POST /custom-user` with a role, capture memberId and initial name.
3. As tenant A: `PUT /custom-user/{B_memberId}` body `{"name": "HACKED", "picture": "https://...", "contact": {"email": "...", "phone": {"prefix": "+1", "number": "..."}}}`.
4. As tenant B: `GET /custom-user/{B_memberId}` and confirm name is now "HACKED".
5. Observe `200` response + mutation confirmed.

**Proven By:**  
`tests/functional/user-service/custom-user.spec.ts` — TC-USR-CUSR-015 (line 230, currently recording; flip to enforce 403)

---

### 5. PATCH /customer/{id}/deactivate — Cross-Customer Deactivation (TC-USR-CUST-022)

**Endpoint:** `PATCH /customer/{id}/deactivate`

**What Happens:**  
Attacker (CUSTOMER token, customer-X) calls `PATCH /customer/{customer-Y_id}/deactivate`. Server returns `200`. Customer-Y is deactivated — service interruption for victim.

**Evidence:**
- Tenant A (customer-X): `PATCH /customer/{customer-Y_id}/deactivate`
- Expected: `403` (different customer, not manageable by sibling)
- Observed: **`200 OK`** — customer-Y deactivated
- Verified: Customer-Y's status field confirmed deactivated via agency GET

**Note:** Current test scope is same-agency (both customers under Root Agency). Cross-agency boundary testing deferred pending second `QA_AGENCY_TOKEN`.

**Reproduce:**
1. Create two disposable customers via `POST /customer` with `QA_AGENCY_TOKEN`. Capture both customer IDs.
2. As customer-A's token: `PATCH /customer/{customer-B_id}/deactivate`.
3. Observe `200` response + customer-B status is INACTIVE.
4. Verify via agency token: `GET /customer/{customer-B_id}` confirms deactivated status.

**Proven By:**  
`tests/functional/user-service/customer.spec.ts` — TC-USR-CUST-022 (currently recording; flip to enforce 403)

---

### 6. PUT /custom-user/password/{id} — Cross-Tenant Password Write (TC-USR-CUSR-018) — ⚠️ bypass confirmed, takeover impact UNconfirmed

**Endpoint:** `PUT /custom-user/password/{id}`

**What Happens:**  
Attacker (tenant A) calls `PUT /custom-user/password/{victim_memberId}` with a new password. Server returns `200 "Successfully updated password"` — i.e. the endpoint performs **no tenant ownership check**, same BOLA pattern as #1–#5.

**Evidence (verified live by QA 2026-06-10):**
- Tenant A executes: `PUT /custom-user/password/{B_memberId}` body `{"password": "HijackedPass@999"}`
- Expected: `403`/`404`
- Observed: **`200 OK`**, body `{"success": true, "message": "Successfully updated password"}`
- **Impact NOT reproduced:** a subsequent `POST /auth/login` as the victim member with the attacker-set password **failed** (no token issued). So the cross-tenant authz hole is real, but actual account takeover could not be demonstrated — custom-user members may authenticate via a different flow, or the password write may not affect the login credential as expected.

**Why this still matters:** the endpoint is part of the same systemic missing-tenant-scope pattern and must be fixed alongside the others. The unconfirmed takeover impact is a **flag for the dev team to investigate**, not a reason to deprioritize the authz fix.

**Reproduce:**
1. Create two disposable customers via `POST /customer` with `QA_AGENCY_TOKEN`; capture tokens.
2. As tenant B: create a role then a custom-user member (see #4 for the exact member payload); capture memberId + the member's email.
3. As tenant A: `PUT /custom-user/password/{B_memberId}` body `{"password": "HijackedPass@999"}` → observe `200`.
4. Attempt `POST /auth/login` as the member with the new password → observe whether login succeeds (it did not in QA testing).

**Proven By:**  
`tests/functional/user-service/custom-user.spec.ts` — TC-USR-CUSR-018 (currently recording; flip to enforce 403)

---

## Phase 3 additions (user-service, verified 2026-06-11)

Phase 3 extended testing to the remaining 23 user-service definitions. The same authorization pattern recurs. All items below were **independently re-verified by QA on E2** (the ones that did not survive re-verification are listed at the end so they are not mistaken for confirmed bugs).

### 7. PUT /departments/{id} — Cross-Tenant Department Rename (TC-USR-DEPT-010) — CONFIRMED CRITICAL
Same BOLA as roles. Attacker tenant A: `PUT /departments/{B_deptId}` body `{"name":"HACKED-BY-A"}` → **200**, and tenant B's `GET /departments` shows the department renamed to "HACKED-BY-A". Path-id with no tenant scope. **Proven by** `tests/functional/user-service/department.spec.ts` — TC-USR-DEPT-010.

### 8. PUT /table-configurations — Cross-Tenant Write via caller-supplied `_user` (TC-USR-TBL-006) — CONFIRMED CRITICAL
Different root cause: the handler trusts a caller-supplied `_user` field instead of the authenticated identity. Attacker A: `PUT /table-configurations` body `{"configType":"INBOX-CHAT","configuration":["HACKED-BY-A"],"_user":"<B_userId>"}` → **200**, and the persisted record returned has `_user: <B_userId>, configuration: ["HACKED-BY-A"]` — i.e. A created/overwrote a config record **owned by the victim**. **Proven by** `tests/functional/user-service/table-configurations.spec.ts` — TC-USR-TBL-006.

### 9. GET /table-configurations — Cross-Tenant Read via caller-supplied `_user` (TC-USR-TBL-004) — CONFIRMED
The GET requires a `_user` param but does not validate it against the caller. Attacker supplies the victim's id and receives the victim's configuration. **Proven by** `tests/functional/user-service/table-configurations.spec.ts` — TC-USR-TBL-004.

### 10. POST /required-actions — Cross-Tenant Read via caller-supplied `_agency` (TC-USR-RA-004) — CONFIRMED
A CUSTOMER token posts `{"_agency":"<an agency it does not own>"}` and receives that agency's required-actions data (non-empty). Caller-supplied owner id not validated. **Proven by** `tests/functional/user-service/required-actions.spec.ts` — TC-USR-RA-004.

### 11. PUT /agencies/delete/{id} — Missing Authorization (TC-USR-AGY-*) — CONFIRMED bypass, real-data impact unconfirmed
A CUSTOMER token (which has no business deleting agencies) calls `PUT /agencies/delete/{id}` and gets **200 "Agency Deleted Successfully"**, whereas the sibling `PUT /agencies/{id}` (rename) correctly returns **403** for the same token. The role/authz gate present on rename is absent on delete. Verified against a synthetic non-existent id (Root Agency never targeted); deletion of a real populated agency could not be confirmed because agency-create times out on E2 (no disposable victim available). **Proven by** `tests/functional/user-service/agency.spec.ts`.

### Reported cautiously — bypass observed but victim impact NOT reproduced
These returned a success status to the attacker but QA could **not** confirm the victim was actually affected. They likely share the missing-authz root cause and should be fixed alongside the confirmed ones, but they are **not** verified compromises:
- `PUT /business-hours/{id}` and `DELETE /business-hours` (bulk) — cross-tenant call returns 200, but victim's record was not mutated/deleted in testing (TC-USR-BH-010, TC-USR-BH-013).
- `DELETE /departments` (bulk by ids) — returns 200, victim department still present (TC-USR-DEPT-013).
- `GET /ext/get-user-token` — mints a permanentToken for a cross-tenant userId, but the minted token did **not** authenticate as the victim in testing (TC-USR-EXT-003). Potential account-takeover surface — worth dev investigation.
- `GET /feedback/agency` — a plain CUSTOMER token gets 200 (should be agency-scoped), but data returned was empty (TC-USR-FB-006).

### Did NOT reproduce (excluded)
- An automated probe flagged a `permanentToken` field in an unauthenticated `GET /agency-public/details/{id}` response, but QA could not reproduce any sensitive-field leak against the Root Agency id (field absent). Likely data-dependent on the probe's specific target; **not** treated as a confirmed leak pending a reproducible case.

---

## Suggested Root Cause & Fix

**Hypothesis:**  
Resource handlers likely execute `Model.findById(id)` then mutate/delete without verifying the resource belongs to the authenticated customer/tenant. JWT middleware validates the token is valid, but does not enforce tenant-scope on the resource lookup.

**Recommended Fix:**
1. **Scope every resource lookup by tenant:** Replace `db.roles.findById(id)` with `db.roles.findOne({_id: id, _customer: req.user._customer})` (or equivalent for agency-scoped resources).
2. **Return 403 or 404 on scope mismatch:** If the scoped lookup returns null, return `403 Forbidden` (if you want to hide the resource exists) or `404 Not Found` (simpler logic).
3. **Apply to all affected endpoints:**
   - `PUT /role/{id}` — scope by `_customer` or `_agency`
   - `DELETE /role/{id}` — scope by `_customer` or `_agency`
   - `PUT /custom-user/{id}` — scope by `_customer`
   - `PUT /custom-user/password/{id}` — scope by `_customer`
   - `DELETE /custom-user` — scope member IDs by `_customer`
   - `PATCH /customer/{id}/deactivate` — scope by `_customer` (same-tenant only)
4. **Add regression tests per endpoint:** The QA suite already has tests that will flip from "record" to "enforce 403" once fixed.

---

## How to Verify the Fix

1. **Re-run the Playwright suite:** the six tests below are automated and currently *record* the bypass (they pass despite the 200, annotating a `security-finding`). After the fix lands, QA flips each from record-mode to an enforced `expect(status).toBe(403)` (or 404) assertion, so any regression is caught: TC-USR-ROLE-014, TC-USR-ROLE-017, TC-USR-CUSR-015, TC-USR-CUSR-018, TC-USR-CUSR-022 (also re-verify the member still exists in B's list), TC-USR-CUST-022.
2. **Gating:** once enforced and wired into CI, these become hard gates against authz regressions. (Note: there is no CI pipeline yet — the suite runs on-demand against E2 today.)
3. **Cross-agency test pending:** if a second agency token becomes available, extend TC-USR-CUST-022 to verify one agency cannot deactivate another agency's customers (current scope is same-agency only).

---

## Test Coverage

| Test Case | Endpoint | Impact status | File |
|-----------|----------|--------|------|
| TC-USR-ROLE-014 | PUT /role/{id} | ✅ mutation confirmed | role.spec.ts |
| TC-USR-ROLE-017 | DELETE /role/{id} | ✅ deletion confirmed | role.spec.ts |
| TC-USR-CUSR-015 | PUT /custom-user/{id} | ✅ mutation confirmed | custom-user.spec.ts |
| TC-USR-CUSR-022 | DELETE /custom-user | ✅ deletion confirmed | custom-user.spec.ts |
| TC-USR-CUST-022 | PATCH /customer/{id}/deactivate | ✅ deactivation confirmed (same-agency) | customer.spec.ts |
| TC-USR-DEPT-010 | PUT /departments/{id} | ✅ mutation confirmed | department.spec.ts |
| TC-USR-TBL-006 | PUT /table-configurations (`_user`) | ✅ cross-tenant write confirmed | table-configurations.spec.ts |
| TC-USR-TBL-004 | GET /table-configurations (`_user`) | ✅ cross-tenant read confirmed | table-configurations.spec.ts |
| TC-USR-RA-004 | POST /required-actions (`_agency`) | ✅ cross-tenant read confirmed | required-actions.spec.ts |
| TC-USR-AGY-* | PUT /agencies/delete/{id} | ✅ authz bypass confirmed; real-data impact unconfirmed | agency.spec.ts |
| TC-USR-CUSR-018 | PUT /custom-user/password/{id} | ⚠️ bypass confirmed, takeover impact unconfirmed | custom-user.spec.ts |
| TC-USR-EXT-003 | GET /ext/get-user-token | ⚠️ cross-tenant mint; minted token did not auth as victim | external.spec.ts |
| TC-USR-BH-010/013, DEPT-013, FB-006 | business-hours / departments(bulk) / feedback | ⚠️ 200 returned, victim impact not reproduced | respective specs |

All findings reproduce on-demand via the named Playwright tests against E2 (no scheduled CI run yet).

Three root-cause families across the affected endpoints:
- **(a) Path-id, no tenant scope** — `findById(id)` then mutate, no ownership check: roles, custom-users, departments, `customer/{id}/deactivate`. Fix: scope the lookup by the caller's tenant.
- **(b) Caller-supplied owner id trusted** — `_user`/`_agency` taken from the request body/query and used as the owner: table-configurations, required-actions. Fix: derive owner id from the authenticated token, never from the request; reject/ignore client-supplied owner ids.
- **(c) Missing authz gate entirely** — `PUT /agencies/delete/{id}` accepts a CUSTOMER token where the sibling rename returns 403. Fix: add the role/authz check that the neighboring endpoint already has.

---

**Report prepared:** 2026-06-10 (Phase 2); Phase 3 additions 2026-06-11  
**Prepared for:** BotPenguin Engineering Team
