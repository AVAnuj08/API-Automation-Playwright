import { defineConfig } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

// Load local .env first, then a GitLab file-type variable path when CI provides API_ENV.
dotenv.config({ path: path.resolve(__dirname, '.env') });

if (process.env.API_ENV && fs.existsSync(process.env.API_ENV)) {
  dotenv.config({ path: process.env.API_ENV, override: true });
}

const DEFAULT_RETRIES = 1;
const DEFAULT_WORKERS = 4;

function readIntegerEnv(name: string, fallback: number, min: number): number {
  const raw = process.env[name];

  if (!raw) {
    return fallback;
  }

  const value = Number(raw);

  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${name} must be an integer greater than or equal to ${min}. Received: ${raw}`);
  }
  
  return value;
}

const PLAYWRIGHT_RETRIES = readIntegerEnv('PLAYWRIGHT_RETRIES', DEFAULT_RETRIES, 0);
const PLAYWRIGHT_WORKERS = readIntegerEnv('PLAYWRIGHT_WORKERS', DEFAULT_WORKERS, 1);

/**
 * - Author: Anuj
 * - Date: 15 July 2026
 *
 * - Summary: Playwright runtime configuration for the API automation framework.
 *
 * - Description:
 * - This configuration loads environment variables, sets global API-test timeouts,
 * - configures HTML/JUnit/JSON/custom reporters, defines the E2 base URL, and maps
 * - maintained framework projects such as functional, smoke, and service-structure.
 *
 * - Usage:
 * - Used automatically by all npm test scripts and direct npx playwright test runs.
 * - Keep this API-only unless the repository intentionally adds browser coverage.
 */
export default defineConfig({
  // Global timeout per test — generous for network API calls
  timeout: 30_000,

  // Retry count can be tuned per environment without changing code
  retries: PLAYWRIGHT_RETRIES,

  // Worker count can be tuned per environment without changing code
  workers: PLAYWRIGHT_WORKERS,

  // Reporters: rich HTML for local inspection + JUnit XML for GitLab CI
  reporter: [
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['junit', { outputFile: 'reports/playwright/junit.xml' }],
    ['json', { outputFile: 'reports/playwright/results.json' }],
    ['./src/reporters/api-pipeline-reporter.ts'],
  ],

  use: {
    // Base URL read from .env — all API calls are relative to this
    baseURL: process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com',

    // API-only: no browsers needed
    // Timeouts for individual actions and navigation (reused for request fixture)
    actionTimeout: 15_000,
    navigationTimeout: 15_000,

    // Extra HTTP headers applied to every APIRequestContext request
    extraHTTPHeaders: {
      'Content-Type': 'application/json',
    },
  },

  projects: [
    {
      name: 'functional',
      testDir: 'tests/functional',
      use: {},
    },
    {
      name: 'e2e',
      testDir: 'tests/e2e',
      use: {},
    },
    {
      name: 'smoke',
      testDir: 'tests',
      testMatch: ['**/smoke/**/*.{spec.ts,js}', '**/messaging/**/*.spec.ts', '**/upload/**/*.spec.ts'],
      use: {},
    },
    {
      name: 'service-structure',
      testDir: 'tests',
      testMatch: ['**/user/**/*.js', '**/user/**/*.spec.ts', '**/inbox/**/*.js'],
      use: {},
    },
  ],
});
