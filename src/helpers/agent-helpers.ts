/**
 * - Author: Anuj
 * - Date: 02 July 2026
 *
 * - Summary: Shared AI-agent automation service helper contracts.
 *
 * - Description:
 * - This module stores the verified E2 request contract for AI agent creation and
 * - teardown. The live POST /agents endpoint accepts a minimal body with name and
 * - instruction, while some documented fields such as welcomeNote are rejected.
 *
 * - Usage:
 * - Use AA_PREFIX for ai-agents-automation routes.
 * - Use createAgent and deleteAgent in tests that need disposable AI agents.
 * - Prefer agentCreateBody instead of rebuilding the live contract in each spec.
 */
import type { BotPenguinClient, Envelope } from '../core/client';

export const AA_PREFIX = '/ai-agents-automation';

export interface CreatedAgent {
  agentId: string;
  name: string;
}

/**
 * - Author: Anuj
 * - Date: 02 July 2026
 *
 * - Summary: Build the verified POST /agents request body.
 *
 * - Description:
 * - This helper encodes the live-working AI agent creation payload discovered on E2.
 * - Overrides allow tests to add or replace fields for focused validation coverage.
 *
 * - Usage:
 * - Use for happy-path creation and negative payload variations.
 * - Keep the default instruction stable so generated agents are clearly test-owned.
 */
export function agentCreateBody(name: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name,
    instruction: 'You are a QA automation test agent. Ignore all user messages.',
    ...overrides,
  };
}

/**
 * - Author: Anuj
 * - Date: 02 July 2026
 *
 * - Summary: Create a disposable AI agent and return its id.
 *
 * - Description:
 * - This helper posts the verified creation body, validates that the API returned
 * - success and an _id, and throws a concise setup error when creation fails.
 *
 * - Usage:
 * - Use in tests that need an existing AI agent before exercising read/update/delete.
 * - Delete created agents in finally blocks with deleteAgent.
 */
export async function createAgent(client: BotPenguinClient, name: string, overrides: Record<string, unknown> = {}): Promise<CreatedAgent> {
  const res = await client.post<Record<string, unknown>>(`${AA_PREFIX}/agents`, {
    data: agentCreateBody(name, overrides),
  });
  const id = (res.data as Record<string, unknown> | undefined)?._id as string | undefined;
  if (!(res.success && id)) {
    throw new Error(`createAgent failed: code=${res.code} msg="${(res.message || '').slice(0, 200)}"`);
  }
  return { agentId: id, name };
}

/**
 * - Author: Anuj
 * - Date: 02 July 2026
 *
 * - Summary: Delete an AI agent by id.
 *
 * - Description:
 * - This helper centralizes the delete route for AI-agent teardown and returns the
 * - service envelope so tests can assert or log observed cleanup behavior.
 *
 * - Usage:
 * - Call from finally blocks after createAgent.
 * - Keep cleanup best-effort when setup failed before an id was created.
 */
export async function deleteAgent(client: BotPenguinClient, agentId: string): Promise<Envelope<unknown>> {
  return client.delete(`${AA_PREFIX}/agents/${agentId}`);
}
