export type ApiLogLevel = 'silent' | 'summary' | 'debug';

export interface ApiCallLog {
  kind?: 'API' | 'AUTH';
  method: string;
  path: string;
  status: number;
  code?: number;
  success?: boolean;
  durationMs: number;
}

export interface ApiFailureLog {
  path: string;
  response: unknown;
}

const SENSITIVE_FIELD_PATTERN = /(authorization|cookie|password|secret|token|otp|api[-_]?key)/i;

/**
 * - Author: Anuj
 * - Date: 15 July 2026
 *
 * - Summary: Resolve the configured API log level for test output.
 *
 * - Description:
 * - This function reads API_LOG_LEVEL and normalizes it to silent, summary, or debug.
 * - Invalid or missing values fall back to summary so CI output remains useful.
 *
 * - Usage:
 * - Used by logging helpers before printing API or auth request metadata.
 * - Set API_LOG_LEVEL=debug locally when full response diagnostics are needed.
 */
export function resolveApiLogLevel(): ApiLogLevel {
  const value = process.env.API_LOG_LEVEL?.trim().toLowerCase();

  if (value === 'silent' || value === 'summary' || value === 'debug') {
    return value;
  }

  return 'summary';
}

export function shouldLogApiSummary(): boolean {
  return resolveApiLogLevel() !== 'silent';
}

export function shouldLogApiDebug(): boolean {
  return resolveApiLogLevel() === 'debug';
}

/**
 * - Author: Anuj
 * - Date: 15 July 2026
 *
 * - Summary: Format request or test durations for readable terminal output.
 *
 * - Description:
 * - This helper prints sub-second durations in milliseconds and longer durations in
 * - seconds with one decimal place.
 *
 * - Usage:
 * - Used by API logging and the custom Playwright reporter.
 * - Keep output compact because it appears frequently in CI logs.
 */
export function formatDuration(durationMs: number): string {
  if (durationMs < 1000) {
    return `${Math.round(durationMs)}ms`;
  }

  return `${(durationMs / 1000).toFixed(1)}s`;
}

function redactSensitiveFields(value: unknown, seen = new WeakSet<object>()): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveFields(item, seen));
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  if (seen.has(value)) {
    return '[Circular]';
  }

  seen.add(value);

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [
      key,
      SENSITIVE_FIELD_PATTERN.test(key) ? '[REDACTED]' : redactSensitiveFields(item, seen),
    ])
  );
}

function formatFailureResponse(response: unknown): string {
  const redactedResponse = redactSensitiveFields(response);

  if (typeof redactedResponse === 'string') {
    return redactedResponse;
  }

  return JSON.stringify(redactedResponse);
}

/**
 * - Author: Anuj
 * - Date: 15 July 2026
 *
 * - Summary: Print safe API/auth request metadata.
 *
 * - Description:
 * - This function logs method, path, HTTP status, envelope code, success flag, and
 * - duration without printing bearer tokens, passwords, or request bodies.
 *
 * - Usage:
 * - Called from BotPenguinClient and AuthHelper after API calls complete.
 * - Use for framework-level request visibility while preserving credential safety.
 */
export function logApiCall(log: ApiCallLog): void {
  if (!shouldLogApiSummary()) {
    return;
  }

  const kind = log.kind ?? 'API';
  const details = [
    `HTTP ${log.status}`,
    typeof log.code === 'number' ? `code=${log.code}` : undefined,
    typeof log.success === 'boolean' ? `success=${String(log.success)}` : undefined,
    formatDuration(log.durationMs),
  ].filter((value): value is string => Boolean(value));

  console.log(`[${kind}] ${log.method.toUpperCase()} ${log.path} -> ${details.join(' | ')}`);
}

/**
 * - Author: Anuj
 * - Date: 04 August 2026
 *
 * - Summary: Print the failed API response body in a compact terminal line.
 *
 * - Description:
 * - This function logs the actual response envelope for failed API calls so local
 * - terminal runs and CI pipelines show the service error beside the endpoint.
 * - Obvious secret-shaped fields are redacted before printing.
 *
 * - Usage:
 * - Called from BotPenguinClient after envelope parsing detects HTTP, code, or
 * - success=false failure signals.
 */
export function logApiFailure(log: ApiFailureLog): void {
  if (!shouldLogApiSummary()) {
    return;
  }

  console.log(`[FAIL] : API Endpoint : ${log.path} | Error Message : ${formatFailureResponse(log.response)}`);
}
