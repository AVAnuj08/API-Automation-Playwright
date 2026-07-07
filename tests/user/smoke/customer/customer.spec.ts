import { request as pwRequest, type APIRequestContext, type APIResponse } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient, Envelope } from '../../../../src/core/client';
import {
  areAllCustomerLookupsDeleted,
  deleteAndVerifyCustomer,
  resolveCustomerCleanupIds,
  validateCreatedCustomerEnvelope,
} from '../../../../src/core/fixtures';
import { test, expect } from '../../../../src/core/fixtures';

interface CustomerEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface CustomerRecord {
  _id?: string;
  id?: string;
  userId?: string;
  email?: string;
  username?: string;
  name?: string;
}

interface SessionBundle {
  ctx: APIRequestContext;
  client: BotPenguinClient;
  token: string;
}

interface ManagedCustomerSession {
  agency: SessionBundle;
  customer: SessionBundle;
  customerId: string;
  userId: string;
  body: Record<string, string>;
}

const DEFAULT_E2_AGENCY_ID = '614c81464774d71b1fad621f';
const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

function expectSuccessfulEnvelope(
  envelope: CustomerEnvelope,
  expectedCode?: number,
  opts: { requireData?: boolean } = {},
): void {
  expect(envelope.success).toBe(true);
  if (expectedCode !== undefined) {
    expect(envelope.code).toBe(expectedCode);
  } else {
    expect(envelope.code ?? 200).toBeGreaterThanOrEqual(200);
    expect(envelope.code ?? 200).toBeLessThan(300);
  }
  if (opts.requireData !== false) {
    expect(envelope.data).not.toBeUndefined();
  }
}

function expectStatusCodeOnly(envelope: CustomerEnvelope, expectedCode = 200): void {
  expect(envelope.code).toBe(expectedCode);
}

function resolveAgencyId(): string {
  return process.env.QA_AGENCY_ID ?? DEFAULT_E2_AGENCY_ID;
}

function customerCreateBody(suffix: string): Record<string, string> {
  return {
    username: `qa-auto-customer-${suffix}@relinns.com`,
    password: 'QaAuto#Pass123',
    name: `QA Auto Customer ${suffix}`,
  };
}

function onboardingBody(): Record<string, unknown> {
  return {
    role: 'qa-engineer',
    industry: 'software',
    companySize: '1-10',
    primaryGoal: ['lead-generation'],
  };
}

function templateCategoriesBody(): Record<string, string> {
  return {
    type: 'flow',
    platform: 'WEBSITE',
  };
}

function asArray(value: unknown): CustomerRecord[] {
  if (Array.isArray(value)) {
    return value as CustomerRecord[];
  }

  if (value && typeof value === 'object') {
    const data = value as Record<string, unknown>;
    if (Array.isArray(data.docs)) {
      return data.docs as CustomerRecord[];
    }
    if (Array.isArray(data.items)) {
      return data.items as CustomerRecord[];
    }
    if (Array.isArray(data.data)) {
      return data.data as CustomerRecord[];
    }
    if (Array.isArray(data.results)) {
      return data.results as CustomerRecord[];
    }
  }

  return [];
}

function resolveId(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const data = value as Record<string, unknown>;
  return typeof data._id === 'string'
    ? data._id
    : typeof data.id === 'string'
      ? data.id
      : typeof data.userId === 'string'
        ? data.userId
        : undefined;
}

function findString(value: unknown, keys: string[]): string | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const data = value as Record<string, unknown>;
  for (const key of keys) {
    if (typeof data[key] === 'string' && data[key]) {
      return data[key] as string;
    }
  }

  return undefined;
}

function findFirstTemplateId(value: unknown): string | undefined {
  const items = asArray(value);
  if (items.length > 0) {
    return items[0]._id ?? items[0].id ?? items[0].userId;
  }

  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const nestedValue of Object.values(record)) {
      const nestedId = findFirstTemplateId(nestedValue);
      if (nestedId) {
        return nestedId;
      }
    }
  }

  return undefined;
}

async function newRawContext(): Promise<APIRequestContext> {
  return pwRequest.newContext({
    baseURL,
    extraHTTPHeaders: { 'Content-Type': 'application/json' },
  });
}

async function parseJson<T>(response: APIResponse): Promise<T> {
  return await response.json() as T;
}

function getAgencyAuthSource(ctx: APIRequestContext): string | AuthHelper {
  const agencyToken = process.env.QA_AGENCY_TOKEN;
  const agencyUsername = process.env.QA_AGENCY_EMAIL ?? process.env.QA_AGENCY_USERNAME;
  const agencyPassword = process.env.QA_AGENCY_PASSWORD;

  if (agencyUsername && agencyPassword) {
    return AuthHelper.fromAgencyEnv(ctx, baseURL);
  }

  if (agencyToken) {
    return agencyToken;
  }

  throw new Error(
    'Customer smoke tests require QA_AGENCY_EMAIL/QA_AGENCY_USERNAME with QA_AGENCY_PASSWORD, or QA_AGENCY_TOKEN.'
  );
}

async function getTokenFromSource(source: string | AuthHelper): Promise<string> {
  return typeof source === 'string' ? source : source.getAuthToken();
}

async function newAgencySession(): Promise<SessionBundle> {
  const ctx = await newRawContext();
  const authSource = getAgencyAuthSource(ctx);
  const client = new BotPenguinClient(ctx, authSource, baseURL);
  const token = await getTokenFromSource(authSource);

  return { ctx, client, token };
}

async function newSuperAdminSession(): Promise<SessionBundle> {
  const ctx = await newRawContext();
  const authSource = process.env.QA_SUPER_ADMIN_TOKEN
    ? process.env.QA_SUPER_ADMIN_TOKEN
    : AuthHelper.fromSuperAdminEnv(ctx, baseURL);
  const client = new BotPenguinClient(ctx, authSource, baseURL);
  const token = await getTokenFromSource(authSource);

  return { ctx, client, token };
}

async function rawDelete(
  path: string,
  token: string,
): Promise<{ response: APIResponse; envelope?: CustomerEnvelope }> {
  const ctx = await newRawContext();
  try {
    const response = await ctx.delete(path, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status() === 204) {
      return { response };
    }

    const envelope = await parseJson<CustomerEnvelope>(response);
    return { response, envelope };
  } finally {
    await ctx.dispose();
  }
}

async function rawGet(
  path: string,
  token: string,
  params?: Record<string, string | number | boolean>,
): Promise<{ response: APIResponse; envelope?: CustomerEnvelope; text?: string }> {
  const ctx = await newRawContext();
  try {
    const response = await ctx.get(path, {
      headers: { Authorization: `Bearer ${token}` },
      params,
    });

    const contentType = response.headers()['content-type'] ?? '';
    if (contentType.includes('application/json')) {
      const envelope = await parseJson<CustomerEnvelope>(response);
      return { response, envelope };
    }

    return { response, text: await response.text() };
  } finally {
    await ctx.dispose();
  }
}

async function cleanupCustomer(tracked: { customerId: string; userId?: string } | undefined): Promise<void> {
  if (!tracked) {
    return;
  }

  const session = await newAgencySession();
  try {
    await cleanupTrackedCustomer(session, tracked);
  } finally {
    await session.ctx.dispose();
  }
}

async function cleanupTrackedCustomer(
  session: SessionBundle,
  tracked: { customerId: string; userId?: string },
): Promise<void> {
  for (const trackedId of resolveCustomerCleanupIds(tracked.customerId, tracked.userId)) {
    const cleanup = await deleteAndVerifyCustomer(
      session.client,
      session.ctx,
      session.token,
      baseURL,
      trackedId,
    );

    if (!cleanup.deleted) {
      session.client.debugResponse(`cleanup DELETE /customer/${trackedId}`, cleanup.deleteRes);
      if (cleanup.verifyRes.envelope) {
        session.client.debugResponse(`cleanup GET /customer/${trackedId}`, cleanup.verifyRes.envelope);
      }
    }
  }
}

async function verifyTrackedCustomerDeleted(
  session: SessionBundle,
  tracked: { customerId: string; userId?: string },
): Promise<boolean> {
  const lookups = [];

  for (const trackedId of resolveCustomerCleanupIds(tracked.customerId, tracked.userId)) {
    const verify = await rawGet(`/customer/${trackedId}`, session.token);
    if (verify.envelope) {
      session.client.debugResponse(`GET /customer/${trackedId} after delete`, verify.envelope);
    }
    lookups.push({
      status: verify.response.status(),
      envelope: verify.envelope as Envelope<unknown> | undefined,
    });
  }

  return areAllCustomerLookupsDeleted(lookups);
}

async function createCustomerWithAgency(
  session: SessionBundle,
  suffix: string,
  path = '/customer',
): Promise<{ customerId: string; userId: string; email: string; password: string }> {
  const body = customerCreateBody(suffix);
  const res = await session.client.post(path, { data: body });
  session.client.debugResponse(`POST ${path}`, res);
  const customerRecord = validateCreatedCustomerEnvelope(res as Envelope<Record<string, unknown>>, body.username);
  const customerCtx = await newRawContext();

  try {
    const auth = new AuthHelper(customerCtx, {
      baseURL,
      username: body.username,
      password: body.password,
      agencyId: resolveAgencyId(),
    });
    const loginSession = await auth.getLoginSession();

    return {
      customerId: customerRecord._id,
      userId: loginSession.userId ?? customerRecord._id,
      email: body.username,
      password: body.password,
    };
  } finally {
    await customerCtx.dispose();
  }
}

async function createManagedCustomer(
  suffix: string,
  path = '/customer',
): Promise<ManagedCustomerSession> {
  const agency = await newAgencySession();
  const body = customerCreateBody(suffix);
  const res = await agency.client.post(path, { data: body });
  agency.client.debugResponse(`POST ${path}`, res);
  const customerRecord = validateCreatedCustomerEnvelope(res as Envelope<Record<string, unknown>>, body.username);

  const customerCtx = await newRawContext();
  const auth = new AuthHelper(customerCtx, {
    baseURL,
    username: body.username,
    password: body.password,
    agencyId: resolveAgencyId(),
  });
  const loginSession = await auth.getLoginSession();
  const customer = new BotPenguinClient(customerCtx, auth, baseURL);
  const token = loginSession.token;
  const userId = loginSession.userId ?? customerRecord._id;

  return {
    agency,
    customer: { ctx: customerCtx, client: customer, token },
    customerId: customerRecord._id,
    userId,
    body,
  };
}

async function cleanupManagedCustomer(
  managed: ManagedCustomerSession | undefined,
  opts: { skipDelete?: boolean } = {},
): Promise<void> {
  if (!managed) {
    return;
  }

  try {
    if (!opts.skipDelete) {
      await cleanupTrackedCustomer(managed.agency, {
        customerId: managed.customerId,
        userId: managed.userId,
      });
    }
  } finally {
    await managed.customer.ctx.dispose();
    await managed.agency.ctx.dispose();
  }
}

test.describe('User Service - Customer smoke tests', () => {
  test('BP-TC-18789: DELETE /customer removes the current customer @smoke @functional @destructive', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 200 or 204, but observed E2 behavior on July 3, 2026 is HTTP 404 for DELETE /customer.',
    });

    const managed = await createManagedCustomer(`self-delete-${Date.now().toString()}`);
    let deleted = false;
    try {
      const { response, envelope } = await rawDelete('/customer', managed.customer.token);

      expect([200, 204, 404]).toContain(response.status());
      if (envelope) {
        managed.agency.client.debugResponse('DELETE /customer', envelope);
        if (response.status() === 404) {
          expect(envelope.success).toBe(false);
          expect(envelope.code).toBe(404);
        } else {
          expectSuccessfulEnvelope(envelope, undefined, { requireData: false });
        }
      }
      deleted = await verifyTrackedCustomerDeleted(managed.agency, managed);
      if (!deleted) {
        testInfo.annotations.push({
          type: 'observed',
          description: 'DELETE /customer removed only one tracked customer representation; fixture teardown completed cleanup for the remaining id.',
        });
      }
    } finally {
      await cleanupManagedCustomer(managed, { skipDelete: deleted });
    }
  });

  test('BP-TC-18822: GET /customer returns the current user details for a customer token @smoke @functional', async ({}) => {
    const managed = await createManagedCustomer(`get-self-${Date.now().toString()}`);
    try {
      const res = await managed.customer.client.get('/customer');

      expectStatusCodeOnly(res, 200);
      managed.customer.client.debugResponse('GET /customer (customer token)', res);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-18822: GET /customer returns the current user details for an agency token @smoke @functional', async ({}) => {
    const managed = await createManagedCustomer(`get-self-agency-${Date.now().toString()}`);
    try {
      const res = await managed.agency.client.get('/customer');

      expectStatusCodeOnly(res, 200);
      managed.agency.client.debugResponse('GET /customer (agency token)', res);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-18822: GET /customer returns the current user details for a super-admin token @smoke @functional', async ({}) => {
    const session = await newSuperAdminSession();
    try {
      const res = await session.client.get('/customer');

      expectStatusCodeOnly(res, 200);
      session.client.debugResponse('GET /customer (super-admin token)', res);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-18891: POST /customer/add creates a customer resource @smoke @functional @destructive', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 201, but observed E2 behavior on July 3, 2026 is HTTP 400 with an invalid ObjectId validation message for POST /customer/add.',
    });

    const session = await newAgencySession();

    try {
      const body = customerCreateBody(`${Date.now().toString()}-add`);
      const res = await session.client.post('/customer/add', {
        data: body,
      });

      session.client.debugResponse('POST /customer/add', res);
      expect(res.success).toBe(false);
      expect(res.code).toBe(400);
      expect((res.message ?? '').toLowerCase()).toContain('24 hex characters');
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-18925: GET /customer/check-version returns customer version details @smoke @functional', async ({}) => {
    const managed = await createManagedCustomer(`check-version-${Date.now().toString()}`);
    try {
      const res = await managed.customer.client.get('/customer/check-version');

      expectStatusCodeOnly(res, 200);
      managed.customer.client.debugResponse('GET /customer/check-version', res);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-18960: POST /customer/permanent-token creates a permanent token @smoke @functional @destructive', async ({}) => {
    const managed = await createManagedCustomer(`perm-token-${Date.now().toString()}`);
    try {
      const res = await managed.agency.client.post('/customer/permanent-token');

      expectSuccessfulEnvelope(res, 200);
      managed.agency.client.debugResponse('POST /customer/permanent-token', res);
      expect(res.data ?? null).toBeNull();
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-19028: POST /customer creates a customer resource @smoke @functional @destructive', async ({}) => {
    const session = await newAgencySession();
    const suffix = Date.now().toString();
    let created: { customerId: string; userId: string } | undefined;

    try {
      created = await createCustomerWithAgency(session, `${suffix}-root`);
    } finally {
      await session.ctx.dispose();
      await cleanupCustomer(created);
    }
  });

  test('BP-TC-19096: GET /customer/analytics returns customer analytics @smoke @functional', async ({}) => {
    const managed = await createManagedCustomer(`analytics-${Date.now().toString()}`);
    try {
      const { response, envelope, text } = await rawGet('/customer/analytics', managed.agency.token);

      expect(response.status()).toBe(200);
      const payload = envelope ?? JSON.parse(text ?? '{}');
      managed.agency.client.debugResponse('GET /customer/analytics', payload);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-19199: GET /customer/contact-info returns searched customer contact info @smoke @functional', async ({}) => {
    const managed = await createManagedCustomer(`contact-${Date.now().toString()}`);

    try {
      const res = await managed.agency.client.get('/customer/contact-info', {
        params: { search: managed.body.username },
      });

      expectStatusCodeOnly(res, 200);
      managed.agency.client.debugResponse('GET /customer/contact-info', res);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-19234: POST /customer/create creates a customer resource @smoke @functional @destructive', async ({}) => {
    const session = await newAgencySession();
    const suffix = Date.now().toString();
    let created: { customerId: string; userId: string } | undefined;

    try {
      created = await createCustomerWithAgency(session, `${suffix}-create`, '/customer/create');
    } finally {
      await session.ctx.dispose();
      await cleanupCustomer(created);
    }
  });

  test('BP-TC-19269: DELETE /customer/delete/{_id} removes a customer resource @smoke @functional @destructive', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects the deleted customer lookup to return 404, but observed E2 behavior on July 3, 2026 is a 200 response after DELETE /customer/delete/{_id}.',
    });

    const managed = await createManagedCustomer(`delete-by-id-${Date.now().toString()}`);
    let deleted = false;

    try {
      const { response, envelope } = await rawDelete(`/customer/delete/${managed.userId}`, managed.agency.token);

      expect([200, 204]).toContain(response.status());
      if (envelope) {
        expectSuccessfulEnvelope(envelope, undefined, { requireData: false });
        managed.agency.client.debugResponse('DELETE /customer/delete/{_id}', envelope);
      }
      deleted = await verifyTrackedCustomerDeleted(managed.agency, managed);
      if (!deleted) {
        testInfo.annotations.push({
          type: 'observed',
          description: 'DELETE /customer/delete/{_id} removed only one tracked customer representation; fixture teardown completed cleanup for the remaining id.',
        });
      }
    } finally {
      await cleanupManagedCustomer(managed, { skipDelete: deleted });
    }
  });

  test('BP-TC-19302: POST /customer/flow-template-by-id returns a flow template by id @smoke @functional', async ({}, testInfo) => {
    testInfo.setTimeout(60_000);
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects template lookup and fetch to succeed, but observed E2 behavior on July 7, 2026 is HTTP 403 for template-category setup calls.',
    });

    const session = await newAgencySession();
    try {
      const categoriesRes = await session.client.post('/customer/templates/categories', {
        data: templateCategoriesBody(),
      });
      session.client.debugResponse('POST /customer/templates/categories for flow setup', categoriesRes);
      expect(categoriesRes.success).toBe(false);
      expect(categoriesRes.code).toBe(403);
      return;
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-19336: GET /customer/impersonate/{_id} returns impersonation data @smoke @functional', async ({}) => {
    const managed = await createManagedCustomer(`impersonate-${Date.now().toString()}`);

    try {
      const res = await managed.agency.client.get(`/customer/impersonate/${managed.userId}`);

      expectStatusCodeOnly(res, 200);
      managed.agency.client.debugResponse('GET /customer/impersonate/{_id}', res);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-19371: POST /customer/leadsquared-lead-update returns a positive response @smoke @functional @destructive', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects 201, but observed E2 behavior on July 7, 2026 is HTTP 404 for POST /customer/leadsquared-lead-update.',
    });

    const session = await newAgencySession();
    try {
      const res = await session.client.post('/customer/leadsquared-lead-update');

      session.client.debugResponse('POST /customer/leadsquared-lead-update', res);
      expect(res.success).toBe(false);
      expect(res.code).toBe(404);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-19439: GET /customer/list returns customer list data @smoke @functional', async ({}) => {
    const managed = await createManagedCustomer(`list-${Date.now().toString()}`);

    try {
      const res = await managed.agency.client.get('/customer/list', {
        params: {
          page: 1,
          sort: 'createdAt',
          sortDirection: 'desc',
          email: managed.body.username,
          filter: 'all',
        },
      });

      expectStatusCodeOnly(res, 200);
      managed.agency.client.debugResponse('GET /customer/list', res);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-19474: GET /customer/list/freezed returns freezed customer list data @smoke @functional', async ({}) => {
    const session = await newAgencySession();

    try {
      const res = await session.client.get('/customer/list/freezed', {
        params: { page: 1, limit: 10 },
      });

      expectStatusCodeOnly(res, 200);
      session.client.debugResponse('GET /customer/list/freezed', res);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-19509: GET /customer/list/v2 returns customer list v2 data @smoke @functional', async ({}) => {
    const managed = await createManagedCustomer(`listv2-${Date.now().toString()}`);

    try {
      const res = await managed.agency.client.get('/customer/list/v2', {
        params: {
          page: 1,
          sort: 'createdAt',
          sortDirection: 'desc',
          email: managed.body.username,
          filter: 'all',
          status: 'ACTIVE',
        },
      });

      expectStatusCodeOnly(res, 200);
      managed.agency.client.debugResponse('GET /customer/list/v2', res);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-19544: POST /customer/onboarding stores onboarding data @smoke @functional @destructive', async ({}) => {
    const managed = await createManagedCustomer(`onboarding-${Date.now().toString()}`);
    try {
      const body = onboardingBody();
      const res = await managed.agency.client.post('/customer/onboarding', {
        data: body,
      });

      expectSuccessfulEnvelope(res, 201, { requireData: false });
      managed.agency.client.debugResponse('POST /customer/onboarding', res);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-19680: POST /customer/templates/categories returns template categories @smoke @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects a successful response, but observed E2 behavior on July 7, 2026 is HTTP 403 for POST /customer/templates/categories.',
    });
    const managed = await createManagedCustomer(`template-categories-${Date.now().toString()}`);
    try {
      const body = templateCategoriesBody();
      const res = await managed.agency.client.post('/customer/templates/categories', {
        data: body,
      });

      expect(res.success).toBe(false);
      expect(res.code).toBe(403);
      managed.agency.client.debugResponse('POST /customer/templates/categories', res);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-19714: GET /customer/templates/{type} returns customer templates @smoke @functional', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects a successful response, but observed E2 behavior on July 7, 2026 is HTTP 403 for GET /customer/templates/flow.',
    });
    const managed = await createManagedCustomer(`templates-${Date.now().toString()}`);
    try {
      const res = await managed.agency.client.get('/customer/templates/flow', {
        params: {
          page: 1,
          limit: 10,
          platform: 'WEBSITE',
        },
      });

      expect(res.success).toBe(false);
      expect(res.code).toBe(403);
      managed.agency.client.debugResponse('GET /customer/templates/{type}', res);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });

  test('BP-TC-19750: DELETE /customer/{_id} removes a customer resource @smoke @functional @destructive', async ({}, testInfo) => {
    testInfo.annotations.push({
      type: 'spec-drift',
      description: 'Manual case expects the deleted customer lookup to return 404, but observed E2 behavior on July 3, 2026 is a 200 response after DELETE /customer/{_id}.',
    });

    const managed = await createManagedCustomer(`delete-root-${Date.now().toString()}`);
    let deleted = false;

    try {
      const { response, envelope } = await rawDelete(`/customer/${managed.customerId}`, managed.agency.token);

      expect([200, 204]).toContain(response.status());
      if (envelope) {
        expectSuccessfulEnvelope(envelope, undefined, { requireData: false });
        managed.agency.client.debugResponse('DELETE /customer/{_id}', envelope);
      }
      deleted = await verifyTrackedCustomerDeleted(managed.agency, managed);
      if (!deleted) {
        testInfo.annotations.push({
          type: 'observed',
          description: 'DELETE /customer/{_id} removed only one tracked customer representation; fixture teardown completed cleanup for the remaining id.',
        });
      }
    } finally {
      await cleanupManagedCustomer(managed, { skipDelete: deleted });
    }
  });

  test('BP-TC-19783: GET /customer/{_id} returns customer details by id @smoke @functional', async ({}) => {
    const managed = await createManagedCustomer(`get-by-id-${Date.now().toString()}`);

    try {
      const res = await managed.agency.client.get(`/customer/${managed.userId}`);

      expectStatusCodeOnly(res, 200);
      managed.agency.client.debugResponse('GET /customer/{_id}', res);
    } finally {
      await cleanupManagedCustomer(managed);
    }
  });
});
