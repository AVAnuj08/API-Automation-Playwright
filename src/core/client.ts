import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { AuthTokenProvider } from '../auth/auth-helper';
import { logApiCall, logApiFailure, shouldLogApiDebug } from './api-logger';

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

function isFailureEnvelope(status: number, body: Envelope<unknown>): boolean {
  return status >= 400 || body.success === false || body.code >= 400;
}

/**
 * - Author: Anuj
 * - Date: 27 July 2026
 *
 * - Summary: Authenticated API client wrapper for BotPenguin Playwright API tests.
 *
 * - Description:
 * - This class wraps Playwright's APIRequestContext with BotPenguin-specific behavior.
 * - It injects bearer authentication, builds URLs from the configured base URL, parses
 * - standard response envelopes, logs compact request metadata, and retries once after
 * - refreshing the token when an AuthTokenProvider receives a 401 response.
 *
 * - Usage:
 * - Use this client for normal authenticated API calls in tests and helpers.
 * - Prefer rawGet only for unauthenticated probes or cases that need raw HTTP status.
 * - Use assertOk when a test requires both success=true and an expected envelope code.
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

  /**
   * - Author: Anuj
   * - Date: 27 July 2026
   *
   * - Summary: Print full API response bodies only when debug logging is enabled.
   *
   * - Description:
   * - This method keeps normal test output concise by honoring API_LOG_LEVEL.
   * - It avoids dumping response payloads during regular CI runs while still allowing
   * - detailed local debugging when API_LOG_LEVEL=debug is configured.
   *
   * - Usage:
   * - Called internally after envelope parsing.
   * - Can be used from helpers when a focused debug payload is needed.
   */
  debugResponse(label: string, value: unknown): void {
    if (!shouldLogApiDebug()) {
      return;
    }

    console.log(`[API DEBUG] ${label}`);
    console.log(JSON.stringify(value, null, 2));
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
    if (isFailureEnvelope(response.status(), body)) {
      logApiFailure({
        path,
        response: body,
      });
    }
    this.debugResponse(`${method.toUpperCase()} ${path} response:`, body);
    return body;
  }

  /**
   * - Author: Anuj
   * - Date: 27 July 2026
   *
   * - Summary: Send an authenticated request with one token-refresh retry.
   *
   * - Description:
   * - This method centralizes the framework's authentication retry behavior.
   * - If the response is 401 and the token source supports refresh, it refreshes the
   * - token and retries the same request once with updated Authorization headers.
   *
   * - Usage:
   * - Used internally by get, post, put, and delete.
   * - Keeps individual tests from duplicating token-refresh logic.
   */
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

  /**
   * - Author: Anuj
   * - Date: 27 July 2026
   *
   * - Summary: Execute an authenticated GET request and return a parsed envelope.
   *
   * - Description:
   * - This method sends a GET request through the shared auth and logging pipeline.
   * - It expects the API to return JSON in the BotPenguin envelope shape.
   *
   * - Usage:
   * - Use for read endpoints and list endpoints in API tests.
   * - Pass params through RequestOptions when query strings are required.
   */
  async get<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const startedAt = Date.now();
    const response = await this.sendWithAuth('GET', path, opts);
    return this.parseEnvelope<T>(response, path, 'GET', Date.now() - startedAt);
  }

  /**
   * - Author: Anuj
   * - Date: 27 July 2026
   *
   * - Summary: Execute an authenticated POST request and return a parsed envelope.
   *
   * - Description:
   * - This method sends JSON request bodies through the shared auth and logging pipeline.
   * - It is the standard entrypoint for create actions and POST-based search/list APIs.
   *
   * - Usage:
   * - Use for API creation flows with disposable users or service-specific helpers.
   * - Keep destructive POST calls away from the shared read-only api fixture.
   */
  async post<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const startedAt = Date.now();
    const response = await this.sendWithAuth('POST', path, opts);
    return this.parseEnvelope<T>(response, path, 'POST', Date.now() - startedAt);
  }

  /**
   * - Author: Anuj
   * - Date: 27 July 2026
   *
   * - Summary: Execute an authenticated PUT request and return a parsed envelope.
   *
   * - Description:
   * - This method sends update payloads through the shared auth and logging pipeline.
   * - It preserves the same envelope parsing behavior used by the other HTTP verbs.
   *
   * - Usage:
   * - Use for update flows that mutate disposable resources or controlled test data.
   * - Record observed/spec-drift annotations in tests when live update behavior differs.
   */
  async put<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const startedAt = Date.now();
    const response = await this.sendWithAuth('PUT', path, opts);
    return this.parseEnvelope<T>(response, path, 'PUT', Date.now() - startedAt);
  }

  /**
   * - Author: Anuj
   * - Date: 27 July 2026
   *
   * - Summary: Execute an authenticated DELETE request and return a parsed envelope.
   *
   * - Description:
   * - This method sends cleanup and delete requests through the shared auth pipeline.
   * - It is commonly used by service helpers and fixture teardown routines.
   *
   * - Usage:
   * - Use in finally blocks or helper teardown functions for created resources.
   * - Verify victim impact before labeling delete behavior as a security finding.
   */
  async delete<T = unknown>(path: string, opts: RequestOptions = {}): Promise<Envelope<T>> {
    const startedAt = Date.now();
    const response = await this.sendWithAuth('DELETE', path, opts);
    return this.parseEnvelope<T>(response, path, 'DELETE', Date.now() - startedAt);
  }

  /**
   * - Author: Anuj
   * - Date: 27 July 2026
   *
   * - Summary: Execute a raw GET request without automatic envelope parsing.
   *
   * - Description:
   * - This method returns Playwright's APIResponse directly so tests can inspect
   * - HTTP status, headers, or non-envelope response bodies before JSON parsing.
   *
   * - Usage:
   * - Use for no-token checks, malformed-token probes, and raw status assertions.
   * - Pass custom headers explicitly because no default auth header is added here.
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
   * - Author: Anuj
   * - Date: 27 July 2026
   *
   * - Summary: Fail fast when a parsed envelope is not a successful response.
   *
   * - Description:
   * - This method validates envelope.success and the BotPenguin envelope code.
   * - It intentionally checks the parsed envelope instead of raw HTTP status because
   * - the APIRequestContext response has already been consumed by the client method.
   *
   * - Usage:
   * - Use for happy-path tests where success=true and a specific code are required.
   * - Use rawGet plus Playwright expect when the test needs raw HTTP status.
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
