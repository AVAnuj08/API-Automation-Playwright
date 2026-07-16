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

export function formatDuration(durationMs: number): string {
  if (durationMs < 1000) {
    return `${Math.round(durationMs)}ms`;
  }

  return `${(durationMs / 1000).toFixed(1)}s`;
}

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
