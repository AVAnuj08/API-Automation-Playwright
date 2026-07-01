# Master Test Case Summary — BotPenguin API Test Suite

**Total Services:** 18  
**Total APIs:** 629  
**Total Test Cases:** 21678

## 1. Overall Breakdown by Test Category

| Category | Test Case Count | % of Total |
|---|---|---|
| Positive | 2179 | 10.1% |
| Negative | 6919 | 31.9% |
| Edge | 6290 | 29.0% |
| Security | 6290 | 29.0% |
| **Total** | **21678** | **100%** |

## 2. Overall Breakdown by Test Suite

| Test Suite | Test Case Count | % of Total |
|---|---|---|
| Smoke | 471 | 2.2% |
| Regression | 9098 | 42.0% |
| Security | 6290 | 29.0% |

_Note: Smoke, Regression, and Security are test-suite tags applied on top of the Positive/Negative/Edge/Security category classification above — a single test case can belong to more than one suite, so suite counts are not additive with category counts._

## 3. Overall Breakdown by Priority

| Priority | Test Case Count | % of Total |
|---|---|---|
| P0 | 8841 | 40.8% |
| P1 | 6320 | 29.2% |
| P2 | 6517 | 30.1% |

## 4. Per-Service Breakdown

| Service | APIs | Total TCs | Positive | Negative | Edge | Security | Smoke | Regression | P0 | P1 | P2 | Test Case File |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ai-agent-automation-service | 33 | 1135 | 112 | 363 | 330 | 330 | 26 | 475 | 137 | 493 | 505 | [ai-agent-automation-service_test_cases.md](./ai-agent-automation-service_test_cases.md) |
| analytics-service | 67 | 2343 | 266 | 737 | 670 | 670 | 67 | 1003 | 0 | 1139 | 1204 | [analytics-service_test_cases.md](./analytics-service_test_cases.md) |
| bot-builder-service | 5 | 171 | 16 | 55 | 50 | 50 | 5 | 71 | 0 | 85 | 86 | [bot-builder-service_test_cases.md](./bot-builder-service_test_cases.md) |
| common-features-service | 10 | 343 | 33 | 110 | 100 | 100 | 6 | 143 | 35 | 152 | 156 | [common-features-service_test_cases.md](./common-features-service_test_cases.md) |
| facebook-automation-service | 22 | 762 | 80 | 242 | 220 | 220 | 20 | 322 | 0 | 374 | 388 | [facebook-automation-service_test_cases.md](./facebook-automation-service_test_cases.md) |
| help-center-service | 11 | 377 | 36 | 121 | 110 | 110 | 5 | 157 | 0 | 187 | 190 | [help-center-service_test_cases.md](./help-center-service_test_cases.md) |
| inbox-service | 49 | 1677 | 158 | 539 | 490 | 490 | 31 | 697 | 0 | 833 | 844 | [inbox-service_test_cases.md](./inbox-service_test_cases.md) |
| integration-service | 15 | 513 | 48 | 165 | 150 | 150 | 11 | 213 | 68 | 221 | 224 | [integration-service_test_cases.md](./integration-service_test_cases.md) |
| ip-service | 1 | 35 | 4 | 11 | 10 | 10 | 1 | 15 | 0 | 17 | 18 | [ip-service_test_cases.md](./ip-service_test_cases.md) |
| messaging-automation-service | 51 | 1751 | 170 | 561 | 510 | 510 | 39 | 731 | 68 | 833 | 850 | [messaging-automation-service_test_cases.md](./messaging-automation-service_test_cases.md) |
| messaging-service | 18 | 623 | 65 | 198 | 180 | 180 | 13 | 263 | 0 | 306 | 317 | [messaging-service_test_cases.md](./messaging-service_test_cases.md) |
| real-time-service | 10 | 341 | 31 | 110 | 100 | 100 | 4 | 141 | 341 | 0 | 0 | [real-time-service_test_cases.md](./real-time-service_test_cases.md) |
| subscription-service | 62 | 2143 | 221 | 682 | 620 | 620 | 51 | 903 | 2143 | 0 | 0 | [subscription-service_test_cases.md](./subscription-service_test_cases.md) |
| subscription-v2-service | 127 | 4369 | 432 | 1397 | 1270 | 1270 | 75 | 1829 | 4369 | 0 | 0 | [subscription-v2-service_test_cases.md](./subscription-v2-service_test_cases.md) |
| telegram-automation-service | 22 | 760 | 78 | 242 | 220 | 220 | 18 | 320 | 68 | 340 | 352 | [telegram-automation-service_test_cases.md](./telegram-automation-service_test_cases.md) |
| upload-service | 3 | 102 | 9 | 33 | 30 | 30 | 3 | 42 | 102 | 0 | 0 | [upload-service_test_cases.md](./upload-service_test_cases.md) |
| user-service | 92 | 3161 | 309 | 1012 | 920 | 920 | 69 | 1321 | 1476 | 830 | 855 | [user-service_test_cases.md](./user-service_test_cases.md) |
| whatsapp-automation-service | 31 | 1072 | 111 | 341 | 310 | 310 | 27 | 452 | 34 | 510 | 528 | [whatsapp-automation-service_test_cases.md](./whatsapp-automation-service_test_cases.md) |
| **TOTAL** | **629** | **21678** | **2179** | **6919** | **6290** | **6290** | **471** | **9098** | **8841** | **6320** | **6517** | |

## 5. Coverage Notes by Service

| Service | Endpoint Count | Total TCs | Primary Coverage Notes |
|---|---|---|---|
| ai-agent-automation-service | 33 | 1135 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| analytics-service | 67 | 2343 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| bot-builder-service | 5 | 171 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| common-features-service | 10 | 343 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| facebook-automation-service | 22 | 762 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| help-center-service | 11 | 377 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| inbox-service | 49 | 1677 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| integration-service | 15 | 513 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| ip-service | 1 | 35 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| messaging-automation-service | 51 | 1751 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| messaging-service | 18 | 623 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| real-time-service | 10 | 341 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| subscription-service | 62 | 2143 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| subscription-v2-service | 127 | 4369 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| telegram-automation-service | 22 | 760 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| upload-service | 3 | 102 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| user-service | 92 | 3161 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |
| whatsapp-automation-service | 31 | 1072 | Each API has method-relevant positive cases plus negative, edge, and security coverage based on API test cases.md. |

## 6. Individual Test Case Files

Each service has its own detailed markdown file containing every individual test case (TC ID, Category, Priority, Scenario, Tags, Inputs, Preconditions, Steps, Expected Result, Postconditions), grouped by API endpoint:

- **ai-agent-automation-service** — 1135 test cases across 33 APIs → [`ai-agent-automation-service_test_cases.md`](./ai-agent-automation-service_test_cases.md)
- **analytics-service** — 2343 test cases across 67 APIs → [`analytics-service_test_cases.md`](./analytics-service_test_cases.md)
- **bot-builder-service** — 171 test cases across 5 APIs → [`bot-builder-service_test_cases.md`](./bot-builder-service_test_cases.md)
- **common-features-service** — 343 test cases across 10 APIs → [`common-features-service_test_cases.md`](./common-features-service_test_cases.md)
- **facebook-automation-service** — 762 test cases across 22 APIs → [`facebook-automation-service_test_cases.md`](./facebook-automation-service_test_cases.md)
- **help-center-service** — 377 test cases across 11 APIs → [`help-center-service_test_cases.md`](./help-center-service_test_cases.md)
- **inbox-service** — 1677 test cases across 49 APIs → [`inbox-service_test_cases.md`](./inbox-service_test_cases.md)
- **integration-service** — 513 test cases across 15 APIs → [`integration-service_test_cases.md`](./integration-service_test_cases.md)
- **ip-service** — 35 test cases across 1 APIs → [`ip-service_test_cases.md`](./ip-service_test_cases.md)
- **messaging-automation-service** — 1751 test cases across 51 APIs → [`messaging-automation-service_test_cases.md`](./messaging-automation-service_test_cases.md)
- **messaging-service** — 623 test cases across 18 APIs → [`messaging-service_test_cases.md`](./messaging-service_test_cases.md)
- **real-time-service** — 341 test cases across 10 APIs → [`real-time-service_test_cases.md`](./real-time-service_test_cases.md)
- **subscription-service** — 2143 test cases across 62 APIs → [`subscription-service_test_cases.md`](./subscription-service_test_cases.md)
- **subscription-v2-service** — 4369 test cases across 127 APIs → [`subscription-v2-service_test_cases.md`](./subscription-v2-service_test_cases.md)
- **telegram-automation-service** — 760 test cases across 22 APIs → [`telegram-automation-service_test_cases.md`](./telegram-automation-service_test_cases.md)
- **upload-service** — 102 test cases across 3 APIs → [`upload-service_test_cases.md`](./upload-service_test_cases.md)
- **user-service** — 3161 test cases across 92 APIs → [`user-service_test_cases.md`](./user-service_test_cases.md)
- **whatsapp-automation-service** — 1072 test cases across 31 APIs → [`whatsapp-automation-service_test_cases.md`](./whatsapp-automation-service_test_cases.md)