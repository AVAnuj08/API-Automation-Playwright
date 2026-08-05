# API Endpoint Reference

> Auto-generated reference of all API endpoints extracted from `BP___API_Test_Cases.xlsx`.
> Use this file as ground-truth context for endpoint names, methods, and functionality when writing code, tests, or automation (e.g. with Codex, Claude Code, or other AI coding tools).

## How to use this file
- Each section below corresponds to a service/module (matches the sheet names in the source spreadsheet).
- `API ID` maps back to the original spreadsheet's `API ID` column, in case you need to cross-reference full test case details (preconditions, request/response shape, steps, expected results).
- `Endpoint` is the literal route path — treat it as authoritative when generating client code, routes, or mocks.
- `Priority` reflects business priority (P0 = critical, P1 = high, etc.) as tagged in the source test cases.
- This file only lists **unique endpoints** (deduplicated); the spreadsheet has many test cases per endpoint (positive/negative/edge cases) which are not repeated here.

**Total services:** 18  
**Total unique API endpoints:** 629

## Table of Contents
- [User](#user) (92 APIs)
- [Subscription V2](#subscription-v2) (127 APIs)
- [Subscription](#subscription) (62 APIs)
- [Analytics](#analytics) (67 APIs)
- [Messaging Auto](#messaging-auto) (51 APIs)
- [Inbox](#inbox) (49 APIs)
- [Whatsapp Auto](#whatsapp-auto) (31 APIs)
- [Ai Agent Auto](#ai-agent-auto) (33 APIs)
- [Telegram Auto](#telegram-auto) (22 APIs)
- [Facebook Auto](#facebook-auto) (22 APIs)
- [Messaging](#messaging) (18 APIs)
- [Integration](#integration) (15 APIs)
- [Help Center](#help-center) (11 APIs)
- [Common Features](#common-features) (10 APIs)
- [Bot Builder](#bot-builder) (5 APIs)
- [Real Time](#real-time) (10 APIs)
- [Upload](#upload) (3 APIs)
- [Ip](#ip) (1 APIs)

---

## User

**Endpoint count:** 92

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0507 | GET | `/agency-public/details/{_id}` | Get public agency details | P1 |
| API-0508 | GET | `/analytics/count` | Count agency signups in date range | P0 |
| API-0509 | GET | `/old-analytics/customers-count` | Get agency customer counters (authenticated mount) | P0 |
| API-0510 | GET | `/analytics/agency` | List active agencies | P1 |
| API-0511 | GET | `/analytics/customer-by-agency` | List active customers by agency | P1 |
| API-0512 | GET | `/analytics/customers` | List customers for analytics | P1 |
| API-0513 | GET | `/analytics/customers-count` | Get agency customer counters | P1 |
| API-0514 | PUT | `/auth/account-verify/{code}` | Verify account with email code | P0 |
| API-0515 | GET | `/auth/agency` | Get public agency config by domain | P0 |
| API-0516 | POST | `/auth/agency-login` | Agency login | P0 |
| API-0517 | GET | `/auth/agency-meta/landing-page` | Get agency landing page meta | P0 |
| API-0518 | POST | `/auth/app-login` | Deprecated mobile app login | P0 |
| API-0519 | POST | `/auth/app-login/v2` | Mobile app login v2 | P0 |
| API-0520 | PUT | `/auth/change-password` | Change password | P0 |
| API-0521 | GET | `/auth/check-email` | Check whether an email exists | P0 |
| API-0522 | GET | `/auth/check-email/super-admin` | Check super-admin email | P0 |
| API-0523 | GET | `/auth/check-email/v2` | Check email for inactive customer management | P0 |
| API-0524 | GET | `/auth/get-token` | Exchange permanent token for access token | P0 |
| API-0525 | GET | `/auth/heartbeat` | Heartbeat | P0 |
| API-0526 | POST | `/auth/login` | Customer login | P0 |
| API-0527 | POST | `/auth/login/super-admin` | Super-admin password verification | P0 |
| API-0528 | POST | `/auth/login/v2` | Unified login v2 | P0 |
| API-0529 | POST | `/auth/login/via-agency` | Login via agency access flow | P0 |
| API-0530 | DELETE | `/auth/logout` | Logout | P0 |
| API-0531 | POST | `/auth/reset-password` | Request password reset | P0 |
| API-0532 | PUT | `/auth/reset-password/{code}` | Reset password | P0 |
| API-0533 | POST | `/auth/send-change-email-otp/{_id}/{type}` | Send email-change OTP | P0 |
| API-0534 | POST | `/auth/send-email-verification-code/{_id}` | Send signup verification email | P0 |
| API-0535 | PUT | `/auth/set-new-password` | Set initial social password | P0 |
| API-0536 | POST | `/auth/social-login` | Social login | P0 |
| API-0537 | POST | `/auth/verify-otp/super-admin` | Verify super-admin OTP | P0 |
| API-0538 | PUT | `/auth/verify-otp/{_id}/{type}` | Verify email-change OTP | P0 |
| API-0539 | POST | `/auth/verify-reset-password-code` | Verify password reset code | P0 |
| API-0540 | DELETE | `/business-hours` | Delete business hours | P1 |
| API-0541 | GET | `/business-hours` | List business hours | P1 |
| API-0542 | POST | `/business-hours` | Create business hour | P1 |
| API-0543 | PUT | `/business-hours/{id}` | Update business hour | P1 |
| API-0544 | GET | `/chatGPT` | Get ChatGPT settings | P1 |
| API-0545 | PUT | `/chatGPT` | Update ChatGPT settings | P1 |
| API-0546 | DELETE | `/customer` | Delete authenticated customer | P0 |
| API-0547 | GET | `/customer` | Get authenticated profile | P0 |
| API-0548 | PUT | `/customer` | Update authenticated profile | P0 |
| API-0549 | POST | `/customer/add` | Create customer from permanent token | P0 |
| API-0550 | GET | `/customer/check-version` | Check active subscription version | P0 |
| API-0551 | POST | `/customer/permanent-token` | Create customer permanent token | P0 |
| API-0552 | PUT | `/customer/permanent-token` | Deactivate customer permanent token | P0 |
| API-0553 | POST | `/customer` | Create customer | P1 |
| API-0554 | PUT | `/customer/alert-settings` | Update alert settings | P1 |
| API-0555 | GET | `/customer/analytics` | Get customer analytics | P1 |
| API-0556 | PUT | `/customer/bot-templates/template-like-count` | Increment template like count | P1 |
| API-0557 | PUT | `/customer/bot-templates/template-use-count` | Increment template use count | P1 |
| API-0558 | GET | `/customer/contact-info` | Search customer contact info | P1 |
| API-0559 | POST | `/customer/create` | Create customer v2 | P1 |
| API-0560 | DELETE | `/customer/delete/{_id}` | Delete customer at agency level | P1 |
| API-0561 | POST | `/customer/flow-template-by-id` | Fetch flow template by id | P1 |
| API-0562 | GET | `/customer/impersonate/{_id}` | Impersonate customer | P1 |
| API-0563 | POST | `/customer/leadsquared-lead-update` | Deprecated LeadSquared hook | P1 |
| API-0564 | PUT | `/customer/like-template/{type}` | Save liked template ids | P1 |
| API-0565 | GET | `/customer/list` | List customers | P1 |
| API-0566 | GET | `/customer/list/freezed` | List freezed customers | P1 |
| API-0567 | GET | `/customer/list/v2` | List customers v2 | P1 |
| API-0568 | POST | `/customer/onboarding` | Store onboarding data | P1 |
| API-0569 | PUT | `/customer/profile` | Update profile details | P1 |
| API-0570 | PUT | `/customer/read-messages` | Reset unread messages | P1 |
| API-0571 | PUT | `/customer/suspend-account` | Suspend or reactivate customer account | P1 |
| API-0572 | POST | `/customer/templates/categories` | List template categories available to customer | P1 |
| API-0573 | GET | `/customer/templates/{type}` | List visible templates for customer | P1 |
| API-0574 | DELETE | `/customer/{_id}` | Delete customer by id | P1 |
| API-0575 | GET | `/customer/{_id}` | Get customer by id | P1 |
| API-0576 | PUT | `/customer/{_id}` | Update customer by id | P1 |
| API-0577 | PATCH | `/customer/{customer}/activate` | Activate customer | P1 |
| API-0578 | PATCH | `/customer/{customer}/change-limit` | Change customer message limit | P1 |
| API-0579 | PATCH | `/customer/{customer}/deactivate` | Deactivate customer | P1 |
| API-0580 | GET | `/domains` | List managed domains | P1 |
| API-0581 | POST | `/domains` | Add domain | P1 |
| API-0582 | POST | `/domains/delete` | Delete domain | P1 |
| API-0583 | POST | `/domains/fetch-domain` | Fetch domain status | P1 |
| API-0584 | POST | `/domains/renew` | Renew domain | P1 |
| API-0585 | GET | `/ext/get-user-token` | Get or create user permanent token | P0 |
| API-0586 | GET | `/feedback` | Get authenticated user feedback | P0 |
| API-0587 | POST | `/feedback` | Create feedback | P1 |
| API-0588 | GET | `/feedback/agency` | List agency feedback | P1 |
| API-0589 | POST | `/auth/partner-onboarding/agency-verify-email` | Verify onboarding email | P0 |
| API-0590 | POST | `/auth/partner-onboarding/certificate` | Create onboarding certificate | P0 |
| API-0591 | GET | `/auth/partner-onboarding/onboarding-does-exist` | Check onboarding record | P0 |
| API-0592 | POST | `/auth/partner-onboarding/register-partner-onboarding` | Register onboarding | P0 |
| API-0593 | PUT | `/auth/partner-onboarding/update-certificate/{id}` | Update onboarding certificate | P0 |
| API-0594 | PUT | `/auth/partner-onboarding/update-partner-onboarding` | Update onboarding | P0 |
| API-0595 | GET | `/public/uptime-monitor` | Get uptime monitor details | P1 |
| API-0596 | POST | `/required-actions` | List required actions | P1 |
| API-0597 | GET | `/table-configurations` | Get table configuration | P1 |
| API-0598 | PUT | `/table-configurations` | Update table configuration | P1 |

## Subscription V2

**Endpoint count:** 127

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0355 | GET | `/subscription-activity` | GET /subscription-activity | P0 |
| API-0356 | GET | `/addon` | List addons for the current agency | P0 |
| API-0357 | POST | `/addon` | Create an addon | P0 |
| API-0358 | GET | `/addon/available-addons` | Get customer-visible available addons | P0 |
| API-0359 | PUT | `/addon/calculate` | Calculate addon purchase totals | P0 |
| API-0360 | PUT | `/addon/set-visibility/{id}` | Set addon visibility | P0 |
| API-0361 | PUT | `/addon/status` | Update addon status | P0 |
| API-0362 | PUT | `/addon/{id}` | Update an addon | P0 |
| API-0363 | GET | `/analytics` | GET /analytics | P0 |
| API-0364 | GET | `/configuration` | GET /configuration | P0 |
| API-0365 | PUT | `/configuration` | PUT /configuration | P0 |
| API-0366 | DELETE | `/configuration/tax` | DELETE /configuration/tax | P0 |
| API-0367 | GET | `/configuration/translations/{lang}` | GET /configuration/translations/{lang} | P0 |
| API-0368 | GET | `/configuration/used-currencies` | GET /configuration/used-currencies | P0 |
| API-0369 | GET | `/customer` | GET /customer | P0 |
| API-0370 | POST | `/customer` | POST /customer | P0 |
| API-0371 | GET | `/customer/{id}` | GET /customer/{id} | P0 |
| API-0372 | POST | `/deal/buy-deal` | POST /deal/buy-deal | P0 |
| API-0373 | POST | `/deal/create-deal` | POST /deal/create-deal | P0 |
| API-0374 | GET | `/deal/ltd/{ltdId}` | GET /deal/ltd/{ltdId} | P0 |
| API-0375 | PUT | `/deal/update-deal/{uuid}` | PUT /deal/update-deal/{uuid} | P0 |
| API-0376 | GET | `/deal/{uuid}` | GET /deal/{uuid} | P0 |
| API-0377 | POST | `/ltd/create-deal` | POST /ltd/create-deal | P0 |
| API-0378 | DELETE | `/ltd/deal/{dealId}` | DELETE /ltd/deal/{dealId} | P0 |
| API-0379 | GET | `/ltd/deals` | GET /ltd/deals | P0 |
| API-0380 | PUT | `/ltd/update-deal/{dealId}` | PUT /ltd/update-deal/{dealId} | P0 |
| API-0381 | GET | `/partner/activity` | GET /partner/activity | P0 |
| API-0382 | GET | `/partner/addon` | GET /partner/addon | P0 |
| API-0383 | POST | `/partner/addon` | POST /partner/addon | P0 |
| API-0384 | GET | `/partner/addon/available-addons` | GET /partner/addon/available-addons | P0 |
| API-0385 | PUT | `/partner/addon/set-visibility/{id}` | PUT /partner/addon/set-visibility/{id} | P0 |
| API-0386 | PUT | `/partner/addon/status` | PUT /partner/addon/status | P0 |
| API-0387 | PUT | `/partner/addon/{id}` | PUT /partner/addon/{id} | P0 |
| API-0388 | GET | `/partner/configuration` | GET /partner/configuration | P0 |
| API-0389 | PUT | `/partner/configuration` | PUT /partner/configuration | P0 |
| API-0390 | DELETE | `/partner/configuration/tax` | DELETE /partner/configuration/tax | P0 |
| API-0391 | GET | `/partner/configuration/used-currencies` | GET /partner/configuration/used-currencies | P0 |
| API-0392 | GET | `/partner/payment-method` | GET /partner/payment-method | P0 |
| API-0393 | PUT | `/partner/payment-method` | PUT /partner/payment-method | P0 |
| API-0394 | GET | `/partner/plan` | GET /partner/plan | P0 |
| API-0395 | PUT | `/partner/plan` | PUT /partner/plan | P0 |
| API-0396 | GET | `/partner/plan/available-plan` | GET /partner/plan/available-plan | P0 |
| API-0397 | PUT | `/partner/plan/make-default` | PUT /partner/plan/make-default | P0 |
| API-0398 | PUT | `/partner/plan/set-visibility/{planId}` | PUT /partner/plan/set-visibility/{planId} | P0 |
| API-0399 | PUT | `/partner/plan/status` | PUT /partner/plan/status | P0 |
| API-0400 | PUT | `/partner/plan/update-active-plan` | PUT /partner/plan/update-active-plan | P0 |
| API-0401 | GET | `/partner/request` | GET /partner/request | P0 |
| API-0402 | POST | `/partner/request` | POST /partner/request | P0 |
| API-0403 | GET | `/partner/subscription` | GET /partner/subscription | P0 |
| API-0404 | PUT | `/partner/subscription` | PUT /partner/subscription | P0 |
| API-0405 | POST | `/partner/subscription/addon` | POST /partner/subscription/addon | P0 |
| API-0406 | GET | `/partner/subscription/addon-subscription` | GET /partner/subscription/addon-subscription | P0 |
| API-0407 | POST | `/partner/subscription/addon/direct` | POST /partner/subscription/addon/direct | P0 |
| API-0408 | PUT | `/partner/subscription/calculate` | PUT /partner/subscription/calculate | P0 |
| API-0409 | PUT | `/partner/subscription/calculate-addon` | PUT /partner/subscription/calculate-addon | P0 |
| API-0410 | PUT | `/partner/subscription/direct` | PUT /partner/subscription/direct | P0 |
| API-0411 | GET | `/partner/subscription/view-subscription` | GET /partner/subscription/view-subscription | P0 |
| API-0412 | GET | `/partner/transaction/agencies` | GET /partner/transaction/agencies | P0 |
| API-0413 | GET | `/partner/transaction/download-invoice/{transactionId}` | GET /partner/transaction/download-invoice/{transactionId} | P0 |
| API-0414 | GET | `/partner/transaction/invoice` | GET /partner/transaction/invoice | P0 |
| API-0415 | GET | `/partner/transaction/send-invoice/{transactionId}` | GET /partner/transaction/send-invoice/{transactionId} | P0 |
| API-0416 | PUT | `/partner/transaction/update-invoices` | PUT /partner/transaction/update-invoices | P0 |
| API-0417 | GET | `/payment-method` | GET /payment-method | P0 |
| API-0418 | PUT | `/payment-method` | PUT /payment-method | P0 |
| API-0419 | PUT | `/payment-method/detach-card` | PUT /payment-method/detach-card | P0 |
| API-0420 | DELETE | `/payment-method/detach-razorpay-card` | DELETE /payment-method/detach-razorpay-card | P0 |
| API-0421 | GET | `/payment-method/moyasar-token` | GET /payment-method/moyasar-token | P0 |
| API-0422 | GET | `/payment-method/razorpay-card` | GET /payment-method/razorpay-card | P0 |
| API-0423 | GET | `/plan` | GET /plan | P0 |
| API-0424 | PUT | `/plan` | PUT /plan | P0 |
| API-0425 | GET | `/plan/available-plan` | GET /plan/available-plan | P0 |
| API-0426 | GET | `/plan/check-version` | GET /plan/check-version | P0 |
| API-0427 | PUT | `/plan/make-default` | PUT /plan/make-default | P0 |
| API-0428 | PUT | `/plan/set-visibility/{planId}` | PUT /plan/set-visibility/{planId} | P0 |
| API-0429 | PUT | `/plan/status` | PUT /plan/status | P0 |
| API-0430 | PUT | `/plan/update-active-plan` | PUT /plan/update-active-plan | P0 |
| API-0431 | GET | `/request` | GET /request | P0 |
| API-0432 | POST | `/request` | POST /request | P0 |
| API-0433 | PUT | `/request/status` | PUT /request/status | P0 |
| API-0434 | GET | `/request/upgrade-request` | GET /request/upgrade-request | P0 |
| API-0435 | POST | `/request/upgrade-request` | POST /request/upgrade-request | P0 |
| API-0436 | DELETE | `/request/upgrade-request/{id}` | DELETE /request/upgrade-request/{id} | P0 |
| API-0437 | GET | `/reseller/addon` | GET /reseller/addon | P0 |
| API-0438 | POST | `/reseller/addon` | POST /reseller/addon | P0 |
| API-0439 | GET | `/reseller/addon/available-addons` | GET /reseller/addon/available-addons | P0 |
| API-0440 | PUT | `/reseller/addon/set-visibility/{id}` | PUT /reseller/addon/set-visibility/{id} | P0 |
| API-0441 | PUT | `/reseller/addon/status` | PUT /reseller/addon/status | P0 |
| API-0442 | PUT | `/reseller/addon/{id}` | PUT /reseller/addon/{id} | P0 |
| API-0443 | GET | `/reseller/plan` | GET /reseller/plan | P0 |
| API-0444 | PUT | `/reseller/plan` | PUT /reseller/plan | P0 |
| API-0445 | GET | `/reseller/plan/available-plan` | GET /reseller/plan/available-plan | P0 |
| API-0446 | PUT | `/reseller/plan/make-default` | PUT /reseller/plan/make-default | P0 |
| API-0447 | PUT | `/reseller/plan/set-visibility/{planId}` | PUT /reseller/plan/set-visibility/{planId} | P0 |
| API-0448 | PUT | `/reseller/plan/status` | PUT /reseller/plan/status | P0 |
| API-0449 | PUT | `/reseller/plan/update-active-plan` | PUT /reseller/plan/update-active-plan | P0 |
| API-0450 | GET | `/bot-mapping` | GET /bot-mapping | P0 |
| API-0451 | PUT | `/bot-mapping` | PUT /bot-mapping | P0 |
| API-0452 | GET | `/subscription` | GET /subscription | P0 |
| API-0453 | PUT | `/subscription` | PUT /subscription | P0 |
| API-0454 | POST | `/subscription/activate-trial` | POST /subscription/activate-trial | P0 |
| API-0455 | PUT | `/subscription/active-addon-subscription` | PUT /subscription/active-addon-subscription | P0 |
| API-0456 | POST | `/subscription/addon` | POST /subscription/addon | P0 |
| API-0457 | GET | `/subscription/addon-subscription` | GET /subscription/addon-subscription | P0 |
| API-0458 | POST | `/subscription/addon/direct` | POST /subscription/addon/direct | P0 |
| API-0459 | PUT | `/subscription/agent-white-label` | PUT /subscription/agent-white-label | P0 |
| API-0460 | PUT | `/subscription/bot-white-label` | PUT /subscription/bot-white-label | P0 |
| API-0461 | PUT | `/subscription/calculate` | PUT /subscription/calculate | P0 |
| API-0462 | POST | `/subscription/change-plan-by-agency` | POST /subscription/change-plan-by-agency | P0 |
| API-0463 | PUT | `/subscription/configure-calculate` | PUT /subscription/configure-calculate | P0 |
| API-0464 | PUT | `/subscription/configure-direct-subscription` | PUT /subscription/configure-direct-subscription | P0 |
| API-0465 | PUT | `/subscription/configure-subscription` | PUT /subscription/configure-subscription | P0 |
| API-0466 | PUT | `/subscription/direct` | PUT /subscription/direct | P0 |
| API-0467 | PUT | `/subscription/payment-details` | PUT /subscription/payment-details | P0 |
| API-0468 | GET | `/subscription/payment-processing/{id}` | GET /subscription/payment-processing/{id} | P0 |
| API-0469 | GET | `/subscription/payment-status` | GET /subscription/payment-status | P0 |
| API-0470 | POST | `/subscription/reactivate-trial` | POST /subscription/reactivate-trial | P0 |
| API-0471 | POST | `/subscription/save-payment-method` | POST /subscription/save-payment-method | P0 |
| API-0472 | POST | `/subscription/set-auto-pay` | POST /subscription/set-auto-pay | P0 |
| API-0473 | PUT | `/subscription/update-addon-next-due` | PUT /subscription/update-addon-next-due | P0 |
| API-0474 | PUT | `/subscription/update-next-due` | PUT /subscription/update-next-due | P0 |
| API-0475 | GET | `/subscription/view-subscription` | GET /subscription/view-subscription | P0 |
| API-0476 | GET | `/transaction/customers` | GET /transaction/customers | P0 |
| API-0477 | GET | `/transaction/download-invoice/{transactionId}` | GET /transaction/download-invoice/{transactionId} | P0 |
| API-0478 | GET | `/transaction/freeze` | GET /transaction/freeze | P0 |
| API-0479 | GET | `/transaction/invoice` | GET /transaction/invoice | P0 |
| API-0480 | GET | `/transaction/send-invoice/{transactionId}` | GET /transaction/send-invoice/{transactionId} | P0 |
| API-0481 | PUT | `/transaction/update-invoices` | PUT /transaction/update-invoices | P0 |

## Subscription

**Endpoint count:** 62

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0293 | GET | `/billing-address` | Get billing address | P0 |
| API-0294 | PUT | `/billing-address` | Update billing address | P0 |
| API-0295 | DELETE | `/cards` | Delete saved card sources | P0 |
| API-0296 | GET | `/cards` | Get saved card for customer | P0 |
| API-0297 | POST | `/cards` | Attach card to Stripe customer | P0 |
| API-0298 | POST | `/charge` | Charge customer (legacy) | P0 |
| API-0299 | POST | `/charges` | Create custom charge/tax | P0 |
| API-0300 | DELETE | `/charges/{id}` | Soft-delete charge | P0 |
| API-0301 | PUT | `/charges/{id}` | Update custom charge | P0 |
| API-0302 | GET | `/charges/{type}` | List charges by type | P0 |
| API-0303 | GET | `/chatGPT` | Check ChatGPT payment completion status | P0 |
| API-0304 | POST | `/coupons/{code}` | Validate coupon code for user and pricing option | P0 |
| API-0305 | GET | `/customers` | List Stripe customers | P0 |
| API-0306 | POST | `/customers` | Create Stripe customer | P0 |
| API-0307 | GET | `/customers/{id}` | Get Stripe customer by id | P0 |
| API-0308 | GET | `/invoices` | List Stripe invoices | P0 |
| API-0309 | POST | `/invoices` | Create Stripe invoice | P0 |
| API-0310 | GET | `/plans` | Get plans by currency | P0 |
| API-0311 | POST | `/plans` | Create plan | P0 |
| API-0312 | GET | `/plans/agency` | Get agency plans | P0 |
| API-0313 | POST | `/plans/agency` | Clone root plans to reseller agency | P0 |
| API-0314 | PUT | `/plans/agency` | Update agency plan | P0 |
| API-0315 | GET | `/plans/agency-plans` | Get agency dashboard plans | P0 |
| API-0316 | GET | `/plans/available-pricing` | Get available pricing | P0 |
| API-0317 | GET | `/plans/check-bot-limit` | Check bot creation limit | P0 |
| API-0318 | GET | `/plans/get-bots-count` | Get total bots count | P0 |
| API-0319 | GET | `/plans/plan-display-name` | Get website and WhatsApp plan display names | P0 |
| API-0320 | GET | `/plans-add-ons` | Get add-on plans for agency | P0 |
| API-0321 | POST | `/plans-add-ons` | Create/update add-on plans | P0 |
| API-0322 | PUT | `/plans-add-ons/{_id}/status` | Set add-on pricing option status | P0 |
| API-0323 | GET | `/plans-master/agency` | Get master plans by agency | P0 |
| API-0324 | PUT | `/plans-master/agency` | Update full master plan | P0 |
| API-0325 | GET | `/plans-master/agency-plans` | Get master plans for agency dashboard | P0 |
| API-0326 | PUT | `/plans-master/agency/update-whatsapp-plan` | Update only WhatsApp pricing for master plan | P0 |
| API-0327 | GET | `/plans-white-label` | Get white-label plans for agency | P0 |
| API-0328 | POST | `/plans-white-label` | Create/update white-label plans | P0 |
| API-0329 | PUT | `/plans-white-label/{_id}/status` | Set white-label pricing option status | P0 |
| API-0330 | GET | `/subscription-activity` | Get subscription activities by description/page | P0 |
| API-0331 | GET | `/subscription-activity/upcoming-downgrade-requests` | Get upcoming downgrade requests | P0 |
| API-0332 | GET | `/subscription-activity/upcoming-renewal` | Get upcoming renewals | P0 |
| API-0333 | POST | `/subscription-addon` | Purchase add-on message pack | P0 |
| API-0334 | GET | `/subscription-master` | Get/create WhatsApp master subscription for user | P0 |
| API-0335 | PUT | `/subscription-master` | Change WhatsApp/master service subscription | P0 |
| API-0336 | GET | `/subscription-master/reminder` | Trigger WhatsApp reminder (development-only, guarded by ENABLE_DEV_API) | P0 |
| API-0337 | GET | `/subscription-master/renew-subscription` | Trigger WhatsApp renew process (development-only, guarded by ENABLE_DEV_API) | P0 |
| API-0338 | PUT | `/subscription-master/whitelabel` | Update WhatsApp subscription via whitelabel agency flow | P0 |
| API-0339 | POST | `/subscription-whitelabel` | Purchase whitelabel pack | P0 |
| API-0340 | GET | `/subscription-whitelabel/opt-out` | List requested bot opt-outs | P0 |
| API-0341 | POST | `/subscription-whitelabel/opt-out` | Request bot opt-out from whitelabel | P0 |
| API-0342 | GET | `/subscription` | Get active subscription with add-ons and whitelabels | P0 |
| API-0343 | PUT | `/subscription` | Change website subscription plan | P0 |
| API-0344 | POST | `/subscription/discard-payment-link` | Discard pending payment link | P0 |
| API-0345 | GET | `/subscription/downgrade-request` | Check active downgrade request status | P0 |
| API-0346 | GET | `/subscription/pending-payments` | Get pending payment links | P0 |
| API-0347 | GET | `/subscription/reminder` | Trigger reminder processor (development only) | P0 |
| API-0348 | GET | `/subscription/renew-subscription` | Trigger renewal processor (development only) | P0 |
| API-0349 | PUT | `/subscription/whitelabel` | Update subscription by whitelabel agency action | P0 |
| API-0350 | GET | `/transactions/get-invoice-list` | Generate and email invoice list for date range (admin only) | P0 |
| API-0351 | GET | `/transactions/get-invoice/{id}` | Trigger invoice email for a transaction | P0 |
| API-0352 | GET | `/transactions/get-self-invoice/{id}` | Send invoice to custom email | P0 |
| API-0353 | GET | `/transactions/invoices` | List invoice transactions (admin only) | P0 |
| API-0354 | GET | `/transactions/list` | List user transactions | P0 |

## Analytics

**Endpoint count:** 67

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0034 | GET | `/analytics/agency/graphical` | Get agency graphical analytics | P1 |
| API-0035 | GET | `/analytics/v2/ai/frequent-topics` | Get frequent topics (word cloud data) | P1 |
| API-0036 | GET | `/analytics/v2/ai/response-effectiveness` | Get AI response effectiveness over time | P1 |
| API-0037 | GET | `/analytics/v2/ai/thumbs-up-down` | Get thumbs-up / thumbs-down counts over time | P1 |
| API-0038 | GET | `/analytics/agency/graphical` | Agency graphical analytics | P1 |
| API-0039 | GET | `/analytics/heartbeat` | Service health check | P1 |
| API-0040 | GET | `/analytics/internal/agency` | Trigger agency analytics sync | P1 |
| API-0041 | GET | `/analytics/internal/migrate-old-analytics` | Backfill customer analytics (date range) | P1 |
| API-0042 | GET | `/analytics/internal/migrate-old-analytics-sa` | Backfill agency analytics (date range) | P1 |
| API-0043 | GET | `/analytics/internal/user` | Trigger customer analytics sync | P1 |
| API-0044 | GET | `/analytics/user/bot-wise/{type}` | Bot-wise analytics breakdown | P1 |
| API-0045 | GET | `/analytics/user/graphical` | Graphical time-series analytics | P1 |
| API-0046 | GET | `/analytics/user/summary` | Customer analytics summary | P1 |
| API-0047 | GET | `/analytics/v2/ai/frequent-topics` | Frequent conversation topics (word cloud) | P1 |
| API-0048 | GET | `/analytics/v2/ai/response-effectiveness` | AI response effectiveness over time | P1 |
| API-0049 | GET | `/analytics/v2/ai/thumbs-up-down` | Thumbs up/down feedback over time | P1 |
| API-0050 | GET | `/analytics/v2/engagement/drop-off-rate` | Session drop-off rate over time | P1 |
| API-0051 | GET | `/analytics/v2/engagement/duration` | Average session duration over time | P1 |
| API-0052 | GET | `/analytics/v2/engagement/escalation-rate` | Escalation rate over time | P1 |
| API-0053 | GET | `/analytics/v2/engagement/lead-generation` | Lead generation over time | P1 |
| API-0054 | GET | `/analytics/v2/engagement/new-returning-user` | New vs returning users over time | P1 |
| API-0055 | GET | `/analytics/v2/engagement/resolution-rate` | Session resolution rate over time | P1 |
| API-0056 | GET | `/analytics/v2/engagement/session-messages` | Average messages per session over time | P1 |
| API-0057 | GET | `/analytics/v2/engagement/sessions` | Total chat sessions over time | P1 |
| API-0058 | GET | `/analytics/v2/engagement/visiting-rate` | Visitor interaction rate by hour-of-day | P1 |
| API-0059 | GET | `/analytics/v2/flow-session` | Flow session activations over time | P1 |
| API-0060 | POST | `/analytics/v2/flow-session/export` | Trigger async flow session data export (SQS) | P1 |
| API-0061 | GET | `/analytics/v2/flow-session/summary` | Flow session aggregate summary | P1 |
| API-0062 | GET | `/analytics/v2/live-chat/abandonment-rate` | Chat abandonment rate over time | P1 |
| API-0063 | GET | `/analytics/v2/live-chat/acceptance-rate` | Chat acceptance rate over time | P1 |
| API-0064 | GET | `/analytics/v2/live-chat/avg-chat-duration` | Average chat duration over time | P1 |
| API-0065 | GET | `/analytics/v2/live-chat/avg-response-time` | Average agent response time over time | P1 |
| API-0066 | GET | `/analytics/v2/live-chat/first-response-time` | First response time over time | P1 |
| API-0067 | GET | `/analytics/v2/live-chat/resolution-rate` | Chat resolution rate over time | P1 |
| API-0068 | GET | `/analytics/v2/live-chat/resolution-time` | Resolution time over time | P1 |
| API-0069 | GET | `/analytics/v2/live-chat/total-sessions` | Total live chat sessions over time | P1 |
| API-0070 | GET | `/analytics/v2/voice-session/duration` | Average voice session duration over time | P1 |
| API-0071 | GET | `/analytics/v2/voice-session/escalation-rate` | Voice escalation rate over time | P1 |
| API-0072 | GET | `/analytics/v2/voice-session/new-returning-user` | New vs returning voice users over time | P1 |
| API-0073 | GET | `/analytics/v2/voice-session/sessions` | Total voice sessions over time | P1 |
| API-0074 | GET | `/analytics/v2/flow-session` | Get flow session time-series analytics | P1 |
| API-0075 | POST | `/analytics/v2/flow-session/export` | Trigger async flow session data export | P1 |
| API-0076 | GET | `/analytics/v2/flow-session/summary` | Get flow session summary (aggregated totals) | P1 |
| API-0077 | GET | `/analytics/v2/live-chat/abandonment-rate` | Get live chat abandonment rate over time | P1 |
| API-0078 | GET | `/analytics/v2/live-chat/acceptance-rate` | Get live chat acceptance rate over time | P1 |
| API-0079 | GET | `/analytics/v2/live-chat/avg-chat-duration` | Get average chat duration over time | P1 |
| API-0080 | GET | `/analytics/v2/live-chat/avg-response-time` | Get average agent response time over time | P1 |
| API-0081 | GET | `/analytics/v2/live-chat/first-response-time` | Get average first response time over time | P1 |
| API-0082 | GET | `/analytics/v2/live-chat/resolution-rate` | Get live chat resolution rate over time | P1 |
| API-0083 | GET | `/analytics/v2/live-chat/resolution-time` | Get average resolution time over time | P1 |
| API-0084 | GET | `/analytics/v2/live-chat/total-sessions` | Get total live chat session count over time | P1 |
| API-0085 | GET | `/analytics/user/bot-wise/{type}` | Get bot-wise analytics breakdown | P1 |
| API-0086 | GET | `/analytics/user/graphical` | Get customer graphical analytics | P1 |
| API-0087 | GET | `/analytics/user/summary` | Get customer analytics summary | P1 |
| API-0088 | GET | `/analytics/v2/engagement/drop-off-rate` | Get drop-off rate over time | P1 |
| API-0089 | GET | `/analytics/v2/engagement/duration` | Get average chat session duration over time | P1 |
| API-0090 | GET | `/analytics/v2/engagement/escalation-rate` | Get escalation rate over time | P1 |
| API-0091 | GET | `/analytics/v2/engagement/lead-generation` | Get lead generation counts over time | P1 |
| API-0092 | GET | `/analytics/v2/engagement/new-returning-user` | Get new vs returning user counts over time | P1 |
| API-0093 | GET | `/analytics/v2/engagement/resolution-rate` | Get chatbot resolution rate over time | P1 |
| API-0094 | GET | `/analytics/v2/engagement/session-messages` | Get average messages per session over time | P1 |
| API-0095 | GET | `/analytics/v2/engagement/sessions` | Get total chat session counts over time | P1 |
| API-0096 | GET | `/analytics/v2/engagement/visiting-rate` | Get visitor interaction patterns by hour | P1 |
| API-0097 | GET | `/analytics/v2/voice-session/duration` | Get average voice session duration over time | P1 |
| API-0098 | GET | `/analytics/v2/voice-session/escalation-rate` | Get voice session escalation rate over time | P1 |
| API-0099 | GET | `/analytics/v2/voice-session/new-returning-user` | Get new vs returning user counts for voice sessions | P1 |
| API-0100 | GET | `/analytics/v2/voice-session/sessions` | Get total voice session counts over time | P1 |

## Messaging Auto

**Endpoint count:** 51

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0214 | GET | `/auto-reply/bot/{bot}` | Get auto replies by bot | P1 |
| API-0215 | POST | `/auto-reply/create` | Create auto reply | P1 |
| API-0216 | GET | `/auto-reply/instagram-posts/{botId}` | Get instagram posts for auto-reply | P1 |
| API-0217 | DELETE | `/auto-reply/{id}` | Delete auto reply | P1 |
| API-0218 | PUT | `/auto-reply/{id}` | Update auto reply | P1 |
| API-0219 | GET | `/bots` | List bots | P1 |
| API-0220 | DELETE | `/bots/bot/{id}` | Delete bot by id | P1 |
| API-0221 | GET | `/bots/bot/{id}` | Get bot by id | P1 |
| API-0222 | PUT | `/bots/bot/{id}` | Update bot by id | P1 |
| API-0223 | PUT | `/bots/connect-sms-bot` | Connect SMS provider to bot | P1 |
| API-0224 | POST | `/bots/create-instagram-bot-v2` | Create Instagram bot v2 | P1 |
| API-0225 | POST | `/bots/create-msteams-bot` | Create MS Teams bot | P1 |
| API-0226 | POST | `/bots/create-sms-bot` | Create SMS bot | P1 |
| API-0227 | PUT | `/bots/menus` | Update opened bot menus | P1 |
| API-0228 | POST | `/bots/reconnect-instagram-bot` | Reconnect Instagram bot | P1 |
| API-0229 | PUT | `/bots/set-default-persona/{id}` | Set default persona | P1 |
| API-0230 | DELETE | `/broadcasts` | Delete broadcasts | P1 |
| API-0231 | POST | `/broadcasts` | Create broadcast | P1 |
| API-0232 | GET | `/broadcasts/failed-messages-broadcast/{_broadcast}` | Get failed broadcast messages | P1 |
| API-0233 | GET | `/broadcasts/{botId}` | Get broadcasts by bot | P1 |
| API-0234 | DELETE | `/drips` | Delete drip campaigns | P1 |
| API-0235 | POST | `/drips` | Create drip campaign | P1 |
| API-0236 | GET | `/drips/{botId}` | Get drip campaigns by bot | P1 |
| API-0237 | GET | `/flows` | Get all flows for user | P1 |
| API-0238 | GET | `/flows/bot/{bot}` | Get flows by bot (alt route) | P1 |
| API-0239 | GET | `/flows/bot/{id}` | Get flows by bot id | P1 |
| API-0240 | PUT | `/flows/bot/{id}` | Update flows by bot id | P1 |
| API-0241 | POST | `/flows/flow` | Create flow | P1 |
| API-0242 | POST | `/flows/flow-question-name` | Get flow question names | P1 |
| API-0243 | PUT | `/flows/flow-question/{id}` | Mutate flow questions | P1 |
| API-0244 | DELETE | `/flows/flow/{id}` | Delete flow | P1 |
| API-0245 | GET | `/flows/flow/{id}` | Get flow by id | P1 |
| API-0246 | PUT | `/flows/flow/{id}` | Update flow | P1 |
| API-0247 | PUT | `/flows/set-default` | Set default flow | P1 |
| API-0248 | POST | `/messages/send-message-to-instagram` | Send message to instagram | P0 |
| API-0249 | POST | `/messages/v2/send-message` | Send message from inbox | P0 |
| API-0250 | GET | `/messages` | Get all messages | P1 |
| API-0251 | GET | `/messages/bot/{bot}` | Get messages by bot | P1 |
| API-0252 | POST | `/messages/bulk-message` | Send bulk message | P1 |
| API-0253 | POST | `/messages/bulk-message-to-instagram` | Send bulk messages to instagram | P1 |
| API-0254 | GET | `/messages/count` | Count messages | P1 |
| API-0255 | POST | `/messages/export-messages-transcript` | Export message transcript | P1 |
| API-0256 | POST | `/messages/message` | Create message | P1 |
| API-0257 | DELETE | `/messages/message/{id}` | Delete message by id (soft) | P1 |
| API-0258 | GET | `/messages/message/{id}` | Get message by id | P1 |
| API-0259 | PUT | `/messages/message/{id}` | Update message by id | P1 |
| API-0260 | GET | `/messages/page/{page}/count` | Count messages by page | P1 |
| API-0261 | GET | `/messages/subscriber-messages` | Get subscriber messages | P1 |
| API-0262 | PUT | `/messages/transfer-to-bot` | Transfer chat to bot | P1 |
| API-0263 | PUT | `/messages/update-starred-message/{id}` | Update starred message | P1 |
| API-0264 | POST | `/messages/v2/subscriber-messages` | Get paginated subscriber messages | P1 |

## Inbox

**Endpoint count:** 49

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0149 | DELETE | `/attributes` | DELETE /attributes | P1 |
| API-0150 | POST | `/attributes` | POST /attributes | P1 |
| API-0151 | PUT | `/attributes/set-visibility/{id}` | PUT /attributes/set-visibility/{id} | P1 |
| API-0152 | DELETE | `/attributes/{id}` | DELETE /attributes/{id} | P1 |
| API-0153 | PUT | `/attributes/{id}` | PUT /attributes/{id} | P1 |
| API-0154 | GET | `/attributes` | GET /attributes | P2 |
| API-0155 | GET | `/attributes/default-attributes` | GET /attributes/default-attributes | P2 |
| API-0156 | GET | `/direct/chats` | GET /direct/chats | P1 |
| API-0157 | PUT | `/direct/lead` | PUT /direct/lead | P1 |
| API-0158 | POST | `/quick-reply` | POST /quick-reply | P1 |
| API-0159 | PUT | `/quick-reply` | PUT /quick-reply | P1 |
| API-0160 | DELETE | `/quick-reply/bulk-delete` | DELETE /quick-reply/bulk-delete | P1 |
| API-0161 | DELETE | `/quick-reply/{id}` | DELETE /quick-reply/{id} | P1 |
| API-0162 | GET | `/quick-reply` | GET /quick-reply | P2 |
| API-0163 | DELETE | `/segments` | DELETE /segments | P1 |
| API-0164 | GET | `/segments` | GET /segments | P1 |
| API-0165 | POST | `/segments` | POST /segments | P1 |
| API-0166 | PUT | `/segments/{id}` | PUT /segments/{id} | P1 |
| API-0167 | DELETE | `/tags` | DELETE /tags | P1 |
| API-0168 | GET | `/tags` | GET /tags | P1 |
| API-0169 | POST | `/tags` | POST /tags | P1 |
| API-0170 | PUT | `/tags` | PUT /tags | P1 |
| API-0171 | DELETE | `/tags/v2` | DELETE /tags/v2 | P1 |
| API-0172 | POST | `/translate/messages` | POST /translate/messages | P1 |
| API-0173 | GET | `/users/export` | GET /users/export | P1 |
| API-0174 | POST | `/users/export` | POST /users/export | P1 |
| API-0175 | PUT | `/users/export/status-update` | PUT /users/export/status-update | P1 |
| API-0176 | POST | `/users/export/transcript` | POST /users/export/transcript | P1 |
| API-0177 | POST | `/users/import` | POST /users/import | P1 |
| API-0178 | POST | `/users/import/sync-third-party-app` | POST /users/import/sync-third-party-app | P1 |
| API-0179 | POST | `/users/import/zoho-contact` | POST /users/import/zoho-contact | P1 |
| API-0180 | POST | `/users` | POST /users | P1 |
| API-0181 | PUT | `/users/assign/agent` | PUT /users/assign/agent | P1 |
| API-0182 | PUT | `/users/assign/segments` | PUT /users/assign/segments | P1 |
| API-0183 | PUT | `/users/assign/tags` | PUT /users/assign/tags | P1 |
| API-0184 | POST | `/users/atlas-search` | POST /users/atlas-search | P1 |
| API-0185 | PUT | `/users/bitrix-details` | PUT /users/bitrix-details | P1 |
| API-0186 | GET | `/users/bitrix-user` | GET /users/bitrix-user | P1 |
| API-0187 | PUT | `/users/initiate-live-chat` | PUT /users/initiate-live-chat | P1 |
| API-0188 | PUT | `/users/read-messages` | PUT /users/read-messages | P1 |
| API-0189 | GET | `/users/retention-status` | GET /users/retention-status | P1 |
| API-0190 | PUT | `/users/status-update` | PUT /users/status-update | P1 |
| API-0191 | PUT | `/users/un-assign/agent` | PUT /users/un-assign/agent | P1 |
| API-0192 | PUT | `/users/update-notes/{id}` | PUT /users/update-notes/{id} | P1 |
| API-0193 | POST | `/users/v2` | POST /users/v2 | P1 |
| API-0194 | PUT | `/users/v2/{id}` | PUT /users/v2/{id} | P1 |
| API-0195 | GET | `/users/whatsapp-user` | GET /users/whatsapp-user | P1 |
| API-0196 | PUT | `/users/{id}` | PUT /users/{id} | P1 |
| API-0197 | GET | `/users/{uuid}` | GET /users/{uuid} | P1 |

## Whatsapp Auto

**Endpoint count:** 31

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0599 | GET | `/insights` | GET /insights | P1 |
| API-0600 | DELETE | `/drips` | DELETE /drips | P1 |
| API-0601 | POST | `/drips` | POST /drips | P1 |
| API-0602 | GET | `/drips/{botId}` | GET /drips/:botId | P1 |
| API-0603 | POST | `/public/360/webhook` | POST /public/360/webhook | P1 |
| API-0604 | GET | `/public/tool/{uuid}` | GET /public/tool/:uuid | P2 |
| API-0605 | GET | `/subscribers` | GET /subscribers | P1 |
| API-0606 | GET | `/subscribers/bot/{bot}` | GET /subscribers/bot/:bot | P1 |
| API-0607 | GET | `/subscribers/live-chat-subscriber` | GET /subscribers/live-chat-subscriber | P1 |
| API-0608 | GET | `/subscribers/subscriber/{id}` | GET /subscribers/subscriber/:id | P1 |
| API-0609 | POST | `/templates/facebook-upload` | POST /templates/facebook-upload | P0 |
| API-0610 | GET | `/templates` | GET /templates | P1 |
| API-0611 | GET | `/templates/get-facebook-templates/{bot}` | GET /templates/get-facebook-templates/:bot | P1 |
| API-0612 | GET | `/templates/get-netcore-templates/{bot}` | GET /templates/get-netcore-templates/:bot | P1 |
| API-0613 | POST | `/templates/template` | POST /templates/template | P1 |
| API-0614 | PUT | `/templates/template` | PUT /templates/template | P1 |
| API-0615 | DELETE | `/templates/template-multiple` | DELETE /templates/template-multiple | P1 |
| API-0616 | GET | `/templates/template/{id}` | GET /templates/template/:id | P1 |
| API-0617 | PUT | `/templates/template/{name}` | PUT /templates/template/:name | P1 |
| API-0618 | GET | `/templates/update-status` | GET /templates/update-status | P1 |
| API-0619 | PUT | `/templates/update/{id}` | PUT /templates/update/:id | P1 |
| API-0620 | GET | `/templates/v2/bot/{_bot}` | GET /templates/v2/bot/:_bot | P1 |
| API-0621 | POST | `/templates/v2/template` | POST /templates/v2/template | P1 |
| API-0622 | GET | `/whatsapp-flows` | GET /whatsapp-flows | P1 |
| API-0623 | GET | `/whatsapp-flows/details/{id}` | GET /whatsapp-flows/details/:id | P1 |
| API-0624 | GET | `/whatsapp-flows/flow-assets/{id}` | GET /whatsapp-flows/flow-assets/:id | P1 |
| API-0625 | GET | `/whatsapp-flows/json/{id}` | GET /whatsapp-flows/json/:id | P1 |
| API-0626 | DELETE | `/whatsapp-flows/mappings/{botId}` | DELETE /whatsapp-flows/mappings/:botId | P1 |
| API-0627 | GET | `/whatsapp-flows/mappings/{botId}` | GET /whatsapp-flows/mappings/:botId | P1 |
| API-0628 | POST | `/whatsapp-flows/mappings/{botId}` | POST /whatsapp-flows/mappings/:botId | P1 |
| API-0629 | PUT | `/whatsapp-flows/mappings/{botId}` | PUT /whatsapp-flows/mappings/:botId | P1 |

## Ai Agent Auto

**Endpoint count:** 33

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0001 | POST | `/bulk-send-message` | Bulk send messages | P0 |
| API-0002 | POST | `/send-message` | Send a message | P0 |
| API-0003 | POST | `/` | Get messages | P1 |
| API-0004 | POST | `/export-transcript` | Export chat transcript | P1 |
| API-0005 | PUT | `/starred-message/{id}` | Star or unstar a message | P1 |
| API-0006 | POST | `/voice-call/export-transcript` | Export voice call transcript | P1 |
| API-0007 | POST | `/voice-call/transcription` | Get voice call transcription messages | P1 |
| API-0008 | DELETE | `/{id}` | Delete a message | P1 |
| API-0009 | POST | `/public/create-uuid` | Create or retrieve inbox user UUID | P0 |
| API-0010 | GET | `/public/widget/{customerId}/{agentId}` | Get widget configuration | P0 |
| API-0011 | GET | `/public/tool/{uuid}` | Get tool by UUID | P2 |
| API-0012 | DELETE | `/templates` | Bulk delete templates | P1 |
| API-0013 | GET | `/templates` | List agency templates | P1 |
| API-0014 | POST | `/templates` | Create template | P1 |
| API-0015 | PUT | `/templates/like/{templateId}` | Like template | P1 |
| API-0016 | GET | `/templates/list` | List public templates | P1 |
| API-0017 | PUT | `/templates/use/{templateId}` | Use template (create agent from template) | P1 |
| API-0018 | PUT | `/templates/visibility/{templateId}` | Update template visibility | P1 |
| API-0019 | PUT | `/templates/{templateId}` | Update template | P1 |
| API-0020 | GET | `/training/response-analytics/export/{agentId}` | Export response analytics | P1 |
| API-0021 | DELETE | `/training/response-analytics/{agentId}` | Delete response analytics entries | P1 |
| API-0022 | GET | `/training/response-analytics/{agentId}` | Get response analytics for agent | P1 |
| API-0023 | GET | `/whatsapp-flows/details/{agentId}/{id}` | Get detailed flow info | P1 |
| API-0024 | GET | `/whatsapp-flows/flow-assets/{agentId}/{id}` | Get flow assets / endpoint info | P1 |
| API-0025 | GET | `/whatsapp-flows/json/{agentId}/{id}` | Get flow JSON definition | P1 |
| API-0026 | GET | `/whatsapp-flows/mappings/{agentId}` | Get saved flow mappings | P1 |
| API-0027 | POST | `/whatsapp-flows/mappings/{agentId}` | Create flow mapping | P1 |
| API-0028 | DELETE | `/whatsapp-flows/mappings/{agentId}/{flowId}` | Delete flow mapping | P1 |
| API-0029 | PUT | `/whatsapp-flows/mappings/{agentId}/{flowId}` | Update flow mapping | P1 |
| API-0030 | GET | `/whatsapp-flows/{agentId}` | List WhatsApp flows from cloud | P1 |
| API-0031 | GET | `/whatsapp-templates/{agentId}` | Get WhatsApp message templates | P1 |
| API-0032 | PUT | `/widgets/{agentId}/{widgetId}` | Update widget configuration | P1 |
| API-0033 | GET | `/widgets/{agentId}` | Get widgets for agent | P2 |

## Telegram Auto

**Endpoint count:** 22

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0482 | POST | `/telegram-automation` | Create or verify telegram bot using token | P0 |
| API-0483 | PUT | `/telegram-automation/get-bot-name` | Fetch and update bot username using bot token | P0 |
| API-0484 | GET | `/telegram-automation` | Get connected telegram bots | P1 |
| API-0485 | GET | `/telegram-automation/bot/{id}` | Get bot by id | P1 |
| API-0486 | PUT | `/telegram-automation/bot/{id}` | Update bot | P1 |
| API-0487 | DELETE | `/telegram-automation/broadcasts` | Delete broadcasts | P1 |
| API-0488 | POST | `/telegram-automation/broadcasts` | Create broadcast | P1 |
| API-0489 | GET | `/telegram-automation/broadcasts/failed-messages-broadcast/{_broadcast}` | Get failed messages for broadcast | P1 |
| API-0490 | GET | `/telegram-automation/broadcasts/{botId}` | Get broadcasts by bot | P1 |
| API-0491 | DELETE | `/telegram-automation/drips` | Delete drip campaigns | P1 |
| API-0492 | POST | `/telegram-automation/drips` | Create drip campaign | P1 |
| API-0493 | GET | `/telegram-automation/drips/{botId}` | Get drip campaigns by bot | P1 |
| API-0494 | GET | `/telegram-automation/flows/bot/{id}` | Get bot flows | P1 |
| API-0495 | PUT | `/telegram-automation/flows/flow/{id}` | Update flow | P1 |
| API-0496 | POST | `/telegram-automation/messages/export-messages-transcript` | Export subscriber message transcript | P1 |
| API-0497 | GET | `/telegram-automation/public/bots/count` | Count all bots | P1 |
| API-0498 | GET | `/telegram-automation/public/bots/{user}/count` | Count bots by user | P1 |
| API-0499 | GET | `/telegram-automation/public/messages/count` | Count all messages | P1 |
| API-0500 | GET | `/telegram-automation/public/messages/{user}/count` | Count messages by user | P1 |
| API-0501 | GET | `/telegram-automation/public/tool/{uuid}` | Get tool by public uuid | P2 |
| API-0502 | GET | `/telegram-automation/subscribers` | Get subscribers with optional filters | P1 |
| API-0503 | PUT | `/telegram-automation/subscribers/subscriber/{id}` | Update subscriber | P1 |

## Facebook Auto

**Endpoint count:** 22

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0116 | GET | `/auto-reply/bot/{bot}` | Get auto replies by bot | P1 |
| API-0117 | POST | `/auto-reply/create` | Create auto reply | P1 |
| API-0118 | GET | `/auto-reply/facebook-posts/{botId}` | Fetch Facebook posts with pagination | P1 |
| API-0119 | DELETE | `/auto-reply/{id}` | Soft delete auto reply | P1 |
| API-0120 | PUT | `/auto-reply/{id}` | Update auto reply | P1 |
| API-0121 | DELETE | `/drips/` | Delete drip campaigns | P1 |
| API-0122 | POST | `/drips/` | Create drip campaign | P1 |
| API-0123 | GET | `/drips/{botId}` | Get drip campaigns by bot | P1 |
| API-0124 | GET | `/public/bots/count` | Deprecated endpoint | P1 |
| API-0125 | GET | `/public/bots/{user}/count` | Deprecated endpoint | P1 |
| API-0126 | GET | `/public/messages/count` | Deprecated endpoint | P1 |
| API-0127 | GET | `/public/messages/{user}/count` | Deprecated endpoint | P1 |
| API-0128 | GET | `/public/tool/{uuid}` | Get public tool by uuid | P2 |
| API-0129 | GET | `/subscribers/` | Get subscribers | P1 |
| API-0130 | GET | `/subscribers/bot/{bot}` | Get subscribers by bot | P1 |
| API-0131 | GET | `/subscribers/bot/{bot}/count` | Deprecated endpoint | P1 |
| API-0132 | GET | `/subscribers/count` | Deprecated endpoint | P1 |
| API-0133 | GET | `/subscribers/export` | Export leads | P1 |
| API-0134 | POST | `/subscribers/subscriber` | Create subscriber | P1 |
| API-0135 | DELETE | `/subscribers/subscriber/{id}` | Delete subscriber | P1 |
| API-0136 | GET | `/subscribers/subscriber/{id}` | Get subscriber by id | P1 |
| API-0137 | PUT | `/subscribers/subscriber/{id}` | Update subscriber | P1 |

## Messaging

**Endpoint count:** 18

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0265 | GET | `/analytics/messages/count` | Count messages | P1 |
| API-0266 | GET | `/analytics/user/count` | Count chat window users | P1 |
| API-0267 | GET | `/chats` | List chats | P1 |
| API-0268 | PUT | `/chats` | Update chat meta by record id | P1 |
| API-0269 | GET | `/chats/active` | List active chats | P1 |
| API-0270 | PUT | `/chats/delete-tags` | Delete a tag from a chat and tag inventory | P1 |
| API-0271 | PUT | `/chats/meta` | Replace chat meta by UUID | P1 |
| API-0272 | GET | `/chats/own-live` | List live chats assigned to the current user | P1 |
| API-0273 | GET | `/chats/tags` | List available tags | P1 |
| API-0274 | PUT | `/chats/tags` | Add or remove a tag on a chat | P1 |
| API-0275 | GET | `/chats/{uuid}` | Fetch a chat by UUID | P1 |
| API-0276 | POST | `/chatGPT/prompt` | Submit a ChatGPT prompt | P1 |
| API-0277 | GET | `/direct/chat` | Fetch direct chat transcript | P1 |
| API-0278 | GET | `/direct/chats` | List direct chats | P1 |
| API-0279 | PUT | `/direct/lead` | Update lead metadata and lead flag | P1 |
| API-0280 | GET | `/leads` | List leads | P1 |
| API-0281 | POST | `/leads` | Create a lead | P1 |
| API-0282 | GET | `/leads/export` | Export leads | P1 |

## Integration

**Endpoint count:** 15

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0198 | POST | `/verify-api-name` | Verify API request name | P0 |
| API-0199 | POST | `/verify-request` | Verify API request execution | P0 |
| API-0200 | POST | `/create` | Create API request | P1 |
| API-0201 | POST | `/get-requests` | List API requests | P1 |
| API-0202 | PUT | `/status-update` | Bulk update API request status | P1 |
| API-0203 | POST | `/trigger-api-request` | Trigger API request for website bot | P1 |
| API-0204 | PUT | `/update` | Update API request | P1 |
| API-0205 | POST | `/v2/get-requests` | List API requests v2 | P1 |
| API-0206 | GET | `/get-request/{id}` | Get API request by id | P2 |
| API-0207 | POST | `/custom-script` | Create custom script | P1 |
| API-0208 | PUT | `/custom-script/{id}` | Update custom script | P1 |
| API-0209 | PUT | `/custom-scripts` | Bulk delete custom scripts | P1 |
| API-0210 | GET | `/custom-scripts` | List custom scripts | P2 |
| API-0211 | GET | `/agency-countries/{_agency}` | Get enabled agency countries | P2 |
| API-0212 | POST | `/` | Translate text | P1 |

## Help Center

**Endpoint count:** 11

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0138 | POST | `/collection` | Create collection | P1 |
| API-0139 | PUT | `/collection/reorder/{id}` | Reorder collection | P1 |
| API-0140 | PUT | `/collection/status/{id}` | Update collection status | P1 |
| API-0141 | PUT | `/collection/{id}` | Update collection | P1 |
| API-0142 | GET | `/collection` | List collections | P2 |
| API-0143 | GET | `/help-links` | List published help links | P2 |
| API-0144 | POST | `/resource` | Create resource | P1 |
| API-0145 | PUT | `/resource/reorder/{id}` | Reorder resource | P1 |
| API-0146 | PUT | `/resource/status/{id}` | Update resource status | P1 |
| API-0147 | PUT | `/resource/{id}` | Update resource | P1 |
| API-0148 | GET | `/resource/{id}` | List resources by collection | P2 |

## Common Features

**Endpoint count:** 10

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0106 | GET | `/appointment` | List appointments | P1 |
| API-0107 | DELETE | `/appointment/{id}` | Soft delete an appointment | P1 |
| API-0108 | GET | `/appointment/{id}` | Get appointment by ID | P1 |
| API-0109 | PUT | `/appointment/{id}` | Update or cancel an appointment | P1 |
| API-0110 | PUT | `/appointment/{id}/status` | Change appointment status | P1 |
| API-0111 | GET | `/bots` | Get active bots for the authenticated user | P0 |
| API-0112 | PUT | `/bots/ai-configuration` | Update AI configuration for a bot | P1 |
| API-0113 | POST | `/bots/bot-status` | Get bot status records | P1 |
| API-0114 | POST | `/bots/flows` | Get flows for multiple bot platforms | P1 |
| API-0115 | PATCH | `/bots/snooze/{botId}` | Snooze bot configuration notification | P1 |

## Bot Builder

**Endpoint count:** 5

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0101 | GET | `/analytics/bot-per-user` | Get bots per customer | P1 |
| API-0102 | POST | `/analytics/bots-count` | Get bots count for customers in date range | P1 |
| API-0103 | POST | `/analytics/dead-users-count` | Get dead users count (30-day inactive) | P1 |
| API-0104 | POST | `/analytics/installed-bots` | Get new installations count for a date | P1 |
| API-0105 | POST | `/analytics/removed-bots-count` | Get removed bots count for customers | P1 |

## Real Time

**Endpoint count:** 10

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0283 | POST | `/real-time/chat-transfer-request` | Create chat transfer request | P0 |
| API-0284 | POST | `/real-time/chat-transfer-response` | Accept/reject chat transfer request | P0 |
| API-0285 | POST | `/real-time/expire-transfer-request` | Expire transfer request | P0 |
| API-0286 | PUT | `/real-time/request/accept` | Accept live chat request | P0 |
| API-0287 | PUT | `/real-time/request/reject/{id}` | Reject live chat request | P0 |
| API-0288 | GET | `/real-time/requests` | List pending live chat requests for agent | P0 |
| API-0289 | PUT | `/real-time/transfer-to-ai-agent` | Transfer live chat to AI agent | P0 |
| API-0290 | PUT | `/real-time/transferred-request/accept` | Accept transferred live chat request | P0 |
| API-0291 | PUT | `/real-time/transferred-request/reject/{id}` | Reject transferred live chat request | P0 |
| API-0292 | PUT | `/real-time/whatsapp-transferred-request/accept` | Accept transferred WhatsApp live chat | P0 |

## Upload

**Endpoint count:** 3

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0504 | POST | `/upload` | Upload media file | P0 |
| API-0505 | POST | `/upload/export` | Upload file and trigger async export | P0 |
| API-0506 | POST | `/upload/whatsapp-media-upload` | Upload WhatsApp audio media | P0 |

## Ip

**Endpoint count:** 1

| API ID | Method | Endpoint | Functionality | Priority |
|---|---|---|---|---|
| API-0213 | GET | `/meta/ip` | Resolve geolocation details for an IP address | P2 |
