import { request as pwRequest } from '@playwright/test';
import { AuthHelper } from '../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../src/core/client';
import { expect, isCustomerLookupDeleted, test, validateCreatedCustomerEnvelope } from '../../../src/core/fixtures';

const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

test('fixture cleanup deletes both create-id and login userId representations @functional', async ({}, testInfo) => {
  testInfo.setTimeout(60_000);

  const agencyCtx = await pwRequest.newContext({ baseURL });
  const agencyAuth = AuthHelper.fromAgencyEnv(agencyCtx, baseURL);
  const agencyClient = new BotPenguinClient(agencyCtx, agencyAuth, baseURL);

  const suffix = `${Date.now()}`;
  const email = `qa-auto-fixture-cleanup-${suffix}@relinns.com`;
  const password = 'QaAuto#Pass123';
  const name = `QA Auto Fixture Cleanup ${suffix}`;

  let createId: string | undefined;
  let loginUserId: string | undefined;

  try {
    const createRes = await agencyClient.post<Record<string, unknown>>('/customer', {
      data: { username: email, password, name },
    });
    const created = validateCreatedCustomerEnvelope(createRes, email);
    createId = created._id;

    const userCtx = await pwRequest.newContext({ baseURL });
    try {
      const auth = new AuthHelper(userCtx, {
        baseURL,
        username: email,
        password,
        agencyId: process.env.QA_AGENCY_ID,
      });
      const session = await auth.getLoginSession();
      loginUserId = session.userId;
    } finally {
      await userCtx.dispose();
    }

    test.skip(!loginUserId || loginUserId === createId, 'Environment did not expose distinct login userId for this fixture regression.');

    const deleteCreateRes = await agencyClient.delete(`/customer/${createId}`);
    const deleteLoginRes = await agencyClient.delete(`/customer/${loginUserId}`);

    const createLookup = await agencyClient.rawGet(`/customer/${createId}`, {
      headers: { Authorization: `Bearer ${await agencyAuth.getAuthToken()}` },
    });
    const createEnvelope = await createLookup.json().catch(() => undefined);
    const loginLookup = await agencyClient.rawGet(`/customer/${loginUserId}`, {
      headers: { Authorization: `Bearer ${await agencyAuth.getAuthToken()}` },
    });
    const loginEnvelope = await loginLookup.json().catch(() => undefined);

    expect(deleteCreateRes.code).toBe(200);
    expect(deleteLoginRes.code).toBe(200);
    expect(isCustomerLookupDeleted(createLookup.status(), createEnvelope)).toBe(true);
    expect(isCustomerLookupDeleted(loginLookup.status(), loginEnvelope)).toBe(true);
  } finally {
    if (loginUserId) {
      await agencyClient.delete(`/customer/${loginUserId}`).catch(() => undefined);
    }
    if (createId) {
      await agencyClient.delete(`/customer/${createId}`).catch(() => undefined);
    }
    await agencyCtx.dispose();
  }
});
