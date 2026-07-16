/**
 * Thin typed wrapper around Playwright's APIRequestContext.
 *
 * Responsibilities:
 *  - Inject "Authorization: Bearer <token>" on every request.
 *  - Parse JSON responses into the standard BotPenguin envelope
 *    { success: boolean; message: string; code: number; data: T; meta?: unknown }.
 *  - Provide assertOk() to hard-fail when HTTP status or envelope.success is wrong.
 *  - Log compact request metadata by default; sanitized response bodies are debug-only.
 */

import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { AuthTokenProvider } from '../auth/auth-helper';
import { logApiCall, shouldLogApiDebug } from './api-logger';
import { sanitizeForLogs } from './redaction';

/** Standard BotPenguin API response envelope */
export interface Envelope<T = unknown> {
  success: boolean;
  message: string;
  code: number;
  data: T;
  meta?: unknown;
}

export interface RequestOptions {
  /** Query string parameters */
  params?: Record<string, string | number | boolean>;
  /** Request body (will be JSON-serialised) */
  data?: unknown;
  /** Per-request timeout in milliseconds */
  timeout?: number;
  /** Override or add extra headers for this request only */
  headers?: Record<string, string>;
}

type TokenSource = string | AuthTokenProvider;

/**
 * BotPenguinClient — wraps an APIRequestContext with auth + envelope handling.
 *
 * Usage:
 *   const client = new BotPenguinClient(request, tokenOrAuthProvider, baseURL);
 *   const envelope = await client.get<Role[]>('/role');
 *   client.assertOk(envelope, 200);
 */
export class BotPenguinClient {
  constructor(
    private readonly context: APIRequestContext,
    private readonly tokenSource: TokenSource,
    private readonly baseURL: string,
  ) { }

  // ------------------------------------------------------------------ helpers

  private async authHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
    const token = await this.getToken();
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  private async getToken(): Promise<string> {
    if (typeof this.tokenSource === 'string') return this.tokenSource;
    return this.tokenSource.getAuthToken();
  }

  private canRefreshToken(): boolean {
    return typeof this.tokenSource !== 'string';
  }

  private async refreshToken(): Promise<string> {
    if (typeof this.tokenSource === 'string') return this.tokenSource;
    return this.tokenSource.refreshAuthToken();
  }

  redactForLogs<T>(value: T): T {
    return sanitizeForLogs(value);
  }

  debugResponse(label: string, value: unknown): void {
    if (!shouldLogApiDebug()) {
      return;
    }

    console.log(`[API DEBUG] ${label}`);
    console.log(JSON.stringify(this.redactForLogs(value), null, 2));
  }

  private url(path: string): string {
    // Allow callers to pass just "/role" or a full URL
    if (path.startsWith('http')) return path;
    return `${this.baseURL}${path}`;
  }

  private async parseEnvelope<T>(
    response: APIResponse,
    path: string,
    method: string,
    durationMs: number,
  ): Promise<Envelope<T>> {
    const body = await response.json() as Envelope<T>;
    logApiCall({
      method,
      path,
      status: response.status(),
      code: body.code,
      success: body.success,
      durationMs,
    });
    this.debugResponse(`${method.toUpperCase()} ${path} response:`, body);
    return body;
  }

  private async sendWithAuth(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    opts: RequestOptions,
  ): Promise<APIResponse> {
    const requestOptions = {
      headers: await this.authHeaders(opts.headers),
      params: opts.params,
      data: opts.data,
      timeout: opts.timeout,
    };

    let response = await this.send(method, path, requestOptions);
    if (response.status() !== 401 || !this.canRefreshToken()) {
      return response;
    }

    console.warn(`[AUTH] ${method} ${path} returned 401; refreshing auth token and retrying once.`);
    await this.refreshToken();

    response = await this.send(method, path, {
      ...requestOptions,
      headers: await this.authHeaders(opts.headers),
    });

    return response;
  }

  private async send(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    opts: {
      headers: Record<string, string>;
      params?: Record<string, string | number | boolean>;
      data?: unknown;
      timeout?: number;
    },
  ): Promise<APIResponse> {
    const url = this.url(path);
    switch (method) {
      case 'GET':
        return this.context.get(url, { headers: opts.headers, params: opts.params, timeout: opts.timeout });
      case 'POST':
        return this.context.post(url, { headers: opts.headers, params: opts.params, data: opts.data, timeout: opts.timeout });
      case 'PUT':
        return this.context.put(url, { headers: opts.headers, params: opts.params, data: opts.data, timeout: opts.timeout });
      case 'DELETE':
        return this.context.delete(url, { headers: opts.headers, params: opts.params, data: opts.data, timeout: opts.timeout });
    }
  }

  // ---------------------------------------------------------------------- HTTP verbs

  async get<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const startedAt = Date.now();
    const response = await this.sendWithAuth('GET', path, opts);
    return this.parseEnvelope<T>(response, path, 'GET', Date.now() - startedAt);
  }

  async post<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const startedAt = Date.now();
    const response = await this.sendWithAuth('POST', path, opts);
    return this.parseEnvelope<T>(response, path, 'POST', Date.now() - startedAt);
  }

  async put<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const startedAt = Date.now();
    const response = await this.sendWithAuth('PUT', path, opts);
    return this.parseEnvelope<T>(response, path, 'PUT', Date.now() - startedAt);
  }

  async delete<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const startedAt = Date.now();
    const response = await this.sendWithAuth('DELETE', path, opts);
    return this.parseEnvelope<T>(response, path, 'DELETE', Date.now() - startedAt);
  }

  /**
   * Raw request — returns the APIResponse without parsing.
   * Useful for testing unauthenticated calls (omit the auth header yourself)
   * or when you need to inspect the raw status before touching JSON.
   */
  async rawGet(path: string, opts: { headers?: Record<string, string>; params?: Record<string, string | number | boolean> } = {}): Promise<APIResponse> {
    const startedAt = Date.now();
    const response = await this.context.get(this.url(path), {
      headers: opts.headers ?? {},
      params: opts.params,
    });
    logApiCall({
      method: 'GET',
      path,
      status: response.status(),
      durationMs: Date.now() - startedAt,
    });
    return response;
  }

  // ---------------------------------------------------------------------- assertions

  /**
   * assertOk — throws (fails the test) if:
   *   1. The HTTP status does not match expectedStatus (default 200), OR
   *   2. envelope.success !== true.
   *
   * Includes a short diagnostic message when assertions fail.
   */
  assertOk<T>(envelope: Envelope<T>, expectedStatus = 200): void {
    // We check envelope.success and code rather than HTTP status here because
    // Playwright's APIRequestContext has already consumed the response.
    // Use rawGet + expect(response.status()) when you need the raw HTTP status.
    if (!envelope.success) {
      throw new Error(
        `API returned success=false. message="${envelope.message}" code=${envelope.code}`
      );
    }
    if (envelope.code !== expectedStatus) {
      throw new Error(
        `Expected code ${expectedStatus} but got ${envelope.code}. message="${envelope.message}"`
      );
    }
  }
}
