import type { APIRequestContext } from '@playwright/test';
import { logApiCall } from '../core/api-logger';

export interface AuthCredentials {
  username: string;
  password: string;
  agencyId?: string;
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

interface LoginEnvelope {
  success?: boolean;
  message?: string;
  code?: number;
  data?: {
    access_token?: string;
    accessToken?: string;
    token?: string;
    jwt?: string;
    userId?: string;
  };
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
      agencyId: options.agencyId,
    };
  }

  static fromEnv(context: APIRequestContext, baseURL: string): AuthHelper {
    const username = firstNonEmpty(process.env.QA_EMAIL, process.env.QA_USERNAME);
    const password = process.env.QA_PASSWORD;

    if (!username || !password) {
      throw new Error(
        'AuthHelper: QA_EMAIL/QA_USERNAME and QA_PASSWORD must be set for automatic authentication.'
      );
    }

    return new AuthHelper(context, {
      baseURL,
      username,
      password,
      agencyId: process.env.QA_AGENCY_ID,
      loginPath: process.env.QA_LOGIN_PATH,
    });
  }

  static fromAgencyEnv(context: APIRequestContext, baseURL: string): AuthHelper {
    const username = firstNonEmpty(process.env.QA_AGENCY_EMAIL, process.env.QA_AGENCY_USERNAME);
    const password = process.env.QA_AGENCY_PASSWORD;

    if (!username || !password) {
      throw new Error(
        'AuthHelper: QA_AGENCY_EMAIL/QA_AGENCY_USERNAME and QA_AGENCY_PASSWORD must be set for automatic agency authentication.'
      );
    }

    return new AuthHelper(context, {
      baseURL,
      username,
      password,
      agencyId: process.env.QA_AGENCY_ID,
      loginPath: process.env.QA_AGENCY_LOGIN_PATH ?? '/auth/agency-login',
    });
  }

  static fromSuperAdminEnv(context: APIRequestContext, baseURL: string): AuthHelper {
    const username = firstNonEmpty(process.env.QA_SUPER_ADMIN_EMAIL, process.env.QA_SUPER_ADMIN_USERNAME);
    const password = process.env.QA_SUPER_ADMIN_PASSWORD;

    if (!username || !password) {
      throw new Error(
        'AuthHelper: QA_SUPER_ADMIN_EMAIL/QA_SUPER_ADMIN_USERNAME and QA_SUPER_ADMIN_PASSWORD must be set for automatic super-admin authentication.'
      );
    }

    return new AuthHelper(context, {
      baseURL,
      username,
      password,
      loginPath: process.env.QA_SUPER_ADMIN_LOGIN_PATH ?? '/auth/login/super-admin',
    });
  }

  async getAuthToken(): Promise<string> {
    if (this.token) return this.token;
    return this.loginOnce();
  }

  async getLoginSession(): Promise<LoginSession> {
    if (this.session) return this.session;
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
    const path = this.loginPath;
    const startedAt = Date.now();
    const response = await this.context.post(this.url(path), {
      data: this.loginPayload(),
      headers: { 'Content-Type': 'application/json' },
    });

    logApiCall({
      kind: 'AUTH',
      method: 'POST',
      path,
      status: response.status(),
      durationMs: Date.now() - startedAt,
    });

    if (!response.ok()) {
      throw new Error(`AuthHelper: login failed with HTTP ${response.status()}.`);
    }

    const envelope = await response.json() as LoginEnvelope;
    if (envelope.success === false) {
      throw new Error(`AuthHelper: login failed. API message: ${envelope.message ?? 'unknown'}`);
    }

    const token = await this.extractOrResolveToken(envelope);
    this.session = {
      token,
      userId: envelope.data?.userId,
    };
    this.token = token;
    return token;
  }

  private loginPayload(): Record<string, string> {
    const payload: Record<string, string> = {
      username: this.credentials.username,
      password: this.credentials.password,
    };

    if (this.credentials.agencyId) {
      payload._agency = this.credentials.agencyId;
    }

    return payload;
  }

  private extractToken(envelope: LoginEnvelope): string {
    const token =
      envelope.data?.access_token ??
      envelope.data?.accessToken ??
      envelope.data?.token ??
      envelope.data?.jwt;

    if (!token) {
      throw new Error('AuthHelper: Login response did not include an auth token.');
    }

    return token;
  }

  private async extractOrResolveToken(envelope: LoginEnvelope): Promise<string> {
    const directToken =
      envelope.data?.access_token ??
      envelope.data?.accessToken ??
      envelope.data?.token ??
      envelope.data?.jwt;

    if (directToken) {
      return directToken;
    }

    if (this.loginPath === '/auth/login/super-admin') {
      return this.verifySuperAdminOtp();
    }

    throw new Error('AuthHelper: Login response did not include an auth token.');
  }

  private async verifySuperAdminOtp(): Promise<string> {
    const otp = process.env.QA_SUPER_ADMIN_OTP;

    if (!otp) {
      throw new Error('AuthHelper: QA_SUPER_ADMIN_OTP must be set for super-admin OTP verification.');
    }

    const path = '/auth/verify-otp/super-admin';
    const startedAt = Date.now();
    const response = await this.context.post(this.url(path), {
      data: {
        username: this.credentials.username,
        password: this.credentials.password,
        otp,
      },
      headers: { 'Content-Type': 'application/json' },
    });

    logApiCall({
      kind: 'AUTH',
      method: 'POST',
      path,
      status: response.status(),
      durationMs: Date.now() - startedAt,
    });

    if (!response.ok()) {
      throw new Error(`AuthHelper: super-admin OTP verification failed with HTTP ${response.status()}.`);
    }

    const envelope = await response.json() as LoginEnvelope;
    if (envelope.success === false) {
      throw new Error(`AuthHelper: super-admin OTP verification failed. API message: ${envelope.message ?? 'unknown'}`);
    }

    return this.extractToken(envelope);
  }

  private url(path: string): string {
    if (path.startsWith('http')) return path;
    return `${this.baseURL}${path}`;
  }
}
