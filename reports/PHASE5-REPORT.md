# Phase 5 Report — ai-agent-automation-service

**Date:** 2026-06-17  
**Environment:** E2 (`https://e2-api.botpenguin.com`)  
**Service:** ai-agent-automation-service  
**Base path:** `/ai-agents-automation`

---

## Test Results

| Slice | Spec File | Passing | Skipped | Notes |
|-------|-----------|---------|---------|-------|
| 5A — Agent Core + Settings | `agent.spec.ts` | 34 | 0 | TC-AA-001–034 |
| 5B — Training Data | `training.spec.ts` | 10 | 2 | TC-AA-040–051; website 404 on E2 |
| 5C — Templates + Tools + WA Flows | `messaging.spec.ts` | 16 | 4 | TC-AA-060–072; WA needs installation |
| 5D — Widgets + Misc | `misc.spec.ts` | 5 | 2 | TC-AA-080–086; public/create-uuid 404 |
| **Total Phase 5** | | **65** | **8** | |

**Cumulative project total: ~530 passing** (465 Phases 1–4 + 65 Phase 5)

---

## Security Findings

8 confirmed cross-tenant BOLA vulnerabilities (see `SECURITY-BUGS-ai-agent.md`):

| ID | Endpoint | Type | Severity |
|----|----------|------|----------|
| BOLA-AA-001 | `GET /installation/{agentId}` | Data leak | Critical |
| BOLA-AA-002 | `GET /settings/{agentId}` | Data leak | Critical |
| BOLA-AA-003 | `GET /voice-settings/{agentId}` | Data leak | High |
| BOLA-AA-004 | `GET /training/categories/{agentId}` | Data leak | High |
| BOLA-AA-005 | `GET /training/response-analytics/{agentId}` | Data leak | High |
| BOLA-AA-006 | `GET /whatsapp-flows/mappings/{agentId}` | Data leak | High |
| BOLA-AA-007 | `GET /widgets/{agentId}` | Data leak | Medium |
| BOLA-AA-008 | `POST /tools-mapping` with cross-tenant `_agent` | Data injection | High |

Plus 4 conditional (HIGH) and 1 API bug (`GET /tools-mapping` query param ignored).

**Pattern:** Identical root cause to bot-builder-service and user-service — sub-resource handlers skip ownership check.

---

## Contract Discoveries (Spec Drift)

All discovered via live probing before test authoring:

| Endpoint | Spec says | Reality on E2 |
|----------|-----------|---------------|
| Response envelope | Has `code` field | No `code` field — only `success`, `message`, `data`, `meta` |
| `PUT /agents/{id}` body | `{ name, instruction }` | `{ type: "BASIC"\|"PROMPT"\|..., payload: { name? } }` |
| `POST /agents/draft` body | Full agent body | `{ name }` only |
| `POST /agents/rephrase` body | Not documented | `{ text, instructionType: "coreInstruction"\|... }` |
| `GET /agents` limit | Any number | Must be one of `[10, 20, 50, 100]` |
| `GET /training/categories` | No type param | `?type=FAQ\|WEBSITE` required |
| `GET /widgets` platform | Not documented | Must be `TELEGRAM\|FACEBOOK\|WHATSAPP\|INSTAGRAM` |
| `GET /training/website` | Deployed | 404 on E2 |
| `POST /public/create-uuid` | Deployed | 404 on E2 |

---

## Known Issues

| Issue | Endpoint | Status |
|-------|----------|--------|
| Query param bug | `GET /tools-mapping?_agent=` | Cast to ObjectId fails — param ignored |
| Not deployed | `GET /training/website/{agentId}` | 404 on E2 |
| Not deployed | `POST /public/create-uuid` | 404 on E2 |
| Requires channel install | WA flows/templates endpoints | Not testable on fresh tenants |
| Requires active session | Voice action endpoints | Not testable without live call |

---

## Next Phase

**Phase 6: inbox-service** (~66 endpoints, 23 spec files)  
Priority surfaces:
- Inbox user CRUD — direct IDOR on `_id` params
- Message read/delete — cross-tenant message access
- Assignment endpoints — agent/team assignment BOLA
- Conversation endpoints — cross-tenant conversation read

See `plans/` for Phase 6 plan once drafted.
