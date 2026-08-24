import type { APIRequestContext } from '@playwright/test';
import { logApiCall } from '../core/api-logger';

export interface AuthCredentials {
  username: string;
  password: string;
}

export interface AuthHelperOptions extends AuthCredentials {
  baseURL: string;
  loginPath?: string;
}

export interface AuthTokenProvider {
  getAuthToken(): Promise<string>;
  refreshAuthToken(): Promise<string>;
}

export interface LoginSession {
  token: string;
  userId?: string;
}

interface LoginResponse {
  token?: string;
  access_token?: string;
  accessToken?: string;
  jwt?: string;
  userId?: string;
  data?: {
    token?: string;
    access_token?: string;
    accessToken?: string;
    jwt?: string;
    userId?: string;
  };
  success?: boolean;
  message?: string;
}

function firstNonEmpty(...values: Array<string | undefined>): string | undefined {
  return values.find((value) => typeof value === 'string' && value.trim().length > 0);
}

export class AuthHelper implements AuthTokenProvider {
  private token?: string;
  private session?: LoginSession;
  private loginPromise?: Promise<string>;
  private readonly baseURL: string;
  private readonly loginPath: string;
  private readonly credentials: AuthCredentials;

  constructor(
    private readonly context: APIRequestContext,
    options: AuthHelperOptions,
  ) {
    this.baseURL = options.baseURL;
    this.loginPath = options.loginPath ?? '/auth/login';
    this.credentials = {
      username: options.username,
      password: options.password,
    };
  }

  static fromEnv(context: APIRequestContext, baseURL: string): AuthHelper {
    const username = firstNonEmpty(process.env.API_USERNAME, process.env.API_EMAIL);
    const password = process.env.API_PASSWORD;

    if (!username || !password) {
      throw new Error('AuthHelper: API_USERNAME/API_EMAIL and API_PASSWORD must be set for login-based tests.');
    }

    return new AuthHelper(context, {
      baseURL,
      username,
      password,
      loginPath: process.env.API_LOGIN_PATH,
    });
  }

  async getAuthToken(): Promise<string> {
    if (this.token) {
      return this.token;
    }

    return this.loginOnce();
  }

  async getLoginSession(): Promise<LoginSession> {
    if (this.session) {
      return this.session;
    }

    await this.loginOnce();
    if (!this.session) {
      throw new Error('AuthHelper: login completed without creating a session.');
    }

    return this.session;
  }

  async refreshAuthToken(): Promise<string> {
    this.token = undefined;
    this.session = undefined;
    return this.loginOnce();
  }

  clearAuthToken(): void {
    this.token = undefined;
    this.session = undefined;
  }

  private async loginOnce(): Promise<string> {
    if (!this.loginPromise) {
      this.loginPromise = this.login().finally(() => {
        this.loginPromise = undefined;
      });
    }

    return this.loginPromise;
  }

  private async login(): Promise<string> {
    const startedAt = Date.now();
    const response = await this.context.post(this.url(this.loginPath), {
      data: {
        username: this.credentials.username,
        password: this.credentials.password,
      },
      headers: { 'Content-Type': 'application/json' },
    });

    logApiCall({
      kind: 'AUTH',
      method: 'POST',
      path: this.loginPath,
      status: response.status(),
      durationMs: Date.now() - startedAt,
    });

    if (!response.ok()) {
      throw new Error(`AuthHelper: login failed with HTTP ${response.status()}.`);
    }

    const body = await response.json() as LoginResponse;
    if (body.success === false) {
      throw new Error(`AuthHelper: login failed. API message: ${body.message ?? 'unknown'}`);
    }

    const token = this.extractToken(body);
    this.session = {
      token,
      userId: body.userId ?? body.data?.userId,
    };
    this.token = token;
    return token;
  }

  private extractToken(body: LoginResponse): string {
    const token =
      body.token ??
      body.access_token ??
      body.accessToken ??
      body.jwt ??
      body.data?.token ??
      body.data?.access_token ??
      body.data?.accessToken ??
      body.data?.jwt;

    if (!token) {
      throw new Error('AuthHelper: login response did not include a token.');
    }

    return token;
  }

  private url(path: string): string {
    if (path.startsWith('http')) {
      return path;
    }

    return `${this.baseURL}${path}`;
  }
}
