# Mutating Contract Test Sweep — SUMMARY
Methods: POST, PUT only. DELETE excluded from fuzzing.

Generated from JUnit XML reports in `/Users/relinns/Projects/botpenguin/QA/API Testing/reports/contract-mutating`


## Top-Level Totals
| Service | Tests | Passed | Failed | 5xx | Schema | Status Code | Content-Type | Other |
|---|---|---|---|---|---|---|---|---|
| user-service | 138 | 0 | 138 | 0 | 66 | 65 | 7 | 0 |
| bot-builder-service | 65 | 0 | 65 | 0 | 0 | 65 | 0 | 0 |
| ai-agent-automation-service | 68 | 3 | 65 | 2 | 0 | 63 | 0 | 0 |
| inbox-service | 45 | 0 | 45 | 0 | 2 | 42 | 1 | 0 |
| **TOTAL** | **316** | **3** | **313** | **2** | **68** | **235** | **8** | **0** |

## user-service
| Definition | Tests | Passed | Failed | 5xx | Schema | Status Code | Content-Type | Other |
|---|---|---|---|---|---|---|---|---|
| admin-partner-assignments.openapi | 2 | 0 | 2 | 0 | 2 | 0 | 0 | 0 |
| admin-roles.openapi | 3 | 0 | 3 | 0 | 0 | 2 | 1 | 0 |
| admin-team-members.openapi | 3 | 0 | 3 | 0 | 0 | 2 | 1 | 0 |
| agency.openapi | 57 | 0 | 57 | 0 | 16 | 40 | 1 | 0 |
| agent.openapi | 2 | 0 | 2 | 0 | 2 | 0 | 0 | 0 |
| authentication.openapi | 18 | 0 | 18 | 0 | 12 | 6 | 0 | 0 |
| business-hour.openapi | 3 | 0 | 3 | 0 | 2 | 0 | 1 | 0 |
| certificate.openapi | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 0 |
| chatGPT.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| credential.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| custom-user.openapi | 7 | 0 | 7 | 0 | 6 | 0 | 1 | 0 |
| customer.openapi | 18 | 0 | 18 | 0 | 13 | 5 | 0 | 0 |
| department.openapi | 3 | 0 | 3 | 0 | 2 | 0 | 1 | 0 |
| domain-management.openapi | 4 | 0 | 4 | 0 | 0 | 4 | 0 | 0 |
| feedback.openapi | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 0 |
| lambda.openapi | 2 | 0 | 2 | 0 | 0 | 2 | 0 | 0 |
| partner-onboarding.openapi | 5 | 0 | 5 | 0 | 5 | 0 | 0 | 0 |
| required-actions.openapi | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 0 |
| role.openapi | 3 | 0 | 3 | 0 | 2 | 0 | 1 | 0 |
| super.openapi | 2 | 0 | 2 | 0 | 0 | 2 | 0 | 0 |
| table-configurations.openapi | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 0 |

**user-service totals:** 138 tests, 0 passed, 138 failed (5xx: 0, schema: 66, status_code: 65, content_type: 7, other: 0)

## bot-builder-service
| Definition | Tests | Passed | Failed | 5xx | Schema | Status Code | Content-Type | Other |
|---|---|---|---|---|---|---|---|---|
| admin | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| analytics | 4 | 0 | 4 | 0 | 0 | 4 | 0 | 0 |
| bot-builder-service | 32 | 0 | 32 | 0 | 0 | 32 | 0 | 0 |
| bot | 12 | 0 | 12 | 0 | 0 | 12 | 0 | 0 |
| flow | 6 | 0 | 6 | 0 | 0 | 6 | 0 | 0 |
| vulnerability-apis | 10 | 0 | 10 | 0 | 0 | 10 | 0 | 0 |

**bot-builder-service totals:** 65 tests, 0 passed, 65 failed (5xx: 0, schema: 0, status_code: 65, content_type: 0, other: 0)

## ai-agent-automation-service
| Definition | Tests | Passed | Failed | 5xx | Schema | Status Code | Content-Type | Other |
|---|---|---|---|---|---|---|---|---|
| agent-settings.openapi | 7 | 0 | 7 | 0 | 0 | 7 | 0 | 0 |
| agent-voice-settings.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| agent.openapi | 8 | 0 | 8 | 0 | 0 | 8 | 0 | 0 |
| install-facebook.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| install-instagram.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| install-telegram.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| install-website.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| install-whatsapp.openapi | 4 | 0 | 4 | 0 | 0 | 4 | 0 | 0 |
| messages.openapi | 7 | 0 | 7 | 0 | 0 | 7 | 0 | 0 |
| public.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| sqs.openapi | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| templates.openapi | 5 | 0 | 5 | 0 | 0 | 5 | 0 | 0 |
| tools-mapping.openapi | 2 | 0 | 2 | 0 | 0 | 2 | 0 | 0 |
| tracing.openapi | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 |
| training-categories.openapi | 6 | 1 | 5 | 0 | 0 | 5 | 0 | 0 |
| training-faqs.openapi | 4 | 0 | 4 | 0 | 0 | 4 | 0 | 0 |
| training-file.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| training-google-sheets.openapi | 5 | 1 | 4 | 0 | 0 | 4 | 0 | 0 |
| training-website.openapi | 4 | 0 | 4 | 0 | 0 | 4 | 0 | 0 |
| voice.openapi | 3 | 0 | 3 | 1 | 0 | 2 | 0 | 0 |
| whatsapp-flows.openapi | 3 | 0 | 3 | 0 | 0 | 3 | 0 | 0 |
| widgets.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |

**ai-agent-automation-service totals:** 68 tests, 3 passed, 65 failed (5xx: 2, schema: 0, status_code: 63, content_type: 0, other: 0)

## inbox-service
| Definition | Tests | Passed | Failed | 5xx | Schema | Status Code | Content-Type | Other |
|---|---|---|---|---|---|---|---|---|
| ai.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| attributes.openapi | 3 | 0 | 3 | 0 | 0 | 3 | 0 | 0 |
| direct.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| filter.openapi | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 |
| quick-reply.openapi | 2 | 0 | 2 | 0 | 0 | 2 | 0 | 0 |
| segments.openapi | 3 | 0 | 3 | 0 | 0 | 2 | 1 | 0 |
| status.openapi | 2 | 0 | 2 | 0 | 0 | 2 | 0 | 0 |
| tags.openapi | 2 | 0 | 2 | 0 | 1 | 1 | 0 | 0 |
| tools.openapi | 9 | 0 | 9 | 0 | 0 | 9 | 0 | 0 |
| translate.openapi | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 0 |
| users-export.openapi | 3 | 0 | 3 | 0 | 0 | 3 | 0 | 0 |
| users-import.openapi | 3 | 0 | 3 | 0 | 0 | 3 | 0 | 0 |
| users.openapi | 14 | 0 | 14 | 0 | 0 | 14 | 0 | 0 |

**inbox-service totals:** 45 tests, 0 passed, 45 failed (5xx: 0, schema: 2, status_code: 42, content_type: 1, other: 0)

## Authz Escapes (CRITICAL)
_Any 2xx response from an agency/admin-scoped endpoint reached with the CUSTOMER-type fuzz token. These are potential authorization bypass vulnerabilities._

None detected — all agency/admin-scoped paths returned non-2xx with customer token. GOOD.

## Notable Findings

### 5xx Server Errors (2 total)
| Service | Definition | Method | Path | Snippet |
|---|---|---|---|---|
| ai-agent-automation-service | tracing.openapi | POST | `/tracing/voice-logs` | 1. Test Case ID: 4nAZBy  - Server error  [500] Internal Server Error:      `{"success":false,"message":"Failed to fetch  |
| ai-agent-automation-service | voice.openapi | POST | `/voice/participant-token` | 1. Test Case ID: mfzuDT  - Server error  - Undocumented HTTP status code      Received: 500     Documented: 200, 400  [5 |

### Schema Conformance Failures (68 total)
| Pattern | Count | Example Path |
|---|---|---|
| "data" is a required property | 57 | `/admin/partner-assignments` |
| 1. Test Case ID: ltnlrj

- Response violates schema

    null is not of type "ob | 1 | `/agencies/add-whatsapp-keys` |
| 1. Test Case ID: moLGUs

- Response violates schema

    null is not of type "ob | 1 | `/agencies/retention-policy` |
| 1. Test Case ID: kDVEm4

- Response violates schema

    null is not of type "ob | 1 | `/agencies/status/{_id}` |
| 1. Test Case ID: y2fSf7

- Response violates schema

    null is not of type "ob | 1 | `/agencies/v2/meta/set-default/{slug}/{id}` |
| 1. Test Case ID: c7Fc8e

- Response violates schema

    null is not of type "ob | 1 | `/agencies/update-whatsapp-keys/{id}` |
| 1. Test Case ID: i0bGDI

- Response violates schema

    null is not of type "ob | 1 | `/agencies/v2/meta/status/{slug}/{id}` |
| 1. Test Case ID: 1aX9LV

- Response violates schema

    null is not of type "ob | 1 | `/agent` |
| 1. Test Case ID: ETQscG

- Response violates schema

    null is not of type "ob | 1 | `/customer/flow-template-by-id` |
| 1. Test Case ID: Ff5lUh

- Response violates schema

    null is not of type "ob | 1 | `/auth/partner-onboarding/update-certificate/{id}` |
| 1. Test Case ID: NDfKME

- Response violates schema

    null is not of type "ob | 1 | `/tags` |
| 1. Test Case ID: l3tios

- Response violates schema

    ["value-1"] is not of t | 1 | `/translate/messages` |

### Status Code Conformance Issues (235 total)
| Service | Definition | Path | Snippet |
|---|---|---|---|
| user-service | admin-roles.openapi | `/admin/roles` | 1. Test Case ID: IoeiR2  - Undocumented HTTP status code      Received: 403     Documented: 200, 400, 401  [403] Forbidd |
| user-service | admin-roles.openapi | `/admin/roles/{id}` | 1. Test Case ID: 8I37PL  - Undocumented HTTP status code      Received: 403     Documented: 200, 400, 401  [403] Forbidd |
| user-service | admin-team-members.openapi | `/admin/team-members` | 1. Test Case ID: 3hXiKe  - Undocumented HTTP status code      Received: 403     Documented: 200, 400, 401  [403] Forbidd |
| user-service | admin-team-members.openapi | `/admin/team-members/{id}` | 1. Test Case ID: 0IIThR  - Undocumented HTTP status code      Received: 403     Documented: 200, 400, 401  [403] Forbidd |
| user-service | agency.openapi | `/agencies/access-blocks` | 1. Test Case ID: DfW9y4  - Undocumented HTTP status code      Received: 403     Documented: 200, 400  [403] Forbidden:   |
| user-service | agency.openapi | `/agencies/connect-dns` | 1. Test Case ID: CdzpEd  - Undocumented HTTP status code      Received: 403     Documented: 200, 400  [403] Forbidden:   |
| user-service | agency.openapi | `/agencies/permanent-token` | 1. Test Case ID: FZsq7n  - Undocumented HTTP status code      Received: 401     Documented: 200, 400  [401] Unauthorized |
| user-service | agency.openapi | `/agencies/reseller/create` | 1. Test Case ID: hfS13N  - Undocumented HTTP status code      Received: 403     Documented: 200, 400  [403] Forbidden:   |
| user-service | agency.openapi | `/agencies/templates/categories/{type}` | 1. Test Case ID: PZjCjc  - Undocumented HTTP status code      Received: 403     Documented: 200, 400  [403] Forbidden:   |
| user-service | agency.openapi | `/agencies/templates/tags/{type}` | 1. Test Case ID: VhsFp2  - Undocumented HTTP status code      Received: 403     Documented: 200, 400  [403] Forbidden:   |
| user-service | agency.openapi | `/agencies/templates/{type}` | 1. Test Case ID: g0Hpj8  - Undocumented HTTP status code      Received: 403     Documented: 200, 400  [403] Forbidden:   |
| user-service | agency.openapi | `/agencies/delete/{_id}` | 1. Test Case ID: KLYpHa  - Undocumented HTTP status code      Received: 401     Documented: 200, 400  [401] Unauthorized |
| user-service | agency.openapi | `/agencies/disconnect-key` | 1. Test Case ID: MB6W7T  - Undocumented HTTP status code      Received: 403     Documented: 200, 400  [403] Forbidden:   |
| user-service | agency.openapi | `/agencies/make-url` | 1. Test Case ID: u52wUm  - Undocumented HTTP status code      Received: 403     Documented: 200, 400  [403] Forbidden:   |
| user-service | agency.openapi | `/agencies/permanent-token` | 1. Test Case ID: oaDBQf  - Undocumented HTTP status code      Received: 401     Documented: 200, 400  [401] Unauthorized |
