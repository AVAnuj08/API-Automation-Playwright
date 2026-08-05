export const CHANGE_PASSWORD_PATH = '/auth/change-password';

export interface ChangePasswordPayload {
  oldPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface ChangePasswordEnvelope<T = unknown> {
  success?: boolean;
  message?: string;
  code?: number;
  data?: T;
  meta?: unknown;
}

export interface PutLikeClient {
  put(path: string, opts?: { data?: unknown }): Promise<ChangePasswordEnvelope>;
}

/**
 * - Author: Anuj
 * - Date: 03 July 2026
 *
 * - Summary: Build the request body for the change-password endpoint.
 *
 * - Description:
 * - This helper keeps the oldPassword, newPassword, and confirmPassword field names
 * - consistent across change-password tests and related setup utilities.
 *
 * - Usage:
 * - Use in tests before calling changePassword.
 * - Pass deliberate mismatches when negative validation coverage is required.
 */
export function changePasswordBody(
  oldPassword: string,
  newPassword: string,
  confirmPassword: string,
): ChangePasswordPayload {
  return {
    oldPassword,
    newPassword,
    confirmPassword,
  };
}

/**
 * - Author: Anuj
 * - Date: 03 July 2026
 *
 * - Summary: Send a change-password request through a PUT-compatible API client.
 *
 * - Description:
 * - This helper centralizes the route path and request-body wrapping for
 * - /auth/change-password so tests do not duplicate endpoint strings.
 *
 * - Usage:
 * - Use with BotPenguinClient or any test double that implements PutLikeClient.
 * - Keep state-file updates separate so failed password changes do not corrupt state.
 */
export async function changePassword(
  client: PutLikeClient,
  payload: ChangePasswordPayload,
): Promise<ChangePasswordEnvelope> {
  return client.put(CHANGE_PASSWORD_PATH, {
    data: payload,
  });
}
