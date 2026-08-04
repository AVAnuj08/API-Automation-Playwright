# API Automation Test Doc

> Auto-generated from automated Playwright API tests.
> Run `npm run generate:api-automation-test-doc` to refresh this file after adding or updating test coverage.

## Automated API Coverage Summary

| Service | Automated APIs Count | Automated Test Cases Count |
| --- | --- | --- |
| AI Agents Automation | 26 | 27 |
| Bot Builder | 7 | 7 |
| Common Features | 1 | 1 |
| Facebook Automation | 14 | 19 |
| Help Center | 7 | 7 |
| Inbox | 29 | 29 |
| Integration | 7 | 7 |
| Messaging | 2 | 2 |
| Messaging Automation | 19 | 19 |
| Subscription V2 | 37 | 38 |
| Telegram Automation | 14 | 15 |
| Upload | 3 | 3 |
| User | 58 | 63 |
| Total | 224 | 237 |

## AI Agents Automation

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-00378 | DELETE /ai-agents-automation/templates removes a created template | @smoke @functional @destructive | /ai-agents-automation/templates |
| BP-TC-00411 | GET /ai-agents-automation/templates returns agency templates for an agency token | @smoke @functional | /ai-agents-automation/templates |
| BP-TC-00446 | POST /ai-agents-automation/templates creates a template and cleanup deletes it | @smoke @functional @destructive | /ai-agents-automation/templates |
| BP-TC-00514 | GET /ai-agents-automation/templates/list returns public templates for a customer token | @smoke @functional | /ai-agents-automation/templates/list |
| TC-AA-SMOKE-AGENTS-CREATE | POST /ai-agents-automation/agents creates an agent with the live payload contract | @smoke @functional @destructive | /ai-agents-automation/agents |
| TC-AA-SMOKE-AGENTS-DELETE | DELETE /ai-agents-automation/agents/{id} deletes a created agent | @smoke @functional @destructive | /ai-agents-automation/agents/{id} |
| TC-AA-SMOKE-AGENTS-LIST | GET /ai-agents-automation/agents/list?page=1 returns the agent list envelope | @smoke @functional @destructive | /ai-agents-automation/agents/list?page=1 |
| TC-AA-SMOKE-INSTALLATION-GET | GET /ai-agents-automation/installation/{id} returns the installation envelope | @smoke @functional | /ai-agents-automation/installation/{id} |
| TC-AA-SMOKE-INSTALLATION-WHATSAPP-PROFILE | GET /ai-agents-automation/installation/whatsapp-profile/{id} returns the WhatsApp profile envelope | @smoke @functional | /ai-agents-automation/installation/whatsapp-profile/{id} |
| TC-AA-SMOKE-SETTINGS-GET | GET /ai-agents-automation/settings/{id} returns the settings envelope | @smoke @functional | /ai-agents-automation/settings/{id} |
| TC-AA-SMOKE-TOOLS-LIST | GET /ai-agents-automation/tools?page=1&limit=50 returns the tools envelope | @smoke @functional | /ai-agents-automation/tools?page=1&limit=50 |
| TC-AA-SMOKE-TRAINING-CATEGORIES-CREATE | POST /ai-agents-automation/training/categories/{agentId} creates and cleanup deletes a website category | @smoke @functional @destructive | /ai-agents-automation/training/categories/{agentId} |
| TC-AA-SMOKE-TRAINING-CATEGORIES-DELETE | DELETE /ai-agents-automation/training/categories/{agentId} deletes a created website category | @smoke @functional @destructive | /ai-agents-automation/training/categories/{agentId} |
| TC-AA-SMOKE-TRAINING-CATEGORIES-LIST | GET /ai-agents-automation/training/categories/{agentId}?type=WEBSITE returns website categories | @smoke @functional @destructive | /ai-agents-automation/training/categories/{agentId}?type=WEBSITE |
| TC-AA-SMOKE-TRAINING-CATEGORIES-UPDATE | PUT /ai-agents-automation/training/categories/{agentId}/{categoryId} updates category name | @smoke @functional @destructive | /ai-agents-automation/training/categories/{agentId}/{categoryId} |
| TC-AA-SMOKE-TRAINING-CATEGORIZATION-GET | GET /ai-agents-automation/training/categorization/{agentId} returns the categorization envelope | @smoke @functional | /ai-agents-automation/training/categorization/{agentId} |
| TC-AA-SMOKE-TRAINING-FAQ-CREATE | POST /ai-agents-automation/training/faqs/{agentId} creates and cleanup deletes an FAQ | @smoke @functional @destructive | /ai-agents-automation/training/faqs/{agentId} |
| TC-AA-SMOKE-TRAINING-FAQ-DELETE | DELETE /ai-agents-automation/training/faqs/{agentId} deletes a created FAQ | @smoke @functional @destructive | /ai-agents-automation/training/faqs/{agentId} |
| TC-AA-SMOKE-TRAINING-FAQ-LIST | GET /ai-agents-automation/training/faqs/{agentId}/{categoryId} returns category FAQs | @smoke @functional @destructive | /ai-agents-automation/training/faqs/{agentId}/{categoryId} |
| TC-AA-SMOKE-TRAINING-FILE-CREATE | POST /ai-agents-automation/training/file/{agentId} creates and cleanup deletes a file | @smoke @functional @destructive | /ai-agents-automation/training/file/{agentId} |
| TC-AA-SMOKE-TRAINING-FILE-DELETE | DELETE /ai-agents-automation/training/file/{agentId} deletes a created training file | @smoke @functional @destructive | /ai-agents-automation/training/file/{agentId} |
| TC-AA-SMOKE-TRAINING-FILE-LIST | GET /ai-agents-automation/training/file/{agentId} returns training files | @smoke @functional @destructive | /ai-agents-automation/training/file/{agentId} |
| TC-AA-SMOKE-TRAINING-WEBSITE-CREATE | POST /ai-agents-automation/training/website/{agentId} adds a website training record | @smoke @functional @destructive | /ai-agents-automation/training/website/{agentId} |
| TC-AA-SMOKE-TRAINING-WEBSITE-DELETE | DELETE /ai-agents-automation/training/website/{agentId} removes a created website training record | @smoke @functional @destructive | /ai-agents-automation/training/website/{agentId} |
| TC-AA-SMOKE-TRAINING-WEBSITE-LIST | GET /ai-agents-automation/training/website/{agentId}/{categoryId} lists created website training records | @smoke @functional @destructive | /ai-agents-automation/training/website/{agentId}/{categoryId} |
| TC-AA-SMOKE-TRAINING-WEBSITE-SYNC | POST /ai-agents-automation/training/website/sync/{agentId} accepts known E2 website document ids | @smoke @functional @destructive | /ai-agents-automation/training/website/sync/{agentId} |
| TC-AA-SMOKE-TRAINING-WEBSITE-SYNC-CREATED | POST /ai-agents-automation/training/website/sync/{agentId} syncs a created website training record | @smoke @functional @destructive | /ai-agents-automation/training/website/sync/{agentId} |

## Bot Builder

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-03822 | GET /bots returns active bots for the authenticated user | @smoke @functional @destructive | /bots |
| BP-TC-07565 | DELETE /bots/{id} removes the requested bot and supports follow-up verification | @smoke @functional @destructive | /bots/{id} |
| BP-TC-20264 | GET /admin/count returns admin count data for a super-admin token | @smoke @functional | /admin/count |
| TC-BB-SMOKE-GET-BOT-BY-ID-LIVE | GET /bots/{id} returns the current observed live error envelope for a customer-owned bot | @smoke @functional @destructive | /bots/{id} |
| TC-BB-SMOKE-GET-BOTS-LIST | GET /bots/list returns the authenticated user bot list | @smoke @functional @destructive | /bots/list |
| TC-BB-SMOKE-POST-BOTS | POST /bots creates a bot with the verified live contract | @smoke @functional @destructive | /bots |
| TC-BB-SMOKE-VERIFY-INSTALLATION | GET /bots/verify/installation/{id} returns the live installation verification envelope | @smoke @functional @destructive | /bots/verify/installation/{id} |

## Common Features

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-03822 | GET /common-features/bots returns active bots for the authenticated customer | @smoke @functional | /common-features/bots |

## Facebook Automation

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-03993 | GET /auto-reply/bot/{bot} lists created auto reply | @smoke @functional @destructive | /auto-reply/bot/{bot} |
| BP-TC-04028 | POST /auto-reply/create creates auto reply | @smoke @functional @destructive | /auto-reply/create |
| BP-TC-04098 | DELETE /auto-reply/{id} removes created auto reply | @smoke @functional @destructive | /auto-reply/{id} |
| BP-TC-04132 | PUT /auto-reply/{id} updates created auto reply | @smoke @functional @destructive | /auto-reply/{id} |
| BP-TC-04166 | DELETE /facebook-automation/drips removes a created drip | @smoke @functional @destructive | /facebook-automation/drips |
| BP-TC-04199 | POST /facebook-automation/drips creates APPOINTMENT reminder completion drip | @smoke @functional @destructive | /facebook-automation/drips |
| BP-TC-04199 | POST /facebook-automation/drips creates BOOKING reminder custom-rule drip | @smoke @functional @destructive | /facebook-automation/drips |
| BP-TC-04199 | POST /facebook-automation/drips creates NEW_SUBSCRIBER completion drip | @smoke @functional @destructive | /facebook-automation/drips |
| BP-TC-04199 | POST /facebook-automation/drips creates NEW_SUBSCRIBER custom-rule drip | @smoke @functional @destructive | /facebook-automation/drips |
| BP-TC-04199 | POST /facebook-automation/drips creates SEGMENT completion drip | @smoke @functional @destructive | /facebook-automation/drips |
| BP-TC-04199 | POST /facebook-automation/drips creates SEGMENT custom-rule email drip | @smoke @functional @destructive | /facebook-automation/drips |
| TC-FB-BOTS-CREATE | POST /facebook-automation/bot/v2 creates a Facebook bot | @smoke @functional @destructive | /facebook-automation/bot/v2 |
| TC-FB-BOTS-DELETE | DELETE /facebook-automation/bots/bot/{id} removes the created Facebook bot | @smoke @functional @destructive | /facebook-automation/bots/bot/{id} |
| TC-FB-BOTS-GET-BY-ID | GET /facebook-automation/bots/bot/{id} returns the seeded bot | @smoke @functional | /facebook-automation/bots/bot/{id} |
| TC-FB-BOTS-LIST | GET /facebook-automation/bots returns bots for the social-bot user | @smoke @functional | /facebook-automation/bots |
| TC-FB-FLOWS-CREATE | POST /facebook-automation/flows/flow creates a flow | @smoke @functional @destructive | /facebook-automation/flows/flow |
| TC-FB-FLOWS-GET-BY-ID | GET /facebook-automation/flows/flow/{flowId} returns the seeded flow | @smoke @functional | /facebook-automation/flows/flow/{flowId} |
| TC-FB-FLOWS-LIFECYCLE | create, update name, and delete the same Facebook flow | @smoke @functional @destructive | - |
| TC-FB-FLOWS-LIST | GET /facebook-automation/flows/bot/{botId} returns flows for the social-bot user | @smoke @functional | /facebook-automation/flows/bot/{botId} |

## Help Center

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-04755 | POST /help-center/collection creates ${type} collection | @smoke @functional @destructive | /help-center/collection |
| BP-TC-04824 | PUT /help-center/collection/status/{id} deletes ${type} collection | @smoke @functional @destructive | /help-center/collection/status/{id} |
| BP-TC-04891 | GET /help-center/collection returns ${type} collections for an agency token | @smoke @functional | /help-center/collection |
| BP-TC-04926 | GET /help-center/help-links returns ${type} links for an agency token | @smoke @functional | /help-center/help-links |
| BP-TC-04961 | POST /help-center/resource creates a resource | @smoke @functional @destructive | /help-center/resource |
| BP-TC-05030 | PUT /help-center/resource/status/{id} deletes a resource | @smoke @functional @destructive | /help-center/resource/status/{id} |
| BP-TC-05097 | GET /help-center/resource/${READ_COLLECTION_ID} returns resources for an agency token | @smoke @functional | /help-center/resource/${READ_COLLECTION_ID} |

## Inbox

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-05133 | DELETE /attributes bulk-removes inbox attributes for the QA user | @smoke @functional @destructive | /attributes |
| BP-TC-05166 | POST /attributes creates a new inbox attribute for the QA user | @smoke @functional @destructive | /attributes |
| BP-TC-05235 | DELETE /attributes/{id} removes an inbox attribute for the QA user | @smoke @functional @destructive | /attributes/{id} |
| BP-TC-05302 | GET /attributes returns inbox attributes for the QA user | @smoke @functional @destructive | /attributes |
| BP-TC-05337 | GET /attributes/default-attributes returns default inbox attributes for the QA user | @smoke @functional | /attributes/default-attributes |
| BP-TC-05441 | POST /quick-reply creates a new quick reply for the QA user | @smoke @functional @destructive | /quick-reply |
| BP-TC-05510 | DELETE /quick-reply/bulk-delete removes a quick reply for the QA user | @smoke @functional @destructive | /quick-reply/bulk-delete |
| BP-TC-05544 | DELETE /quick-reply/{id} removes a quick reply for the QA user | @smoke @functional @destructive | /quick-reply/{id} |
| BP-TC-05577 | GET /quick-reply returns quick replies for the QA user | @smoke @functional | /quick-reply |
| BP-TC-05613 | DELETE /segments bulk-removes a segment for the QA user | @smoke @functional @destructive | /segments |
| BP-TC-05646 | GET /segments returns segments for the QA user | @smoke @functional @destructive | /segments |
| BP-TC-05681 | POST /segments creates a new segment for the QA user | @smoke @functional @destructive | /segments |
| BP-TC-05750 | DELETE /tags removes a tag for the QA user | @smoke @functional @destructive | /tags |
| BP-TC-05783 | GET /tags returns tags for the QA user | @smoke @functional @destructive | /tags |
| BP-TC-05818 | POST /tags creates a new tag for the QA user | @smoke @functional @destructive | /tags |
| BP-TC-05887 | DELETE /tags/v2 removes a tag for the QA user | @smoke @functional @destructive | /tags/v2 |
| BP-TC-05954 | GET /users/export returns export records for the QA user | @smoke @functional | /users/export |
| BP-TC-05989 | POST /users/export creates an export job for the QA user | @smoke @functional @destructive | /users/export |
| BP-TC-06057 | POST /users/export/transcript requests an export transcript for the QA user | @smoke @functional @destructive | /users/export/transcript |
| BP-TC-06091 | POST /users/import imports contacts for the QA user | @smoke @functional @destructive | /users/import |
| BP-TC-06125 | POST /users/import/sync-third-party-app starts a third-party sync for the QA user | @smoke @functional @destructive | /users/import/sync-third-party-app |
| BP-TC-06159 | POST /users/import/zoho-contact imports Zoho contacts for the QA user | @smoke @functional @destructive | /users/import/zoho-contact |
| BP-TC-06193 | POST /users returns inbox users for the QA user | @smoke @functional | /users |
| BP-TC-06329 | POST /users/atlas-search returns atlas-search results for the QA user | @smoke @functional | /users/atlas-search |
| BP-TC-06397 | GET /users/bitrix-user returns a valid response for the QA user | @smoke @functional | /users/bitrix-user |
| BP-TC-06500 | GET /users/retention-status returns a valid response for the QA user | @smoke @functional | /users/retention-status |
| BP-TC-06637 | POST /users/v2 creates or upserts an inbox user for the QA user | @smoke @functional @destructive | /users/v2 |
| BP-TC-06705 | GET /users/whatsapp-user returns a valid response for the QA user | @smoke @functional | /users/whatsapp-user |
| BP-TC-06774 | GET /users/{uuid} returns an inbox user by uuid for the QA user | @smoke @functional @destructive | /users/{uuid} |

## Integration

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-06809 | POST /integrations/api-requests/verify-api-name validates API request name | @smoke @functional | /integrations/api-requests/verify-api-name |
| BP-TC-06843 | POST /integrations/api-requests/verify-request verifies the external request payload | @smoke @functional | /integrations/api-requests/verify-request |
| BP-TC-06877 | POST /integrations/api-requests/create creates an API request definition | @smoke @functional @destructive | /integrations/api-requests/create |
| BP-TC-06911 | POST /integrations/api-requests/get-requests lists API requests | @smoke @functional | /integrations/api-requests/get-requests |
| BP-TC-07047 | POST /integrations/api-requests/v2/get-requests lists API requests with projection | @smoke @functional | /integrations/api-requests/v2/get-requests |
| BP-TC-07081 | GET /integrations/api-requests/get-request/{id} returns a valid response for a known API request id | @smoke @functional | /integrations/api-requests/get-request/{id} |
| BP-TC-07218 | GET /integrations/custom-script-integration/custom-scripts lists custom scripts | @smoke @functional | /integrations/custom-script-integration/custom-scripts |

## Messaging

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-09108 | GET /analytics/messages/count returns message counts for a customer bot pair | @smoke @functional | /analytics/messages/count |
| BP-TC-09143 | GET /analytics/user/count returns chat window user counts for a customer bot pair | @smoke @functional | /analytics/user/count |

## Messaging Automation

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-07529 | GET /bots returns a valid ${platform} bot list for the authenticated user | @smoke @functional | /bots |
| BP-TC-07565 | DELETE /bots/bot/{id} removes the requested bot and supports follow-up verification | @smoke @functional @destructive | /bots/bot/{id} |
| BP-TC-07598 | GET /bots/bot/{id} returns the requested bot for the authenticated user | @smoke @functional @destructive | /bots/bot/{id} |
| BP-TC-07634 | PUT /bots/bot/{id} updates managementName for the requested bot | @smoke @functional @destructive | /bots/bot/{id} |
| BP-TC-07701 | POST /bots/create-instagram-bot-v2 creates an Instagram bot via the v2 route | @smoke @functional @destructive | /bots/create-instagram-bot-v2 |
| BP-TC-07735 | POST /bots/create-msteams-bot creates an MS Teams bot via the v2 route | @smoke @functional @destructive | /bots/create-msteams-bot |
| BP-TC-07769 | POST /bots/create-sms-bot creates an SMS bot via the v2 route | @smoke @functional @destructive | /bots/create-sms-bot |
| BP-TC-07906 | DELETE /broadcasts removes a created broadcast for the social-bot user | @smoke @functional @destructive | /broadcasts |
| BP-TC-07939 | POST /broadcasts creates a broadcast for the social-bot user | @smoke @functional @destructive | /broadcasts |
| BP-TC-08008 | GET /broadcasts/{botId} returns a valid broadcast list for the social-bot user | @smoke @functional | /broadcasts/{botId} |
| BP-TC-08044 | DELETE /drips removes a created drip for the social-bot user | @smoke @functional @destructive | /drips |
| BP-TC-08077 | POST /drips creates a drip campaign for the social-bot user | @smoke @functional @destructive | /drips |
| BP-TC-08111 | GET /drips/{botId} returns a valid drip list for the social-bot user | @smoke @functional | /drips/{botId} |
| BP-TC-08216 | GET /flows/bot/{id} returns the flows for a temporary messaging bot | @smoke @functional @destructive | /flows/bot/{id} |
| BP-TC-08285 | POST /flows/flow creates a flow for a temporary messaging bot | @smoke @functional @destructive | /flows/flow |
| BP-TC-08354 | PUT /flows/flow-question/{id} should mutate the flow question for a temporary messaging bot | @smoke @functional @destructive | /flows/flow-question/{id} |
| BP-TC-08388 | DELETE /flows/flow/{id} deletes the flow created for a temporary messaging bot | @smoke @functional @destructive | /flows/flow/{id} |
| BP-TC-08421 | GET /flows/flow/{id} returns the requested flow for a temporary messaging bot | @smoke @functional @destructive | /flows/flow/{id} |
| BP-TC-08457 | PUT /flows/flow/{id} updates the flow name for a temporary messaging bot | @smoke @functional @destructive | /flows/flow/{id} |

## Subscription V2

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-12215 | GET /v2/subscription/subscription-activity returns 200 with subscription activity data | @smoke @functional | /v2/subscription/subscription-activity |
| BP-TC-12250 | GET /v2/subscription/addon returns 200 with addon data | @smoke @functional | /v2/subscription/addon |
| BP-TC-12285 | POST /v2/subscription/addon creates a new addon | @smoke @functional @destructive | /v2/subscription/addon |
| BP-TC-12319 | GET /v2/subscription/addon/available-addons returns 200 with available addon data | @smoke @functional | /v2/subscription/addon/available-addons |
| BP-TC-12490 | GET /v2/subscription/analytics returns 200 with analytics data | @smoke @functional | /v2/subscription/analytics |
| BP-TC-12525 | GET /v2/subscription/configuration returns 200 with configuration data | @smoke @functional | /v2/subscription/configuration |
| BP-TC-12595 | PUT /v2/subscription/configuration creates a tax and DELETE /v2/subscription/configuration/tax removes the same tax | @smoke @functional @destructive | /v2/subscription/configuration |
| BP-TC-12663 | GET /v2/subscription/configuration/used-currencies returns 200 with currency data | @smoke @functional | /v2/subscription/configuration/used-currencies |
| BP-TC-13111 | GET /v2/subscription/partner/activity returns 200 with partner activity data | @smoke @functional | /v2/subscription/partner/activity |
| BP-TC-13146 | GET /v2/subscription/partner/addon returns 200 with partner addon data | @smoke @functional | /v2/subscription/partner/addon |
| BP-TC-13215 | GET /v2/subscription/partner/addon/available-addons returns 200 with available addon data | @smoke @functional | /v2/subscription/partner/addon/available-addons |
| BP-TC-13352 | GET /v2/subscription/partner/configuration returns 200 with partner configuration data | @smoke @functional | /v2/subscription/partner/configuration |
| BP-TC-13422 | create and delete tax from /v2/subscription/partner/configuration/tax | @smoke @functional @destructive | - |
| BP-TC-13455 | GET /v2/subscription/partner/configuration/used-currencies returns 200 with used currency data | @smoke @functional | /v2/subscription/partner/configuration/used-currencies |
| BP-TC-13559 | GET /v2/subscription/partner/plan returns 200 with partner plan data | @smoke @functional | /v2/subscription/partner/plan |
| BP-TC-13628 | GET /v2/subscription/partner/plan/available-plan returns 200 with available plan data | @smoke @functional | /v2/subscription/partner/plan/available-plan |
| BP-TC-13799 | GET /v2/subscription/partner/request returns 200 with partner request data | @smoke @functional | /v2/subscription/partner/request |
| BP-TC-13868 | GET /v2/subscription/partner/subscription returns 200 with partner subscription data | @smoke @functional | /v2/subscription/partner/subscription |
| BP-TC-13937 | POST /v2/subscription/partner/subscription/addon creates addon subscription payment flow | @smoke @functional @destructive | /v2/subscription/partner/subscription/addon |
| BP-TC-13971 | GET /v2/subscription/partner/subscription/addon-subscription returns 200 with addon subscription data | @smoke @functional | /v2/subscription/partner/subscription/addon-subscription |
| BP-TC-14006 | POST /v2/subscription/partner/subscription/addon/direct creates direct addon subscription flow | @smoke @functional @destructive | /v2/subscription/partner/subscription/addon/direct |
| BP-TC-14142 | GET /v2/subscription/partner/subscription/view-subscription returns 200 with subscription data | @smoke @functional | /v2/subscription/partner/subscription/view-subscription |
| BP-TC-14177 | GET /v2/subscription/partner/transaction/agencies returns 200 with agency transaction data | @smoke @functional | /v2/subscription/partner/transaction/agencies |
| BP-TC-14212 | GET /v2/subscription/partner/transaction/download-invoice/{transactionId} returns downloadable invoice response | @smoke @functional | /v2/subscription/partner/transaction/download-invoice/{transactionId} |
| BP-TC-14247 | GET /v2/subscription/partner/transaction/invoice returns 200 with invoice data | @smoke @functional | /v2/subscription/partner/transaction/invoice |
| BP-TC-14351 | GET /v2/subscription/payment-method returns 200 for customer and agency tokens | @smoke @functional | /v2/subscription/payment-method |
| BP-TC-14558 | GET /v2/subscription/plan returns 200 with plan data | @smoke @functional | /v2/subscription/plan |
| BP-TC-14627 | GET /v2/subscription/plan/available-plan returns 200 with available plan data | @smoke @functional | /v2/subscription/plan/available-plan |
| BP-TC-14662 | GET /v2/subscription/plan/check-version returns 200 with version details | @smoke @functional | /v2/subscription/plan/check-version |
| BP-TC-15039 | GET /v2/subscription/reseller/addon returns 200 with reseller addon data | @smoke @functional | /v2/subscription/reseller/addon |
| BP-TC-15074 | POST /v2/subscription/reseller/addon creates and archives reseller addon | @smoke @functional @destructive | /v2/subscription/reseller/addon |
| BP-TC-15108 | GET /v2/subscription/reseller/addon/available-addons returns 200 with available addon data | @smoke @functional | /v2/subscription/reseller/addon/available-addons |
| BP-TC-15245 | GET /v2/subscription/reseller/plan returns 200 with reseller plan data | @smoke @functional | /v2/subscription/reseller/plan |
| BP-TC-15314 | GET /v2/subscription/reseller/plan/available-plan returns 200 with available plan data | @smoke @functional | /v2/subscription/reseller/plan/available-plan |
| BP-TC-15485 | GET /v2/subscription/bot-mapping returns 200 for QA customer bot | @smoke @functional | /v2/subscription/bot-mapping |
| BP-TC-15554 | GET /v2/subscription/subscription returns 200 with subscription data | @smoke @functional | /v2/subscription/subscription |
| BP-TC-15725 | POST /v2/subscription/addon creates a new addon and archives it | @smoke @functional @destructive | /v2/subscription/addon |
| BP-TC-15760 | POST /v2/subscription/subscription/addon/direct creates direct addon subscription flow | @smoke @functional @destructive | /v2/subscription/subscription/addon/direct |

## Telegram Automation

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-16652 | GET /telegram-automation returns connected bots for the social-bot user | @smoke @functional | /telegram-automation |
| BP-TC-16687 | GET /telegram-automation/bot/{id} returns the seeded social-bot telegram bot | @smoke @functional | /telegram-automation/bot/{id} |
| BP-TC-16757 | DELETE /telegram-automation/broadcasts removes the created broadcast | @smoke @functional @destructive | /telegram-automation/broadcasts |
| BP-TC-16790 | POST /telegram-automation/broadcasts creates a broadcast | @smoke @functional @destructive | /telegram-automation/broadcasts |
| BP-TC-16895 | DELETE /telegram-automation/drips removes the created drip campaign | @smoke @functional @destructive | /telegram-automation/drips |
| BP-TC-16928 | POST /telegram-automation/drips creates a NEW_SUBSCRIBER drip campaign | @smoke @functional @destructive | /telegram-automation/drips |
| BP-TC-16928 | POST /telegram-automation/drips creates a SEGMENT drip campaign | @smoke @functional @destructive | /telegram-automation/drips |
| BP-TC-16962 | GET /telegram-automation/drips/{botId} returns drip campaigns for the social-bot user | @smoke @functional @destructive | /telegram-automation/drips/{botId} |
| BP-TC-16997 | GET /telegram-automation/flows/bot/{id} returns bot flows for the social-bot user | @smoke @functional | /telegram-automation/flows/bot/{id} |
| TC-TG-FLOWS-CREATE | POST /telegram-automation/flows/flow creates a flow | @smoke @functional @destructive | /telegram-automation/flows/flow |
| TC-TG-FLOWS-DELETE | DELETE /telegram-automation/flows/flow/{flowId} removes a created flow | @smoke @functional @destructive | /telegram-automation/flows/flow/{flowId} |
| TC-TG-FLOWS-LIST | GET /telegram-automation/flows/bot/{botId} returns flows for the social-bot user | @smoke @functional | /telegram-automation/flows/bot/{botId} |
| TC-TG-FLOWS-UPDATE-NAME | PUT /telegram-automation/flows/update-flowname updates a created flow name | @smoke @functional @destructive | /telegram-automation/flows/update-flowname |
| TC-TG-SMOKE-BOTS-CREATE | POST /telegram-automation/v2/create-telegram-bot creates a bot and cleanup deletes it | @smoke @functional @destructive | /telegram-automation/v2/create-telegram-bot |
| TC-TG-SMOKE-BOTS-DELETE | DELETE /telegram-automation/bot/{id} removes a created telegram bot | @smoke @functional @destructive | /telegram-automation/bot/{id} |

## Upload

| Test Case ID | Test Case Description/Title | Tag | API Endpoint |
| --- | --- | --- | --- |
| BP-TC-17344 | POST /upload uploads a media file and returns created metadata | @smoke @functional @destructive | /upload |
| BP-TC-17378 | POST /upload/export uploads a file for export and returns created metadata | @smoke @functional @destructive | /upload/export |
| BP-TC-17412 | POST /upload/whatsapp-media-upload uploads WhatsApp media and returns created metadata | @smoke @functional @destructive | /upload/whatsapp-media-upload |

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
| BP-TC-18583 | DELETE /business-hours removes a business hour | @smoke @functional @destructive | /business-hours |
| BP-TC-18616 | GET /business-hours returns business hours list | @smoke @functional @destructive | /business-hours |
| BP-TC-18651 | POST /business-hours creates a business hour | @smoke @functional @destructive | /business-hours |
| BP-TC-18719 | GET /chatGPT returns 200 for a customer token | @smoke @functional | /chatGPT |
| BP-TC-18719 | GET /chatGPT returns 200 for a super-admin token | @smoke @functional | /chatGPT |
| BP-TC-18719 | GET /chatGPT returns 200 for an agency token | @smoke @functional | /chatGPT |
| BP-TC-18789 | DELETE /customer removes the current customer | @smoke @functional @destructive | /customer |
| BP-TC-18822 | GET /customer returns the current user details for a customer token | @smoke @functional | /customer |
| BP-TC-18822 | GET /customer returns the current user details for a super-admin token | @smoke @functional | /customer |
| BP-TC-18822 | GET /customer returns the current user details for an agency token | @smoke @functional | /customer |
| BP-TC-18891 | POST /customer/add creates a customer resource | @smoke @functional @destructive | /customer/add |
| BP-TC-18925 | GET /customer/check-version returns customer version details | @smoke @functional | /customer/check-version |
| BP-TC-18960 | POST /customer/permanent-token creates a permanent token | @smoke @functional @destructive | /customer/permanent-token |
| BP-TC-19028 | POST /customer creates a customer resource | @smoke @functional @destructive | /customer |
| BP-TC-19096 | GET /customer/analytics returns customer analytics | @smoke @functional | /customer/analytics |
| BP-TC-19199 | GET /customer/contact-info returns searched customer contact info | @smoke @functional | /customer/contact-info |
| BP-TC-19234 | POST /customer/create creates a customer resource | @smoke @functional @destructive | /customer/create |
| BP-TC-19269 | DELETE /customer/delete/{_id} removes a customer resource | @smoke @functional @destructive | /customer/delete/{_id} |
| BP-TC-19302 | POST /customer/flow-template-by-id returns a flow template by id | @smoke @functional | /customer/flow-template-by-id |
| BP-TC-19336 | GET /customer/impersonate/{_id} returns impersonation data | @smoke @functional | /customer/impersonate/{_id} |
| BP-TC-19371 | POST /customer/leadsquared-lead-update returns a positive response | @smoke @functional @destructive | /customer/leadsquared-lead-update |
| BP-TC-19439 | GET /customer/list returns customer list data | @smoke @functional | /customer/list |
| BP-TC-19474 | GET /customer/list/freezed returns freezed customer list data | @smoke @functional | /customer/list/freezed |
| BP-TC-19509 | GET /customer/list/v2 returns customer list v2 data | @smoke @functional | /customer/list/v2 |
| BP-TC-19544 | POST /customer/onboarding stores onboarding data | @smoke @functional @destructive | /customer/onboarding |
| BP-TC-19680 | POST /customer/templates/categories returns template categories | @smoke @functional | /customer/templates/categories |
| BP-TC-19714 | GET /customer/templates/{type} returns customer templates | @smoke @functional | /customer/templates/{type} |
| BP-TC-19750 | DELETE /customer/{_id} removes a customer resource | @smoke @functional @destructive | /customer/{_id} |
| BP-TC-19783 | GET /customer/{_id} returns customer details by id | @smoke @functional | /customer/{_id} |
| BP-TC-20125 | GET /ext/get-user-token returns a token for the configured QA customer | @smoke @functional | /ext/get-user-token |
| BP-TC-20150 | GET /ext/get-user-token must not return another user token when authenticated as QA customer | @smoke @functional @security | /ext/get-user-token |
| BP-TC-20160 | GET /feedback returns user feedback for the authenticated customer | @smoke @functional | /feedback |
| BP-TC-20229 | GET /feedback/agency returns agency feedback page for an agency token | @smoke @functional | /feedback/agency |
| BP-TC-20332 | GET /auth/partner-onboarding/onboarding-does-exist checks onboarding record without authentication | @smoke @functional | /auth/partner-onboarding/onboarding-does-exist |
| BP-TC-20469 | GET /public/uptime-monitor returns uptime monitor details without authentication | @smoke @functional | /public/uptime-monitor |
| BP-TC-20538 | GET /table-configurations returns table configuration for contact and chat config types | @smoke @functional | /table-configurations |

