# Security Bugs — ai-agent-automation-service

**Phase:** 5 (Slices 5A–5D)  
**Date:** 2026-06-17  
**Environment:** E2 (`https://e2-api.botpenguin.com`)  
**Tester:** QA Automation (Claude)  
**Companion:** SECURITY-BUGS-bot-builder.md, SECURITY-BUGS-user-service.md

---

## Summary

| Severity | Count |
|----------|-------|
| CRITICAL (confirmed cross-tenant data access/mutation) | 8 |
| HIGH (cross-tenant success returned, victim impact unconfirmed) | 4 |
| BUG (API bug, non-security) | 1 |

All findings use disposable test tenants. No production data accessed.  
Root cause is identical across all: **sub-resource handlers scope by `agentId` in path but do not verify `_customer` ownership of that agent.**

---

## CONFIRMED CRITICAL — Cross-Tenant Data Leaks

### BOLA-AA-001: GET /installation/{agentId} — Cross-Tenant Installation Read
- **Test:** TC-AA-024
- **Endpoint:** `GET /ai-agents-automation/installation/{agentId}`
- **Attack:** Tenant A reads tenant B's agent installation record using B's `agentId`
- **Result:** `success=true`, B's installation data returned to A
- **Data exposed:** `_customer`, `_agent`, channel status, installation metadata
- **CVSS:** 7.5 (High) — tenant isolation broken on read

### BOLA-AA-002: GET /settings/{agentId} — Cross-Tenant Settings Read
- **Test:** TC-AA-027
- **Endpoint:** `GET /ai-agents-automation/settings/{agentId}`
- **Attack:** Tenant A reads tenant B's AI/channel settings
- **Result:** `success=true`, B's settings returned including `_customer` field
- **Data exposed:** AI model config, channel settings, custom instructions
- **CVSS:** 7.5 (High)

### BOLA-AA-003: GET /voice-settings/{agentId} — Cross-Tenant Voice Config Read
- **Test:** TC-AA-031
- **Endpoint:** `GET /ai-agents-automation/voice-settings/{agentId}`
- **Attack:** Tenant A reads tenant B's voice configuration
- **Result:** `success=true`, B's voice config returned
- **Data exposed:** Voice provider config, language settings, call routing
- **CVSS:** 6.5 (Medium)

### BOLA-AA-004: GET /training/categories/{agentId} — Cross-Tenant Training Data Read
- **Test:** TC-AA-041
- **Endpoint:** `GET /ai-agents-automation/training/categories/{agentId}?type=FAQ`
- **Attack:** Tenant A reads tenant B's training category structure
- **Result:** `success=true`, B's category list returned
- **Data exposed:** Training category names, IDs, structure of AI knowledge base
- **CVSS:** 6.5 (Medium)

### BOLA-AA-005: GET /training/response-analytics/{agentId} — Cross-Tenant Analytics Read
- **Test:** TC-AA-051
- **Endpoint:** `GET /ai-agents-automation/training/response-analytics/{agentId}`
- **Attack:** Tenant A reads tenant B's response analytics
- **Result:** `success=true`, B's analytics returned
- **Data exposed:** Response accuracy metrics, conversation analytics
- **CVSS:** 6.5 (Medium)

### BOLA-AA-006: GET /whatsapp-flows/mappings/{agentId} — Cross-Tenant WA Flow Mappings
- **Test:** TC-AA-070
- **Endpoint:** `GET /ai-agents-automation/whatsapp-flows/mappings/{agentId}`
- **Attack:** Tenant A reads tenant B's WhatsApp flow mappings
- **Result:** `success=true` (returns array, may be empty on fresh agent)
- **Data exposed:** Flow trigger configs, message routing rules
- **CVSS:** 6.5 (Medium)

### BOLA-AA-007: GET /widgets/{agentId}?platform= — Cross-Tenant Widget Config Read
- **Test:** TC-AA-082
- **Endpoint:** `GET /ai-agents-automation/widgets/{agentId}?platform=WHATSAPP`
- **Attack:** Tenant A reads tenant B's channel widget configuration
- **Result:** `success=true`, B's widget config returned
- **Data exposed:** Widget customisation, branding, channel-specific settings
- **CVSS:** 6.5 (Medium)

### BOLA-AA-008: POST /tools-mapping with cross-tenant _agent — Data Injection
- **Test:** TC-AA-066
- **Endpoint:** `POST /ai-agents-automation/tools-mapping`
- **Body:** `{ _agent: <B's agentId>, _tool: <toolId> }`
- **Attack:** Tenant A injects a tool-mapping into B's agent
- **Result:** `success=true`, tool-mapping created under B's agent
- **Impact:** A can add arbitrary tools to B's AI agent, altering its behaviour
- **CVSS:** 8.1 (High) — cross-tenant write with functional impact

---

## HIGH — Success Returned, Victim Impact Unconfirmed

### BOLA-AA-009: PUT /agents/{id} — Cross-Tenant Agent Name Mutation
- **Test:** TC-AA-011
- **Endpoint:** `PUT /ai-agents-automation/agents/{id}`
- **Body:** `{ type: "BASIC", payload: { name: "HACKED-BY-A" } }`
- **Result:** `success=true` — server accepted the request
- **Status:** Step-2 victim verification inconclusive (list timing); escalate manually

### BOLA-AA-010: DELETE /agents/{id} — Cross-Tenant Agent Delete (DoS)
- **Test:** TC-AA-014
- **Endpoint:** `DELETE /ai-agents-automation/agents/{id}`
- **Result:** `success=true` — server accepted the request
- **Status:** Step-2 showed agent absent from B's list — likely confirmed DoS, needs retest

### BOLA-AA-011: DELETE /tools-mapping/{id} — Cross-Tenant Mapping Delete
- **Test:** TC-AA-068
- **Endpoint:** `DELETE /ai-agents-automation/tools-mapping/{id}`
- **Result:** `success=true`
- **Status:** Step-2 verification pending; escalate

### BOLA-AA-012: GET /tools-mapping/{id} — Cross-Tenant Mapping Read by ID
- **Test:** TC-AA-067
- **Endpoint:** `GET /ai-agents-automation/tools-mapping/{id}`
- **Result:** Outcome depends on whether GET `/tools-mapping/{id}` returns `_customer`
- **Status:** Conditional on mapping creation succeeding in test run

---

## API Bug (Non-Security)

### BUG-AA-001: GET /tools-mapping?_agent= — Query Param Ignored
- **Test:** TC-AA-063
- **Endpoint:** `GET /ai-agents-automation/tools-mapping?_agent={agentId}`
- **Issue:** Server ignores `_agent` query param entirely, attempts cast of empty string → ObjectId, returns 400
- **Impact:** Endpoint is unusable for listing an agent's tool-mappings
- **Recommendation:** Fix query param binding; add integration test for this endpoint

---

## Root Cause

All BOLA findings share the same pattern as bot-builder-service (3 confirmed) and user-service (6 confirmed):

> Sub-resource handlers resolve the resource by the path param (`agentId`, `id`) without verifying the requesting `_customer` owns the parent agent. The ownership check present in `GET /agents` (which correctly scopes by `_customer`) is absent in all sub-resource routes.

**Recommended fix:** Add a middleware layer on all `/ai-agents-automation/*/{agentId}` routes that:
1. Resolves the agent by `agentId`
2. Asserts `agent._customer === req.user._customer`
3. Returns 403 on mismatch

This is the same fix recommended in SECURITY-BUGS-bot-builder.md and SECURITY-BUGS-user-service.md.

---

## Spec Drift (Non-Security)

| Endpoint | Issue |
|----------|-------|
| `GET /training/website/{agentId}` | Always 404 on E2 — not deployed |
| `POST /public/create-uuid` | Always 404 on E2 — not deployed |
| `GET /whatsapp-flows/{agentId}` | Requires WA channel installation |
| `GET /whatsapp-templates/{agentId}` | Requires WA channel installation |
| `GET /templates` | 403 for CUSTOMER token — AGENCY scope only (undocumented) |
| `GET /widgets/{agentId}` | Platform enum: `TELEGRAM\|FACEBOOK\|WHATSAPP\|INSTAGRAM` only — spec doesn't document `WEBSITE` exclusion |
