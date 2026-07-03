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

export async function changePassword(
  client: PutLikeClient,
  payload: ChangePasswordPayload,
): Promise<ChangePasswordEnvelope> {
  return client.put(CHANGE_PASSWORD_PATH, {
    data: payload,
  });
}
