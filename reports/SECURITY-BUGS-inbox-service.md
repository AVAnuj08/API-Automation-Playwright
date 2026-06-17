# Security Bugs — inbox-service

**Phase:** 6  
**Date:** 2026-06-17  
**Environment:** E2 (`https://e2-api.botpenguin.com`)  
**Tester:** QA Automation (Claude)  
**Companion:** SECURITY-BUGS-user-service.md, SECURITY-BUGS-bot-builder.md, SECURITY-BUGS-ai-agent.md

---

## Summary

| Severity | Count |
|----------|-------|
| CRITICAL (confirmed cross-tenant mutation) | 3 |
| INFO (server returns success=true on blocked cross-tenant delete — misleading but data protected) | 2 |
| SPEC DRIFT | 1 |

Root cause is identical to all prior services: **sub-resource handlers resolve by `{id}` path param without verifying the requesting `_customer` owns the resource.**

---

## CONFIRMED CRITICAL — Cross-Tenant Mutations

### BOLA-IB-001: PUT /attributes/{id} — Cross-Tenant Attribute Mutation
- **Test:** TC-IB-037
- **Endpoint:** `PUT /inbox/attributes/{id}`
- **Attack:** Tenant A updates `displayName` of tenant B's custom attribute using B's attribute `_id`
- **Body:** `{ key: B's key, displayName: 'HACKED-BY-A' }`
- **Result:** `success=true` — B's attribute `displayName` was mutated
- **Data exposed:** Attribute metadata corruption; A can alter field labels shown to B's agents
- **CVSS:** 6.3 (Medium) — cross-tenant write, no data exfiltration
- **Root cause:** `PUT /attributes/{id}` resolves attribute by `_id` without checking `_user === req.user._id`

### BOLA-IB-002: PUT /attributes/set-visibility/{id} — Cross-Tenant Visibility Toggle
- **Test:** TC-IB-038
- **Endpoint:** `PUT /inbox/attributes/set-visibility/{id}`
- **Attack:** Tenant A sets `shouldHide: true` on tenant B's custom attribute
- **Result:** `success=true` — B's attribute visibility toggled by A
- **Impact:** A can hide B's inbox attributes, degrading B's UI/workflow without B's knowledge
- **CVSS:** 5.3 (Medium)

### BOLA-IB-003: PUT /segments/{id} — Cross-Tenant Segment Rename/Mutation
- **Test:** TC-IB-065
- **Endpoint:** `PUT /inbox/segments/{id}`
- **Attack:** Tenant A sends `{ segmentName: 'HACKED-BY-A', filters: {...} }` using B's segment `_id`
- **Result:** `success=true`; step-2 verification confirmed B's segment name changed to `HACKED-BY-A`
- **Impact:** A can corrupt B's contact segments, breaking audience targeting and broadcast campaigns
- **CVSS:** 7.1 (High) — cross-tenant write with direct business impact

---

## INFO — Misleading Success on Blocked Cross-Tenant Deletes

### INFO-IB-001: DELETE /attributes/{id} — Returns success=true but Does Not Delete
- **Test:** TC-IB-036
- **Attack:** Tenant A attempts to delete B's attribute by `_id`
- **Result:** `success=true` returned by server
- **Step-2:** B's attribute still exists in B's attribute list — delete did not execute
- **Assessment:** Server returns `success=true` for ownership-rejected delete (misleading API response, data protected)
- **Recommendation:** Return 403 instead of misleading 200 so clients handle the rejection correctly

### INFO-IB-002: DELETE /quick-reply/{id} — Returns success=true but Does Not Delete
- **Test:** TC-IB-015
- **Attack:** Tenant A attempts to delete B's quick-reply by `_id`
- **Result:** `success=true` returned; step-2 confirmed B's quick-reply still exists
- **Assessment:** Same misleading 200 pattern — data protected but API contract is deceptive
- **Recommendation:** Return 403 on cross-tenant delete attempt

---

## Spec Drift (Non-Security)

| Endpoint | Spec says | Reality on E2 |
|----------|-----------|---------------|
| `POST /users` — `isExport` field | `boolean` | Enum: `'none'|'all'|'filtered'|'segment'` |
| `POST /users/atlas-search` — `query` field | Listed in spec | Not allowed (400 if present) |
| `DELETE /tags` | Not documented | Requires `{ tag: tagName }` string (not `{ id }`) |
| `PUT /tags` | Not documented | Requires `{ tag: oldName, newTag: newName }` |
| `DELETE /status` | Not documented | Requires `{ id: string }` (not `{ _id }` — causes ObjectId cast error) |

---

## Root Cause

Same systemic pattern across all 4 services tested:

> Sub-resource handlers resolve the resource by path param (`id`) without verifying `resource._customer === req.user._customer`. The ownership check present in list endpoints (GET /attributes, GET /segments) is absent in mutation routes (PUT /{id}, DELETE /{id}).

**Recommended fix (identical to prior reports):** Add middleware on all `/inbox/*/{id}` mutation routes that:
1. Resolves the resource by `id`
2. Asserts `resource._customer === req.user._customer` (or `resource._user === req.user._id`)
3. Returns 403 on mismatch

**Recommended fix for misleading deletes:** Change blocked cross-tenant operations to return 403, not 200.
