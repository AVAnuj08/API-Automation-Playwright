import { request as pwRequest, type APIRequestContext, type APIResponse } from '@playwright/test';
import { test, expect } from '../../../../src/core/fixtures';

interface BusinessHoursEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface BusinessHourRecord {
  _id?: string;
  id?: string;
  name?: string;
}

const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';

function expectSuccessfulEnvelope(envelope: BusinessHoursEnvelope, expectedCode?: number): void {
  expect(envelope.success).toBe(true);
  if (expectedCode !== undefined) {
    expect(envelope.code).toBe(expectedCode);
  } else {
    expect(envelope.code ?? 200).toBeGreaterThanOrEqual(200);
    expect(envelope.code ?? 200).toBeLessThan(300);
  }
  expect(envelope.data).not.toBeUndefined();
}

function businessHoursBody(suffix: string): Record<string, unknown> {
  const workingDay = {
    isWorking: true,
    shiftHours: [
      {
        startTime: 540,
        endTime: 1080,
      },
    ],
  };

  const offDay = {
    isWorking: false,
    shiftHours: [
      {
        startTime: 0,
        endTime: 0,
      },
    ],
  };

  // Observed on E2: weekdays must use minute-based numeric shiftHours, and
  // ownership fields are derived from the authenticated user token.
  return {
    name: `qa-auto-business-hours-${suffix}`,
    description: `Business hours smoke ${suffix}`,
    availableAllTime: false,
    timeZone: 'UTC',
    timeZoneOffSet: 0,
    adjustedOffset: 0,
    weekdays: {
      monday: workingDay,
      tuesday: workingDay,
      wednesday: workingDay,
      thursday: workingDay,
      friday: workingDay,
      saturday: offDay,
      sunday: offDay,
    },
  };
}

function asArray(value: unknown): BusinessHourRecord[] {
  if (Array.isArray(value)) {
    return value as BusinessHourRecord[];
  }

  if (value && typeof value === 'object') {
    const data = value as Record<string, unknown>;
    if (Array.isArray(data.docs)) {
      return data.docs as BusinessHourRecord[];
    }
    if (Array.isArray(data.data)) {
      return data.data as BusinessHourRecord[];
    }
    if (Array.isArray(data.items)) {
      return data.items as BusinessHourRecord[];
    }
  }

  return [];
}

function resolveBusinessHoursId(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const data = value as Record<string, unknown>;
  return typeof data._id === 'string'
    ? data._id
    : typeof data.id === 'string'
      ? data.id
      : undefined;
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

async function deleteBusinessHoursRaw(token: string, ids: string[]): Promise<{ response: APIResponse; envelope?: BusinessHoursEnvelope }> {
  const ctx = await newRawContext();
  try {
    const response = await ctx.delete('/business-hours', {
      headers: { Authorization: `Bearer ${token}` },
      data: { ids },
    });

    if (response.status() === 204) {
      return { response };
    }

    const envelope = await parseJson<BusinessHoursEnvelope>(response);
    return { response, envelope };
  } finally {
    await ctx.dispose();
  }
}

test.describe('User Service - Business hours smoke tests', () => {
  test('BP-TC-18651: POST /business-hours creates a business hour @smoke @functional @destructive', async ({ testUser }) => {
    const ts = Date.now().toString();
    const res = await testUser.api.post('/business-hours', {
      data: businessHoursBody(ts),
    });

    testUser.api.debugResponse('POST /business-hours', res);
    expectSuccessfulEnvelope(res, 201);
    expect(resolveBusinessHoursId(res.data)).toBeTruthy();
  });

  test('BP-TC-18616: GET /business-hours returns business hours list @smoke @functional @destructive', async ({ testUser }) => {
    const ts = Date.now().toString();
    const createRes = await testUser.api.post('/business-hours', {
      data: businessHoursBody(ts),
    });
    const createdName = businessHoursBody(ts).name as string;

    testUser.api.debugResponse('POST /business-hours for list setup', createRes);
    expectSuccessfulEnvelope(createRes, 201);

    const res = await testUser.api.get('/business-hours', {
      params: { searchText: createdName },
    });

    expectSuccessfulEnvelope(res);
    testUser.api.debugResponse('GET /business-hours', res);

    const items = asArray(res.data);
    expect(items.length).toBeGreaterThan(0);
    expect(items.some((item) => item.name === createdName)).toBe(true);
  });

  test('BP-TC-18583: DELETE /business-hours removes a business hour @smoke @functional @destructive', async ({ testUser }) => {
    const ts = Date.now().toString();
    const payload = businessHoursBody(ts);
    const createRes = await testUser.api.post('/business-hours', {
      data: payload,
    });

    testUser.api.debugResponse('POST /business-hours for delete setup', createRes);
    expectSuccessfulEnvelope(createRes, 201);
    const businessHoursId = resolveBusinessHoursId(createRes.data);
    expect(businessHoursId).toBeTruthy();

    const { response, envelope } = await deleteBusinessHoursRaw(testUser.token, [businessHoursId as string]);

    expect([200, 204]).toContain(response.status());
    if (envelope) {
      expectSuccessfulEnvelope(envelope);
      testUser.api.debugResponse('DELETE /business-hours', envelope);
    }

    const listRes = await testUser.api.get('/business-hours', {
      params: { searchText: payload.name as string },
    });

    expectSuccessfulEnvelope(listRes);
    testUser.api.debugResponse('GET /business-hours after delete', listRes);
    const items = asArray(listRes.data);
    expect(items.some((item) => (item._id ?? item.id) === businessHoursId)).toBe(false);
  });
});