import { test, expect } from '@playwright/test';
import type { Envelope } from '../../../src/core/client';
import {
  areAllCustomerLookupsDeleted,
  isCustomerLookupDeleted,
  resolveCustomerCleanupIds,
  validateCreatedCustomerEnvelope,
} from '../../../src/core/fixtures';

function buildCreateEnvelope(overrides: Partial<Envelope<Record<string, unknown>>> = {}): Envelope<Record<string, unknown>> {
  return {
    success: true,
    message: '',
    code: 201,
    meta: '',
    data: {
      status: 'ACTIVE',
      type: 'CUSTOMER',
      description: '',
      _id: '6a4c9058e7b5caac6f9bc1b6',
      _parent: '6a4c9057e7b5ca76739bc1b4',
      username: 'qa-auto-fixture@relinns.com',
      role: '5fa913b09f70684af004db13',
      createdAt: '2026-07-07T05:36:24.020Z',
      updatedAt: '2026-07-07T05:36:24.020Z',
      __v: 0,
      onboard: true,
    },
    ...overrides,
  };
}

test.describe('Fixture cleanup helpers', () => {
  test('validateCreatedCustomerEnvelope returns the canonical customer id from POST /customer', () => {
    const record = validateCreatedCustomerEnvelope(buildCreateEnvelope(), 'qa-auto-fixture@relinns.com');

    expect(record._id).toBe('6a4c9058e7b5caac6f9bc1b6');
    expect(record._parent).toBe('6a4c9057e7b5ca76739bc1b4');
    expect(record.username).toBe('qa-auto-fixture@relinns.com');
    expect(record.status).toBe('ACTIVE');
    expect(record.type).toBe('CUSTOMER');
  });

  test('validateCreatedCustomerEnvelope throws when required create fields drift', () => {
    const envelope = buildCreateEnvelope({
      data: {
        status: 'ACTIVE',
        type: 'CUSTOMER',
        _parent: '6a4c9057e7b5ca76739bc1b4',
        username: 'qa-auto-fixture@relinns.com',
      },
    });

    expect(() => validateCreatedCustomerEnvelope(envelope, 'qa-auto-fixture@relinns.com')).toThrow(/data\._id/);
  });

  test('isCustomerLookupDeleted treats 404 status as deleted', () => {
    expect(isCustomerLookupDeleted(404)).toBe(true);
  });

  test('isCustomerLookupDeleted treats envelope code 404 as deleted even when HTTP status drifts', () => {
    expect(isCustomerLookupDeleted(200, {
      success: false,
      message: 'Customer not found',
      code: 404,
      data: null,
      meta: '',
    })).toBe(true);
  });

  test('isCustomerLookupDeleted treats "no customer found" lookup responses as deleted', () => {
    expect(isCustomerLookupDeleted(400, {
      success: false,
      message: 'no customer found',
      code: 400,
      data: null,
      meta: '',
    })).toBe(true);
  });

  test('isCustomerLookupDeleted treats a success payload with status DELETED as deleted', () => {
    expect(isCustomerLookupDeleted(200, {
      success: true,
      message: '',
      code: 200,
      data: { status: 'DELETED' },
      meta: '',
    })).toBe(true);
  });

  test('isCustomerLookupDeleted treats a 200 lookup with matching customer data as still present', () => {
    expect(isCustomerLookupDeleted(200, buildCreateEnvelope())).toBe(false);
  });

  test('resolveCustomerCleanupIds includes both create and login ids when they differ', () => {
    expect(resolveCustomerCleanupIds('create-id-123', 'login-id-456')).toEqual([
      'create-id-123',
      'login-id-456',
    ]);
  });

  test('resolveCustomerCleanupIds de-duplicates repeated ids', () => {
    expect(resolveCustomerCleanupIds('same-id-123', 'same-id-123')).toEqual(['same-id-123']);
  });

  test('areAllCustomerLookupsDeleted returns true only when every tracked lookup is deleted', () => {
    expect(areAllCustomerLookupsDeleted([
      {
        status: 200,
        envelope: {
          success: true,
          message: '',
          code: 200,
          data: { status: 'DELETED' },
          meta: '',
        },
      },
      {
        status: 400,
        envelope: {
          success: false,
          message: 'no customer found',
          code: 400,
          data: null,
          meta: '',
        },
      },
    ])).toBe(true);
  });

  test('areAllCustomerLookupsDeleted returns false when any tracked lookup is still active', () => {
    expect(areAllCustomerLookupsDeleted([
      {
        status: 400,
        envelope: {
          success: false,
          message: 'no customer found',
          code: 400,
          data: null,
          meta: '',
        },
      },
      {
        status: 200,
        envelope: buildCreateEnvelope(),
      },
    ])).toBe(false);
  });
});
