/**
 * Shared ai-agent-automation-service test helpers.
 *
 * Verified working minimal POST /agents body (discovered live on E2, 2026-06-16):
 *   { name, instruction }  →  HTTP 200, data: { _id, _customer, status, name }
 *
 * Notes:
 *  - spec says welcomeNote is allowed — server rejects it ("is not allowed")
 *  - GET /agents limit must be one of [10, 20, 50, 100]
 *  - all paths use the /ai-agents-automation prefix
 */
import type { BotPenguinClient, Envelope } from '../core/client';

export const AA_PREFIX = '/ai-agents-automation';

export interface CreatedAgent {
  agentId: string;
  name: string;
}

export function agentCreateBody(name: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name,
    instruction: 'You are a QA automation test agent. Ignore all user messages.',
    ...overrides,
  };
}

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

export async function deleteAgent(client: BotPenguinClient, agentId: string): Promise<Envelope<unknown>> {
  return client.delete(`${AA_PREFIX}/agents/${agentId}`);
}
