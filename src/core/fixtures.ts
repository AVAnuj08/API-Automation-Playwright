import { request as pwRequest, test as base } from '@playwright/test';
import { AuthHelper } from '../auth/auth-helper';
import { ApiClient } from './client';

export interface ApiWorkerFixtures {
  api: ApiClient;
}

export interface ApiTestFixtures {
  authApi: ApiClient;
}

const BASE_URL = process.env.API_BASE_URL ?? 'https://jsonplaceholder.typicode.com';

export const test = base.extend<ApiTestFixtures, ApiWorkerFixtures>({
  api: [async ({}, use) => {
    const context = await pwRequest.newContext({ baseURL: BASE_URL });
    const token = process.env.API_TOKEN;
    const api = new ApiClient(context, token, BASE_URL);

    await use(api);
    await context.dispose();
  }, { scope: 'worker' }],

  authApi: async ({}, use) => {
    const context = await pwRequest.newContext({ baseURL: BASE_URL });
    const auth = AuthHelper.fromEnv(context, BASE_URL);
    const api = new ApiClient(context, auth, BASE_URL);

    await use(api);
    await context.dispose();
  },
});

export { expect } from '@playwright/test';
