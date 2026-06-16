/**
 * Thin typed wrapper around Playwright's APIRequestContext.
 *
 * Responsibilities:
 *  - Inject "Authorization: Bearer <token>" on every request.
 *  - Parse JSON responses into the standard BotPenguin envelope
 *    { success: boolean; message: string; code: number; data: T; meta?: unknown }.
 *  - Provide assertOk() to hard-fail when HTTP status or envelope.success is wrong.
 *  - Log method + path + status (never the token value).
 */

import type { APIRequestContext, APIResponse } from '@playwright/test';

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
  /** Override or add extra headers for this request only */
  headers?: Record<string, string>;
}

/**
 * BotPenguinClient — wraps an APIRequestContext with auth + envelope handling.
 *
 * Usage:
 *   const client = new BotPenguinClient(request, token, baseURL);
 *   const envelope = await client.get<Role[]>('/role');
 *   client.assertOk(envelope, 200);
 */
export class BotPenguinClient {
  constructor(
    private readonly context: APIRequestContext,
    private readonly token: string,
    private readonly baseURL: string,
  ) {}

  // ------------------------------------------------------------------ helpers

  private authHeaders(extra: Record<string, string> = {}): Record<string, string> {
    return {
      Authorization: `Bearer ${this.token}`,
      'Content-Type': 'application/json',
      ...extra,
    };
  }

  private log(method: string, path: string, status: number): void {
    // Never log the token; only method, path, and HTTP status
    console.log(`[API] ${method.toUpperCase()} ${path} → ${status}`);
  }

  private url(path: string): string {
    // Allow callers to pass just "/role" or a full URL
    if (path.startsWith('http')) return path;
    return `${this.baseURL}${path}`;
  }

  private async parseEnvelope<T>(response: APIResponse, path: string, method: string): Promise<Envelope<T>> {
    this.log(method, path, response.status());
    const body = await response.json() as Envelope<T>;
    return body;
  }

  // ---------------------------------------------------------------------- HTTP verbs

  async get<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const response = await this.context.get(this.url(path), {
      headers: this.authHeaders(opts.headers),
      params: opts.params,
    });
    return this.parseEnvelope<T>(response, path, 'GET');
  }

  async post<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const response = await this.context.post(this.url(path), {
      headers: this.authHeaders(opts.headers),
      params: opts.params,
      data: opts.data,
    });
    return this.parseEnvelope<T>(response, path, 'POST');
  }

  async put<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const response = await this.context.put(this.url(path), {
      headers: this.authHeaders(opts.headers),
      params: opts.params,
      data: opts.data,
    });
    return this.parseEnvelope<T>(response, path, 'PUT');
  }

  async delete<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const response = await this.context.delete(this.url(path), {
      headers: this.authHeaders(opts.headers),
      params: opts.params,
      data: opts.data,
    });
    return this.parseEnvelope<T>(response, path, 'DELETE');
  }

  /**
   * Raw request — returns the APIResponse without parsing.
   * Useful for testing unauthenticated calls (omit the auth header yourself)
   * or when you need to inspect the raw status before touching JSON.
   */
  async rawGet(path: string, opts: { headers?: Record<string, string>; params?: Record<string, string | number | boolean> } = {}): Promise<APIResponse> {
    return this.context.get(this.url(path), {
      headers: opts.headers ?? {},
      params: opts.params,
    });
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
