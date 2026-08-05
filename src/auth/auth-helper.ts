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

/**
 * - Author: Anuj
 * - Date: 15 July 2026
 *
 * - Summary: Authentication helper and token provider for API test clients.
 *
 * - Description:
 * - This class performs login requests for shared QA, agency, and super-admin users.
 * - It caches the bearer token, exposes the login session, serializes concurrent login
 * - attempts, and can refresh credentials when BotPenguinClient receives a 401.
 *
 * - Usage:
 * - Use fromEnv for shared read-only QA authentication.
 * - Use fromAgencyEnv for disposable user creation and teardown.
 * - Use fromSuperAdminEnv only for super-admin scoped smoke coverage.
 */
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

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Build an AuthHelper from shared QA seed credentials.
   *
   * - Description:
   * - This factory reads QA_EMAIL or QA_USERNAME and QA_PASSWORD from the environment.
   * - It also accepts optional QA_AGENCY_ID and QA_LOGIN_PATH configuration.
   *
   * - Usage:
   * - Used by the worker-scoped api fixture for read-only API access.
   * - Do not use this shared account for destructive test flows.
   */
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

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Build an AuthHelper from agency credentials.
   *
   * - Description:
   * - This factory reads QA_AGENCY_EMAIL or QA_AGENCY_USERNAME with QA_AGENCY_PASSWORD.
   * - It defaults to the agency-login endpoint so the fixture layer can create and
   * - delete disposable customer users through agency-scoped permissions.
   *
   * - Usage:
   * - Used by userFactory and cleanup routines.
   * - Prefer this path for setup/teardown that needs agency privileges.
   */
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

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Build an AuthHelper from super-admin credentials.
   *
   * - Description:
   * - This factory reads QA_SUPER_ADMIN_EMAIL or QA_SUPER_ADMIN_USERNAME with
   * - QA_SUPER_ADMIN_PASSWORD and defaults to the super-admin login route.
   * - When the login response requires OTP, verifySuperAdminOtp completes that flow.
   *
   * - Usage:
   * - Use only for super-admin scoped endpoints and smoke tests.
   * - Configure QA_SUPER_ADMIN_OTP when the live login requires OTP verification.
   */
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

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Return a cached token or perform login once.
   *
   * - Description:
   * - This method is the AuthTokenProvider entrypoint used by BotPenguinClient.
   * - It avoids duplicate login calls by reusing the cached token when available.
   *
   * - Usage:
   * - Called automatically by BotPenguinClient before authenticated requests.
   * - Tests should rarely need to call this directly.
   */
  async getAuthToken(): Promise<string> {
    if (this.token) return this.token;
    return this.loginOnce();
  }

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Return token and canonical user id from the login response.
   *
   * - Description:
   * - This method ensures login has completed and returns the stored LoginSession.
   * - The fixture layer uses this to capture login.data.userId for cleanup-sensitive
   * - tests where customer creation id and login user id can differ.
   *
   * - Usage:
   * - Use when setup needs both the bearer token and the canonical user id.
   * - Throws if login completes without a usable session.
   */
  async getLoginSession(): Promise<LoginSession> {
    if (this.session) return this.session;
    await this.loginOnce();
    if (!this.session) {
      throw new Error('AuthHelper: login completed without creating a session.');
    }
    return this.session;
  }

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Clear cached auth state and perform a fresh login.
   *
   * - Description:
   * - This method resets cached token/session values before re-authenticating.
   * - BotPenguinClient uses it for a single retry after authenticated requests return 401.
   *
   * - Usage:
   * - Used automatically by BotPenguinClient when token refresh is supported.
   * - Can be called manually in tests that deliberately invalidate a token.
   */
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

  /**
   * - Author: Anuj
   * - Date: 15 July 2026
   *
   * - Summary: Execute the configured login request and store the session.
   *
   * - Description:
   * - This method posts credentials to the selected login endpoint, logs safe request
   * - metadata, validates the response, extracts the bearer token, and stores the
   * - login session for later reuse.
   *
   * - Usage:
   * - Called internally through loginOnce.
   * - Keeps credential and token handling out of individual test files.
   */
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
