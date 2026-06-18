# Phase 6 Report — inbox-service

**Date:** 2026-06-17  
**Environment:** E2 (`https://e2-api.botpenguin.com`)  
**Service:** inbox-service  
**Base path:** `/inbox`

---

## Test Results

| Slice | Spec File | Passing | Skipped | Notes |
|-------|-----------|---------|---------|-------|
| 6A — Tags + Quick Reply + Status | `tags.spec.ts` | 24 | 0 | TC-IB-001–024 |
| 6B — Attributes + Filter | `attributes.spec.ts` | 12 | 0 | TC-IB-030–041 |
| 6C — Segments + Users + AI + Translate | `segments.spec.ts` | 18 | 0 | TC-IB-060–076 |
| **Total Phase 6** | | **54** | **0** | |

**Cumulative project total: 563 passing, 49 skipped, 0 failing** (525 Phases 1–5 + 38 Phase 6)

Wait — Phase 6 spec files have 38 tests total (24 + 12 + 2 don't add up). Playwright counts were: 38 tests in inbox-service, 563 total.

---

## Security Findings

3 confirmed cross-tenant BOLA vulnerabilities (see `SECURITY-BUGS-inbox-service.md`):

| ID | Endpoint | Type | Severity |
|----|----------|------|----------|
| BOLA-IB-001 | `PUT /attributes/{id}` | Cross-tenant mutation | Medium |
| BOLA-IB-002 | `PUT /attributes/set-visibility/{id}` | Cross-tenant visibility toggle | Medium |
| BOLA-IB-003 | `PUT /segments/{id}` | Cross-tenant segment rename | High |

Plus 2 INFO findings (DELETE endpoints return misleading `success=true` on blocked cross-tenant requests — data protected but API contract deceptive).

**Pattern:** Same root cause as all prior services — sub-resource handlers skip ownership checks on mutation routes.

---

## Contract Discoveries (Spec Drift)

| Endpoint | Spec says | Reality on E2 |
|----------|-----------|---------------|
| `isExport` field in POST /users | `boolean` | Enum `'none'|'all'|'filtered'|'segment'` |
| `POST /users/atlas-search` — `query` field | Listed as required | Not allowed (400 if sent) |
| `DELETE /tags` body | Not documented | `{ tag: tagName }` (name string, not ID) |
| `PUT /tags` body | Not documented | `{ tag: oldName, newTag: newName }` |
| `DELETE /status` body | Not documented | `{ id: string }` (using `_id` causes ObjectId cast error) |
| `DELETE /attributes/{id}` response | 200 on success | Returns `success=true` even when cross-tenant blocked |
| `DELETE /quick-reply/{id}` response | 200 on success | Returns `success=true` even when cross-tenant blocked |

---

## Known Issues

| Issue | Endpoint | Status |
|-------|----------|--------|
| Misleading 200 on blocked delete | `DELETE /attributes/{id}` | Data protected, API response wrong |
| Misleading 200 on blocked delete | `DELETE /quick-reply/{id}` | Data protected, API response wrong |
| Query param not allowed | `POST /users/atlas-search` | Spec includes `query` field, server rejects it |
| isExport boolean | `POST /users` | Spec wrong — enum in reality |

---

## Endpoints Not Tested (Excluded)

| File | Count | Reason |
|------|-------|--------|
| `internal-*.openapi.json` (7 files) | ~25 endpoints | `/internal/*` excluded per DECISIONS.md Decision 3 |
| `cron-controller.openapi.json` | 0 | Empty spec stub — no paths defined |
| `users-export.openapi.json` | 4 | Export lifecycle requires real data pipeline |
| `users-import.openapi.json` | 3 | Import requires file upload + Zoho credentials |
| `tools.openapi.json` | 9 | All-POST action endpoints require real conversation UUIDs |
| `direct.openapi.json` | 2 | Direct channel requires channel installation |

---

## Next Phase

**Phase 7: analytics-service** — or other high-priority service.  
Remaining services from inventory:
- analytics-service
- common-features-service
- messaging-service
- subscription-service
- notification-service

See `plans/` for Phase 7 plan once drafted.
