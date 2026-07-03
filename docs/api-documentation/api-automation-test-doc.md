# API Automation Test Doc

> Auto-generated from automated Playwright API tests.
> Run `npm run generate:api-automation-test-doc` to refresh this file after adding or updating test coverage.

## User

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-17446 | GET /agency-public/details/{_id} returns agency public details | @smoke @functional | /agency-public/details/{_id} |
| BP-TC-17481 | GET /analytics/count returns agency signup counts | @smoke @functional | /analytics/count |
| BP-TC-17516 | GET /old-analytics/customers-count returns customer counters | @smoke @functional | /old-analytics/customers-count |
| BP-TC-17551 | GET /analytics/agency lists active agencies | @smoke @functional | /analytics/agency |
| BP-TC-17586 | GET /analytics/customer-by-agency lists customers for the current agency | @smoke @functional | /analytics/customer-by-agency |
| BP-TC-17621 | GET /analytics/customers returns paginated analytics customers | @smoke @functional | /analytics/customers |
| BP-TC-17656 | GET /analytics/customers-count returns agency customer totals | @smoke @functional | /analytics/customers-count |
| BP-TC-17725 | GET /auth/agency returns agency config | @smoke @functional | /auth/agency |
| BP-TC-17760 | POST /auth/agency-login returns agency access token | @smoke @functional | /auth/agency-login |
| BP-TC-17794 | GET /auth/agency-meta/landing-page returns landing page meta | @smoke @functional | /auth/agency-meta/landing-page |
| BP-TC-17829 | POST /auth/app-login smoke coverage | @smoke @functional | /auth/app-login |
| BP-TC-17863 | POST /auth/app-login/v2 smoke coverage | @smoke @functional | /auth/app-login/v2 |
| BP-TC-17931 | GET /auth/check-email finds the QA customer email | @smoke @functional | /auth/check-email |
| BP-TC-17966 | GET /auth/check-email/super-admin accepts configured super-admin email | @smoke @functional | /auth/check-email/super-admin |
| BP-TC-18001 | GET /auth/check-email/v2 checks email within agency | @smoke @functional | /auth/check-email/v2 |
| BP-TC-18036 | GET /auth/get-token smoke coverage | @smoke @functional | /auth/get-token |
| BP-TC-18071 | GET /auth/heartbeat returns success for a valid token | @smoke @functional | /auth/heartbeat |
| BP-TC-18106 | POST /auth/login returns a customer access token | @smoke @functional | /auth/login |
| BP-TC-18140 | POST /auth/login/super-admin smoke coverage | @smoke @functional | /auth/login/super-admin |
| BP-TC-18174 | POST /auth/login/v2 returns a customer access token | @smoke @functional | /auth/login/v2 |
| BP-TC-18208 | POST /auth/login/via-agency smoke coverage | @smoke @functional | /auth/login/via-agency |
| BP-TC-18243 | DELETE /auth/logout logs out a disposable user | @smoke @functional @destructive | /auth/logout |
| BP-TC-18276 | POST /auth/reset-password requests a reset for a disposable user | @smoke @functional @destructive | /auth/reset-password |
| BP-TC-18344 | POST /auth/send-change-email-otp/{_id}/{type} smoke coverage | @smoke @functional | /auth/send-change-email-otp/{_id}/{type} |
| BP-TC-18378 | POST /auth/send-email-verification-code/{_id} smoke coverage | @smoke @functional | /auth/send-email-verification-code/{_id} |
| BP-TC-18480 | POST /auth/verify-otp/super-admin smoke coverage | @smoke @functional | /auth/verify-otp/super-admin |
| BP-TC-18548 | POST /auth/verify-reset-password-code smoke coverage | @smoke @functional | /auth/verify-reset-password-code |

