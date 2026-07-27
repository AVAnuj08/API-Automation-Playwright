/**
 * - Author: Anuj
 * - Date: 02 July 2026
 *
 * - Summary: Shared bot-builder service helper contracts.
 *
 * - Description:
 * - This module stores the verified E2 create/delete behavior for bot-builder tests.
 * - The live POST /bots contract requires a nested configuration block even though
 * - the OpenAPI documentation does not mark those fields as required.
 *
 * - Usage:
 * - Use botCreateBody for any test that needs the known-working bot payload.
 * - Use createBot and deleteBot to keep setup and teardown consistent across specs.
 * - Keep spec-drift notes in tests when asserting documented versus live behavior.
 */
import type { BotPenguinClient, Envelope } from '../core/client';

export interface CreatedBot {
  botId: string;
  name: string;
}

/**
 * - Author: Anuj
 * - Date: 02 July 2026
 *
 * - Summary: Build the verified-working POST /bots request body.
 *
 * - Description:
 * - This helper returns the minimal live-working bot payload, including website type
 * - and alertSettings configuration required by server-side validation.
 *
 * - Usage:
 * - Use for bot creation in smoke and functional tests.
 * - Pass overrides to exercise validation drift or alternate fields deliberately.
 */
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
 * - Author: Anuj
 * - Date: 02 July 2026
 *
 * - Summary: Create a bot and return the created bot id.
 *
 * - Description:
 * - This helper posts the verified bot payload and accepts the live success codes
 * - observed on E2. It throws with the server message when setup cannot create a bot.
 *
 * - Usage:
 * - Use before tests that need an existing bot resource.
 * - Pair with deleteBot in finally blocks to avoid leaving shared-environment data.
 */
export async function createBot(client: BotPenguinClient, name: string, overrides: Record<string, unknown> = {}): Promise<CreatedBot> {
  const res = await client.post<Record<string, unknown>>('/bots', { data: botCreateBody(name, overrides), timeout: 20000 });
  const id = (res.data as Record<string, unknown> | undefined)?._id as string | undefined;
  if (!((res.code === 200 || res.code === 201) && id)) {
    throw new Error(`createBot failed: code=${res.code} msg="${(res.message || '').slice(0, 200)}"`);
  }
  return { botId: id, name };
}

/**
 * - Author: Anuj
 * - Date: 02 July 2026
 *
 * - Summary: Delete a bot using the live E2 teardown contract.
 *
 * - Description:
 * - The live DELETE /bots/{id} route requires rating, reason, and description query
 * - parameters. This helper supplies those values consistently for cleanup.
 *
 * - Usage:
 * - Use in finally blocks after createBot.
 * - Return the envelope to allow tests to log observed cleanup behavior when needed.
 */
export async function deleteBot(client: BotPenguinClient, botId: string): Promise<Envelope<unknown>> {
  return client.delete(`/bots/${botId}`, { params: { rating: '5', reason: 'qa-teardown', description: 'qa-teardown' } });
}
