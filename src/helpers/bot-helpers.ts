/**
 * Shared bot-builder test helpers.
 *
 * The POST /bots contract is NOT accurately described by the OpenAPI spec.
 * The server runs Mongoose validation requiring a nested configuration block;
 * the spec marks no fields required. This helper encodes the VERIFIED working
 * body (discovered live on E2, 2026-06-11) so every bot-builder spec creates
 * bots the same correct way instead of re-discovering it.
 *
 * Verified working minimal body → HTTP 201:
 *   { name, type:"website",
 *     configuration:{ alertSettings:{ email:{emails:[...],enabled:true}, enabled:true } } }
 */
import type { BotPenguinClient, Envelope } from '../core/client';

export interface CreatedBot {
  botId: string;
  name: string;
}

/** Build the verified-working POST /bots request body. */
export function botCreateBody(name: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name,
    type: 'website',
    configuration: {
      alertSettings: {
        email: { emails: ['qa@relinns.com'], enabled: true },
        enabled: true,
      },
    },
    ...overrides,
  };
}

/**
 * Create a bot with the given client and return its id.
 * Throws with the server message if creation fails, so callers can
 * test.skip(...) with an accurate reason instead of silently failing.
 */
export async function createBot(client: BotPenguinClient, name: string, overrides: Record<string, unknown> = {}): Promise<CreatedBot> {
  const res = await client.post<Record<string, unknown>>('/bots', { data: botCreateBody(name, overrides), timeout: 20000 });
  const id = (res.data as Record<string, unknown> | undefined)?._id as string | undefined;
  if (!((res.code === 200 || res.code === 201) && id)) {
    throw new Error(`createBot failed: code=${res.code} msg="${(res.message || '').slice(0, 200)}"`);
  }
  return { botId: id, name };
}

/** Delete a bot. DELETE /bots/{id} requires rating/reason/description query params on E2. */
export async function deleteBot(client: BotPenguinClient, botId: string): Promise<Envelope<unknown>> {
  return client.delete(`/bots/${botId}`, { params: { rating: '5', reason: 'qa-teardown', description: 'qa-teardown' } });
}
