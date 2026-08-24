import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { AuthTokenProvider } from '../auth/auth-helper';
import { logApiCall, logApiFailure, shouldLogApiDebug } from './api-logger';

export interface Envelope<T = unknown> {
  success?: boolean;
  message?: string;
  code?: number;
  data?: T;
  meta?: unknown;
}

export interface RequestOptions {
  params?: Record<string, string | number | boolean>;
  data?: unknown;
  timeout?: number;
  headers?: Record<string, string>;
}

type TokenSource = string | AuthTokenProvider;

function isFailureResponse(status: number, body: unknown): boolean {
  if (status >= 400) {
    return true;
  }

  if (!body || typeof body !== 'object') {
    return false;
  }

  const envelope = body as Envelope<unknown>;
  return envelope.success === false || (typeof envelope.code === 'number' && envelope.code >= 400);
}

export class ApiClient {
  constructor(
    private readonly context: APIRequestContext,
    private readonly tokenSource: TokenSource | undefined,
    private readonly baseURL: string,
  ) {}

  debugResponse(label: string, value: unknown): void {
    if (!shouldLogApiDebug()) {
      return;
    }

    console.log(`[API DEBUG] ${label}`);
    console.log(JSON.stringify(value, null, 2));
  }

  async get<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
    return this.request<T>('GET', path, opts);
  }

  async post<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
    return this.request<T>('POST', path, opts);
  }

  async put<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
    return this.request<T>('PUT', path, opts);
  }

  async delete<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
    return this.request<T>('DELETE', path, opts);
  }

  async rawGet(path: string, opts: RequestOptions = {}): Promise<APIResponse> {
    return this.send('GET', path, {
      headers: await this.headers(opts.headers),
      params: opts.params,
      timeout: opts.timeout,
    });
  }

  assertOk<T>(response: Envelope<T>, expectedCode?: number): Envelope<T> {
    if (response.success !== true) {
      throw new Error(`Expected success=true but received ${String(response.success)}.`);
    }

    if (typeof expectedCode === 'number' && response.code !== expectedCode) {
      throw new Error(`Expected code=${expectedCode} but received ${String(response.code)}.`);
    }

    return response;
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    opts: RequestOptions,
  ): Promise<T> {
    const startedAt = Date.now();
    let response = await this.send(method, path, {
      headers: await this.headers(opts.headers),
      params: opts.params,
      data: opts.data,
      timeout: opts.timeout,
    });

    if (response.status() === 401 && this.canRefreshToken()) {
      await this.refreshToken();
      response = await this.send(method, path, {
        headers: await this.headers(opts.headers),
        params: opts.params,
        data: opts.data,
        timeout: opts.timeout,
      });
    }

    const body = await this.parseJson<T>(response);
    logApiCall({
      method,
      path,
      status: response.status(),
      code: typeof (body as Envelope<unknown>)?.code === 'number' ? (body as Envelope<unknown>).code : undefined,
      success: typeof (body as Envelope<unknown>)?.success === 'boolean' ? (body as Envelope<unknown>).success : undefined,
      durationMs: Date.now() - startedAt,
    });

    if (isFailureResponse(response.status(), body)) {
      logApiFailure({ path, response: body });
    }

    this.debugResponse(`${method} ${path} response:`, body);
    return body;
  }

  private async parseJson<T>(response: APIResponse): Promise<T> {
    const text = await response.text();
    if (!text) {
      return undefined as T;
    }

    try {
      return JSON.parse(text) as T;
    } catch {
      return text as T;
    }
  }

  private async headers(extra: Record<string, string> = {}): Promise<Record<string, string>> {
    const token = await this.getToken();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra,
    };
  }

  private async getToken(): Promise<string | undefined> {
    if (!this.tokenSource) {
      return undefined;
    }

    if (typeof this.tokenSource === 'string') {
      return this.tokenSource;
    }

    return this.tokenSource.getAuthToken();
  }

  private canRefreshToken(): boolean {
    return Boolean(this.tokenSource) && typeof this.tokenSource !== 'string';
  }

  private async refreshToken(): Promise<string | undefined> {
    if (!this.tokenSource || typeof this.tokenSource === 'string') {
      return this.tokenSource;
    }

    return this.tokenSource.refreshAuthToken();
  }

  private send(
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

  private url(path: string): string {
    if (path.startsWith('http')) {
      return path;
    }

    return `${this.baseURL}${path}`;
  }
}
