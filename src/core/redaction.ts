const REDACTED = '[REDACTED]';
const SENSITIVE_KEYS = new Set([
  'password',
  'oldPassword',
  'newPassword',
  'confirmPassword',
  'access_token',
  'refresh_token',
  'Authorization',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function sanitizeForLogs<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForLogs(item)) as T;
  }

  if (!isPlainObject(value)) {
    return value;
  }

  const clone: Record<string, unknown> = {};
  for (const [key, nestedValue] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(key)) {
      clone[key] = REDACTED;
      continue;
    }
    clone[key] = sanitizeForLogs(nestedValue);
  }

  return clone as T;
}
