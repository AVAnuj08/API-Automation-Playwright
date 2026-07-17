/**
 * Scope: AI agents automation smoke coverage for template list/create/delete APIs.
 * Spec source:
 * - docs/test-cases/ai-agent-automation-service_test_cases.md
 *   - BP-TC-00378 (DELETE /templates)
 *   - BP-TC-00411 (GET /templates)
 *   - BP-TC-00446 (POST /templates)
 *   - BP-TC-00514 (GET /templates/list)
 *
 * Notes:
 * - Customer-token routes use the shared read-only API fixture.
 * - Agency-token routes use AuthHelper.fromAgencyEnv; no checked-in agency token is required.
 * - Mutating cases create uniquely named templates and delete the created template id.
 */

import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { BotPenguinClient } from '../../../../src/core/client';
import type { Envelope } from '../../../../src/core/client';
import { test, expect } from '../../../../src/core/fixtures';
import { AA_PREFIX } from '../../../../src/helpers/agent-helpers';

const BASE_URL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const TEMPLATE_CUSTOMER_ID = '69ea1b1a2e9543624c12acda';
const TEMPLATE_AGENT_ID = '6a59be8c9ad0fb6ee0e24499';
const TEMPLATE_ICON_URL = 'https://common-internal.s3.ap-south-1.amazonaws.com/uploads/1784274457774_bplogo.png';

interface AgencySession {
  ctx: APIRequestContext;
  client: BotPenguinClient;
}

function makeTemplateName(prefix: string): string {
  return `qa-auto-${prefix}-${Date.now()}`;
}

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function expectHealthyEnvelope(envelope: Envelope<unknown>): void {
  expect(typeof envelope.success).toBe('boolean');
  if (typeof envelope.code === 'number') {
    expect(envelope.code).not.toBeGreaterThanOrEqual(500);
  }
  if (typeof envelope.message !== 'undefined') {
    expect(typeof envelope.message).toBe('string');
  }
  expectNoSensitiveFields(envelope);
}

function templateBody(name: string): Record<string, unknown> {
  return {
    name,
    description: 'You have to respond to the user queries.',
    category: 'Customer Support',
    icon: TEMPLATE_ICON_URL,
    _customer: TEMPLATE_CUSTOMER_ID,
    _agent: TEMPLATE_AGENT_ID,
    tags: ['Instagram'],
    features: ['User queries', 'Help'],
  };
}

function extractTemplateId(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const directId = record._id;
  if (typeof directId === 'string' && directId.length > 0) {
    return directId;
  }

  for (const key of ['template', 'data', 'result', 'item']) {
    const nestedId = extractTemplateId(record[key]);
    if (nestedId) {
      return nestedId;
    }
  }

  return undefined;
}

async function createAgencySession(): Promise<AgencySession> {
  const ctx = await pwRequest.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: {
      accept: 'application/json',
      'Content-Type': 'application/json',
    },
  });
  const authSource = AuthHelper.fromAgencyEnv(ctx, BASE_URL);

  return {
    ctx,
    client: new BotPenguinClient(ctx, authSource, BASE_URL),
  };
}

async function createTemplate(client: BotPenguinClient, name: string): Promise<string> {
  const res = await client.post<Record<string, unknown>>(`${AA_PREFIX}/templates`, {
    data: templateBody(name),
  });
  const templateId = extractTemplateId(res.data);
  if (!(res.success && templateId)) {
    throw new Error(`createTemplate failed: code=${String(res.code)} msg="${String(res.message ?? '').slice(0, 200)}"`);
  }

  return templateId;
}

async function deleteTemplate(client: BotPenguinClient, templateId: string): Promise<Envelope<unknown>> {
  return client.delete(`${AA_PREFIX}/templates`, {
    params: { templateIds: templateId },
  });
}

async function cleanupTemplate(
  client: BotPenguinClient,
  templateId: string | undefined,
  testInfo: { annotations: Array<{ type: string; description?: string }> },
): Promise<void> {
  if (!templateId) {
    return;
  }

  try {
    await deleteTemplate(client, templateId);
  } catch (error) {
    testInfo.annotations.push({
      type: 'observed',
      description: `Best-effort cleanup for AI template ${templateId} failed on July 17, 2026: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

test.describe('AI Agents Automation smoke - templates APIs', () => {
  test('BP-TC-00514: GET /ai-agents-automation/templates/list returns public templates for a customer token @smoke @functional', async ({ api }) => {
    const res = await api.get<Record<string, unknown>>(`${AA_PREFIX}/templates/list`, {
      params: {
        page: 1,
        limit: 50,
      },
    });
    api.debugResponse(`GET ${AA_PREFIX}/templates/list?page=1&limit=50 response`, res);

    expectHealthyEnvelope(res);
    expect(res.success).toBe(true);
    expect(res.data).not.toBeUndefined();
  });

  test('BP-TC-00411: GET /ai-agents-automation/templates returns agency templates for an agency token @smoke @functional', async ({}) => {
    const agency = await createAgencySession();

    try {
      const res = await agency.client.get<Record<string, unknown>>(`${AA_PREFIX}/templates`);
      agency.client.debugResponse(`GET ${AA_PREFIX}/templates response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      expect(res.data).not.toBeUndefined();
    } finally {
      await agency.ctx.dispose();
    }
  });

  test('BP-TC-00446: POST /ai-agents-automation/templates creates a template and cleanup deletes it @smoke @functional @destructive', async ({}, testInfo) => {
    const agency = await createAgencySession();
    const name = makeTemplateName('template-create');
    let templateId: string | undefined;

    try {
      const res = await agency.client.post<Record<string, unknown>>(`${AA_PREFIX}/templates`, {
        data: templateBody(name),
      });
      agency.client.debugResponse(`POST ${AA_PREFIX}/templates response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      expect(res.data).not.toBeUndefined();

      templateId = extractTemplateId(res.data);
      expect(templateId).toBeTruthy();
      expect(JSON.stringify(res.data)).toContain(name);
    } finally {
      await cleanupTemplate(agency.client, templateId, testInfo);
      await agency.ctx.dispose();
    }
  });

  test('BP-TC-00378: DELETE /ai-agents-automation/templates removes a created template @smoke @functional @destructive', async ({}, testInfo) => {
    const agency = await createAgencySession();
    let templateId: string | undefined;

    try {
      templateId = await createTemplate(agency.client, makeTemplateName('template-delete'));

      const res = await deleteTemplate(agency.client, templateId);
      agency.client.debugResponse(`DELETE ${AA_PREFIX}/templates?templateIds=${templateId} response`, res);

      expectHealthyEnvelope(res);
      expect(res.success).toBe(true);
      templateId = undefined;
    } finally {
      await cleanupTemplate(agency.client, templateId, testInfo);
      await agency.ctx.dispose();
    }
  });
});
