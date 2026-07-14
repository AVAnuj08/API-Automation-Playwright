# API Automation Test Doc

> Auto-generated from automated Playwright API tests.
> Run `npm run generate:api-automation-test-doc` to refresh this file after adding or updating test coverage.

## Automated API Coverage Summary


| Service              | Automated APIs Count |
| -------------------- | -------------------- |
| Bot Builder          | 7                    |
| Inbox                | 29                   |
| Integration          | 7                    |
| Messaging            | 2                    |
| Messaging Automation | 19                   |
| Upload               | 3                    |
| User                 | 63                   |
| Total                | 130                  |


## Bot Builder


| Test Case ID                    | Test Case Description/Title                                                              | Tag                             | API Endpoint                   |
| ------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------ |
| BP-TC-03822                     | GET /bots returns active bots for the authenticated user                                 | @smoke @functional @destructive | /bots                          |
| BP-TC-07565                     | DELETE /bots/{id} removes the requested bot and supports follow-up verification          | @smoke @functional @destructive | /bots/{id}                     |
| BP-TC-20264                     | GET /admin/count returns admin count data for a super-admin token                        | @smoke @functional              | /admin/count                   |
| TC-BB-SMOKE-GET-BOT-BY-ID-LIVE  | GET /bots/{id} returns the current observed live error envelope for a customer-owned bot | @smoke @functional @destructive | /bots/{id}                     |
| TC-BB-SMOKE-GET-BOTS-LIST       | GET /bots/list returns the authenticated user bot list                                   | @smoke @functional @destructive | /bots/list                     |
| TC-BB-SMOKE-POST-BOTS           | POST /bots creates a bot with the verified live contract                                 | @smoke @functional @destructive | /bots                          |
| TC-BB-SMOKE-VERIFY-INSTALLATION | GET /bots/verify/installation/{id} returns the live installation verification envelope   | @smoke @functional @destructive | /bots/verify/installation/{id} |




## Inbox


| Test Case ID | Test Case Description/Title                                                         | Tag                             | API Endpoint                       |
| ------------ | ----------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------- |
| BP-TC-05133  | DELETE /attributes bulk-removes inbox attributes for the QA user                    | @smoke @functional @destructive | /attributes                        |
| BP-TC-05166  | POST /attributes creates a new inbox attribute for the QA user                      | @smoke @functional @destructive | /attributes                        |
| BP-TC-05235  | DELETE /attributes/{id} removes an inbox attribute for the QA user                  | @smoke @functional @destructive | /attributes/{id}                   |
| BP-TC-05302  | GET /attributes returns inbox attributes for the QA user                            | @smoke @functional @destructive | /attributes                        |
| BP-TC-05337  | GET /attributes/default-attributes returns default inbox attributes for the QA user | @smoke @functional              | /attributes/default-attributes     |
| BP-TC-05441  | POST /quick-reply creates a new quick reply for the QA user                         | @smoke @functional @destructive | /quick-reply                       |
| BP-TC-05510  | DELETE /quick-reply/bulk-delete removes a quick reply for the QA user               | @smoke @functional @destructive | /quick-reply/bulk-delete           |
| BP-TC-05544  | DELETE /quick-reply/{id} removes a quick reply for the QA user                      | @smoke @functional @destructive | /quick-reply/{id}                  |
| BP-TC-05577  | GET /quick-reply returns quick replies for the QA user                              | @smoke @functional              | /quick-reply                       |
| BP-TC-05613  | DELETE /segments bulk-removes a segment for the QA user                             | @smoke @functional @destructive | /segments                          |
| BP-TC-05646  | GET /segments returns segments for the QA user                                      | @smoke @functional @destructive | /segments                          |
| BP-TC-05681  | POST /segments creates a new segment for the QA user                                | @smoke @functional @destructive | /segments                          |
| BP-TC-05750  | DELETE /tags removes a tag for the QA user                                          | @smoke @functional @destructive | /tags                              |
| BP-TC-05783  | GET /tags returns tags for the QA user                                              | @smoke @functional @destructive | /tags                              |
| BP-TC-05818  | POST /tags creates a new tag for the QA user                                        | @smoke @functional @destructive | /tags                              |
| BP-TC-05887  | DELETE /tags/v2 removes a tag for the QA user                                       | @smoke @functional @destructive | /tags/v2                           |
| BP-TC-05954  | GET /users/export returns export records for the QA user                            | @smoke @functional              | /users/export                      |
| BP-TC-05989  | POST /users/export creates an export job for the QA user                            | @smoke @functional @destructive | /users/export                      |
| BP-TC-06057  | POST /users/export/transcript requests an export transcript for the QA user         | @smoke @functional @destructive | /users/export/transcript           |
| BP-TC-06091  | POST /users/import imports contacts for the QA user                                 | @smoke @functional @destructive | /users/import                      |
| BP-TC-06125  | POST /users/import/sync-third-party-app starts a third-party sync for the QA user   | @smoke @functional @destructive | /users/import/sync-third-party-app |
| BP-TC-06159  | POST /users/import/zoho-contact imports Zoho contacts for the QA user               | @smoke @functional @destructive | /users/import/zoho-contact         |
| BP-TC-06193  | POST /users returns inbox users for the QA user                                     | @smoke @functional              | /users                             |
| BP-TC-06329  | POST /users/atlas-search returns atlas-search results for the QA user               | @smoke @functional              | /users/atlas-search                |
| BP-TC-06397  | GET /users/bitrix-user returns a valid response for the QA user                     | @smoke @functional              | /users/bitrix-user                 |
| BP-TC-06500  | GET /users/retention-status returns a valid response for the QA user                | @smoke @functional              | /users/retention-status            |
| BP-TC-06637  | POST /users/v2 creates or upserts an inbox user for the QA user                     | @smoke @functional @destructive | /users/v2                          |
| BP-TC-06705  | GET /users/whatsapp-user returns a valid response for the QA user                   | @smoke @functional              | /users/whatsapp-user               |
| BP-TC-06774  | GET /users/{uuid} returns an inbox user by uuid for the QA user                     | @smoke @functional @destructive | /users/{uuid}                      |




## Integration


| Test Case ID | Test Case Description/Title                                                                         | Tag                             | API Endpoint                                           |
| ------------ | --------------------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------ |
| BP-TC-06809  | POST /integrations/api-requests/verify-api-name validates API request name                          | @smoke @functional              | /integrations/api-requests/verify-api-name             |
| BP-TC-06843  | POST /integrations/api-requests/verify-request verifies the external request payload                | @smoke @functional              | /integrations/api-requests/verify-request              |
| BP-TC-06877  | POST /integrations/api-requests/create creates an API request definition                            | @smoke @functional @destructive | /integrations/api-requests/create                      |
| BP-TC-06911  | POST /integrations/api-requests/get-requests lists API requests                                     | @smoke @functional              | /integrations/api-requests/get-requests                |
| BP-TC-07047  | POST /integrations/api-requests/v2/get-requests lists API requests with projection                  | @smoke @functional              | /integrations/api-requests/v2/get-requests             |
| BP-TC-07081  | GET /integrations/api-requests/get-request/{id} returns a valid response for a known API request id | @smoke @functional              | /integrations/api-requests/get-request/{id}            |
| BP-TC-07218  | GET /integrations/custom-script-integration/custom-scripts lists custom scripts                     | @smoke @functional              | /integrations/custom-script-integration/custom-scripts |




## Messaging


| Test Case ID | Test Case Description/Title                                                       | Tag                | API Endpoint              |
| ------------ | --------------------------------------------------------------------------------- | ------------------ | ------------------------- |
| BP-TC-09108  | GET /analytics/messages/count returns message counts for a customer bot pair      | @smoke @functional | /analytics/messages/count |
| BP-TC-09143  | GET /analytics/user/count returns chat window user counts for a customer bot pair | @smoke @functional | /analytics/user/count     |




## Messaging Automation


| Test Case ID | Test Case Description/Title                                                                 | Tag                             | API Endpoint                  |
| ------------ | ------------------------------------------------------------------------------------------- | ------------------------------- | ----------------------------- |
| BP-TC-07529  | GET /bots returns a valid ${platform} bot list for the authenticated user                   | @smoke @functional              | /bots                         |
| BP-TC-07565  | DELETE /bots/bot/{id} removes the requested bot and supports follow-up verification         | @smoke @functional @destructive | /bots/bot/{id}                |
| BP-TC-07598  | GET /bots/bot/{id} returns the requested bot for the authenticated user                     | @smoke @functional @destructive | /bots/bot/{id}                |
| BP-TC-07634  | PUT /bots/bot/{id} updates managementName for the requested bot                             | @smoke @functional @destructive | /bots/bot/{id}                |
| BP-TC-07701  | POST /bots/create-instagram-bot-v2 creates an Instagram bot via the v2 route                | @smoke @functional @destructive | /bots/create-instagram-bot-v2 |
| BP-TC-07735  | POST /bots/create-msteams-bot creates an MS Teams bot via the v2 route                      | @smoke @functional @destructive | /bots/create-msteams-bot      |
| BP-TC-07769  | POST /bots/create-sms-bot creates an SMS bot via the v2 route                               | @smoke @functional @destructive | /bots/create-sms-bot          |
| BP-TC-07906  | DELETE /broadcasts removes a created broadcast for the social-bot user                      | @smoke @functional @destructive | /broadcasts                   |
| BP-TC-07939  | POST /broadcasts creates a broadcast for the social-bot user                                | @smoke @functional @destructive | /broadcasts                   |
| BP-TC-08008  | GET /broadcasts/{botId} returns a valid broadcast list for the social-bot user              | @smoke @functional              | /broadcasts/{botId}           |
| BP-TC-08044  | DELETE /drips removes a created drip for the social-bot user                                | @smoke @functional @destructive | /drips                        |
| BP-TC-08077  | POST /drips creates a drip campaign for the social-bot user                                 | @smoke @functional @destructive | /drips                        |
| BP-TC-08111  | GET /drips/{botId} returns a valid drip list for the social-bot user                        | @smoke @functional              | /drips/{botId}                |
| BP-TC-08216  | GET /flows/bot/{id} returns the flows for a temporary messaging bot                         | @smoke @functional @destructive | /flows/bot/{id}               |
| BP-TC-08285  | POST /flows/flow creates a flow for a temporary messaging bot                               | @smoke @functional @destructive | /flows/flow                   |
| BP-TC-08354  | PUT /flows/flow-question/{id} should mutate the flow question for a temporary messaging bot | @smoke @functional @destructive | /flows/flow-question/{id}     |
| BP-TC-08388  | DELETE /flows/flow/{id} deletes the flow created for a temporary messaging bot              | @smoke @functional @destructive | /flows/flow/{id}              |
| BP-TC-08421  | GET /flows/flow/{id} returns the requested flow for a temporary messaging bot               | @smoke @functional @destructive | /flows/flow/{id}              |
| BP-TC-08457  | PUT /flows/flow/{id} updates the flow name for a temporary messaging bot                    | @smoke @functional @destructive | /flows/flow/{id}              |




## Upload


| Test Case ID | Test Case Description/Title                                                            | Tag                             | API Endpoint                  |
| ------------ | -------------------------------------------------------------------------------------- | ------------------------------- | ----------------------------- |
| BP-TC-17344  | POST /upload uploads a media file and returns created metadata                         | @smoke @functional @destructive | /upload                       |
| BP-TC-17378  | POST /upload/export uploads a file for export and returns created metadata             | @smoke @functional @destructive | /upload/export                |
| BP-TC-17412  | POST /upload/whatsapp-media-upload uploads WhatsApp media and returns created metadata | @smoke @functional @destructive | /upload/whatsapp-media-upload |




## User


| Test Case ID | Test Case Description/Title                                                                        | Tag                             | API Endpoint                                   |
| ------------ | -------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------- |
| BP-TC-17446  | GET /agency-public/details/{_id} returns agency public details                                     | @smoke @functional              | /agency-public/details/{_id}                   |
| BP-TC-17481  | GET /analytics/count returns agency signup counts                                                  | @smoke @functional              | /analytics/count                               |
| BP-TC-17516  | GET /old-analytics/customers-count returns customer counters                                       | @smoke @functional              | /old-analytics/customers-count                 |
| BP-TC-17551  | GET /analytics/agency lists active agencies                                                        | @smoke @functional              | /analytics/agency                              |
| BP-TC-17586  | GET /analytics/customer-by-agency lists customers for the current agency                           | @smoke @functional              | /analytics/customer-by-agency                  |
| BP-TC-17621  | GET /analytics/customers returns paginated analytics customers                                     | @smoke @functional              | /analytics/customers                           |
| BP-TC-17656  | GET /analytics/customers-count returns agency customer totals                                      | @smoke @functional              | /analytics/customers-count                     |
| BP-TC-17725  | GET /auth/agency returns agency config                                                             | @smoke @functional              | /auth/agency                                   |
| BP-TC-17760  | POST /auth/agency-login returns agency access token                                                | @smoke @functional              | /auth/agency-login                             |
| BP-TC-17794  | GET /auth/agency-meta/landing-page returns landing page meta                                       | @smoke @functional              | /auth/agency-meta/landing-page                 |
| BP-TC-17829  | POST /auth/app-login smoke coverage                                                                | @smoke @functional              | /auth/app-login                                |
| BP-TC-17863  | POST /auth/app-login/v2 smoke coverage                                                             | @smoke @functional              | /auth/app-login/v2                             |
| BP-TC-17931  | GET /auth/check-email finds the QA customer email                                                  | @smoke @functional              | /auth/check-email                              |
| BP-TC-17966  | GET /auth/check-email/super-admin accepts configured super-admin email                             | @smoke @functional              | /auth/check-email/super-admin                  |
| BP-TC-18001  | GET /auth/check-email/v2 checks email within agency                                                | @smoke @functional              | /auth/check-email/v2                           |
| BP-TC-18036  | GET /auth/get-token smoke coverage                                                                 | @smoke @functional              | /auth/get-token                                |
| BP-TC-18071  | GET /auth/heartbeat returns success for a valid token                                              | @smoke @functional              | /auth/heartbeat                                |
| BP-TC-18106  | POST /auth/login returns a customer access token                                                   | @smoke @functional              | /auth/login                                    |
| BP-TC-18140  | POST /auth/login/super-admin smoke coverage                                                        | @smoke @functional              | /auth/login/super-admin                        |
| BP-TC-18174  | POST /auth/login/v2 returns a customer access token                                                | @smoke @functional              | /auth/login/v2                                 |
| BP-TC-18208  | POST /auth/login/via-agency smoke coverage                                                         | @smoke @functional              | /auth/login/via-agency                         |
| BP-TC-18243  | DELETE /auth/logout logs out a disposable user                                                     | @smoke @functional @destructive | /auth/logout                                   |
| BP-TC-18276  | POST /auth/reset-password requests a reset for a disposable user                                   | @smoke @functional @destructive | /auth/reset-password                           |
| BP-TC-18344  | POST /auth/send-change-email-otp/{_id}/{type} smoke coverage                                       | @smoke @functional              | /auth/send-change-email-otp/{_id}/{type}       |
| BP-TC-18378  | POST /auth/send-email-verification-code/{_id} smoke coverage                                       | @smoke @functional              | /auth/send-email-verification-code/{_id}       |
| BP-TC-18480  | POST /auth/verify-otp/super-admin smoke coverage                                                   | @smoke @functional              | /auth/verify-otp/super-admin                   |
| BP-TC-18548  | POST /auth/verify-reset-password-code smoke coverage                                               | @smoke @functional              | /auth/verify-reset-password-code               |
| BP-TC-18583  | DELETE /business-hours removes a business hour                                                     | @smoke @functional @destructive | /business-hours                                |
| BP-TC-18616  | GET /business-hours returns business hours list                                                    | @smoke @functional @destructive | /business-hours                                |
| BP-TC-18651  | POST /business-hours creates a business hour                                                       | @smoke @functional @destructive | /business-hours                                |
| BP-TC-18719  | GET /chatGPT returns 200 for a customer token                                                      | @smoke @functional              | /chatGPT                                       |
| BP-TC-18719  | GET /chatGPT returns 200 for a super-admin token                                                   | @smoke @functional              | /chatGPT                                       |
| BP-TC-18719  | GET /chatGPT returns 200 for an agency token                                                       | @smoke @functional              | /chatGPT                                       |
| BP-TC-18789  | DELETE /customer removes the current customer                                                      | @smoke @functional @destructive | /customer                                      |
| BP-TC-18822  | GET /customer returns the current user details for a customer token                                | @smoke @functional              | /customer                                      |
| BP-TC-18822  | GET /customer returns the current user details for a super-admin token                             | @smoke @functional              | /customer                                      |
| BP-TC-18822  | GET /customer returns the current user details for an agency token                                 | @smoke @functional              | /customer                                      |
| BP-TC-18891  | POST /customer/add creates a customer resource                                                     | @smoke @functional @destructive | /customer/add                                  |
| BP-TC-18925  | GET /customer/check-version returns customer version details                                       | @smoke @functional              | /customer/check-version                        |
| BP-TC-18960  | POST /customer/permanent-token creates a permanent token                                           | @smoke @functional @destructive | /customer/permanent-token                      |
| BP-TC-19028  | POST /customer creates a customer resource                                                         | @smoke @functional @destructive | /customer                                      |
| BP-TC-19096  | GET /customer/analytics returns customer analytics                                                 | @smoke @functional              | /customer/analytics                            |
| BP-TC-19199  | GET /customer/contact-info returns searched customer contact info                                  | @smoke @functional              | /customer/contact-info                         |
| BP-TC-19234  | POST /customer/create creates a customer resource                                                  | @smoke @functional @destructive | /customer/create                               |
| BP-TC-19269  | DELETE /customer/delete/{_id} removes a customer resource                                          | @smoke @functional @destructive | /customer/delete/{_id}                         |
| BP-TC-19302  | POST /customer/flow-template-by-id returns a flow template by id                                   | @smoke @functional              | /customer/flow-template-by-id                  |
| BP-TC-19336  | GET /customer/impersonate/{_id} returns impersonation data                                         | @smoke @functional              | /customer/impersonate/{_id}                    |
| BP-TC-19371  | POST /customer/leadsquared-lead-update returns a positive response                                 | @smoke @functional @destructive | /customer/leadsquared-lead-update              |
| BP-TC-19439  | GET /customer/list returns customer list data                                                      | @smoke @functional              | /customer/list                                 |
| BP-TC-19474  | GET /customer/list/freezed returns freezed customer list data                                      | @smoke @functional              | /customer/list/freezed                         |
| BP-TC-19509  | GET /customer/list/v2 returns customer list v2 data                                                | @smoke @functional              | /customer/list/v2                              |
| BP-TC-19544  | POST /customer/onboarding stores onboarding data                                                   | @smoke @functional @destructive | /customer/onboarding                           |
| BP-TC-19680  | POST /customer/templates/categories returns template categories                                    | @smoke @functional              | /customer/templates/categories                 |
| BP-TC-19714  | GET /customer/templates/{type} returns customer templates                                          | @smoke @functional              | /customer/templates/{type}                     |
| BP-TC-19750  | DELETE /customer/{_id} removes a customer resource                                                 | @smoke @functional @destructive | /customer/{_id}                                |
| BP-TC-19783  | GET /customer/{_id} returns customer details by id                                                 | @smoke @functional              | /customer/{_id}                                |
| BP-TC-20125  | GET /ext/get-user-token returns a token for the configured QA customer                             | @smoke @functional              | /ext/get-user-token                            |
| BP-TC-20150  | GET /ext/get-user-token must not return another user token when authenticated as QA customer       | @smoke @functional @security    | /ext/get-user-token                            |
| BP-TC-20160  | GET /feedback returns user feedback for the authenticated customer                                 | @smoke @functional              | /feedback                                      |
| BP-TC-20229  | GET /feedback/agency returns agency feedback page for an agency token                              | @smoke @functional              | /feedback/agency                               |
| BP-TC-20332  | GET /auth/partner-onboarding/onboarding-does-exist checks onboarding record without authentication | @smoke @functional              | /auth/partner-onboarding/onboarding-does-exist |
| BP-TC-20469  | GET /public/uptime-monitor returns uptime monitor details without authentication                   | @smoke @functional              | /public/uptime-monitor                         |
| BP-TC-20538  | GET /table-configurations returns table configuration for contact and chat config types            | @smoke @functional              | /table-configurations                          |


