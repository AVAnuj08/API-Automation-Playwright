import { defineConfig } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '.env') });

if (process.env.API_ENV && fs.existsSync(process.env.API_ENV)) {
  dotenv.config({ path: process.env.API_ENV, override: true });
}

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

const PLAYWRIGHT_RETRIES = readIntegerEnv('PLAYWRIGHT_RETRIES', 0, 0);
const PLAYWRIGHT_WORKERS = readIntegerEnv('PLAYWRIGHT_WORKERS', 2, 1);
const BASE_URL = process.env.API_BASE_URL ?? 'https://jsonplaceholder.typicode.com';

export default defineConfig({
  timeout: 30_000,
  retries: PLAYWRIGHT_RETRIES,
  workers: PLAYWRIGHT_WORKERS,

  reporter: [
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['junit', { outputFile: 'reports/playwright/junit.xml' }],
    ['json', { outputFile: 'reports/playwright/results.json' }],
    ['./src/reporters/api-pipeline-reporter.ts'],
  ],

  use: {
    baseURL: BASE_URL,
    actionTimeout: 15_000,
    navigationTimeout: 15_000,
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
      name: 'smoke',
      testDir: 'tests/smoke',
      use: {},
    },
  ],
});
