/**
 * Scope: Upload service smoke coverage for documented happy-path upload endpoints.
 * Spec source: docs/test-cases/upload-service_test_cases.md
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { request as pwRequest, type APIRequestContext } from '@playwright/test';
import { AuthHelper } from '../../../../src/auth/auth-helper';
import { test, expect } from '../../../../src/core/fixtures';

interface UploadEnvelope {
  success?: boolean;
  status?: boolean;
  message?: string;
  code?: number;
  data?: unknown;
  meta?: unknown;
}

interface UploadSession {
  ctx: APIRequestContext;
  token: string;
  userId?: string;
}

type UploadMultipartValue =
  | string
  | number
  | boolean
  | {
      name: string;
      mimeType: string;
      buffer: Buffer;
    };

const baseURL = process.env.E2_BASE_URL ?? 'https://e2-api.botpenguin.com';
const FIXTURE_DIR = path.join(__dirname, 'fixtures');

function expectSuccessfulEnvelope(envelope: UploadEnvelope, expectedCode?: number): void {
  expect(envelope.success ?? envelope.status).toBe(true);
  if (typeof expectedCode === 'number' && typeof envelope.code === 'number') {
    expect(envelope.code).toBe(expectedCode);
  }
  expect(envelope.data).not.toBeUndefined();
}

function expectNoSensitiveFields(value: unknown): void {
  const text = JSON.stringify(value);
  expect(text).not.toContain('password');
  expect(text).not.toContain('passwordHash');
  expect(text).not.toContain('refresh_token');
  expect(text).not.toContain('secretKey');
}

function multipartFile(name: string, mimeType: string, buffer: Buffer): { name: string; mimeType: string; buffer: Buffer } {
  return {
    name,
    mimeType,
    buffer,
  };
}

async function fixtureFile(name: string, mimeType: string): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const filePath = path.join(FIXTURE_DIR, name);
  const buffer = await readFile(filePath);
  return multipartFile(name, mimeType, buffer);
}

function wavFixture(name: string, durationMs = 250): { name: string; mimeType: string; buffer: Buffer } {
  const sampleRate = 8_000;
  const channels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const sampleCount = Math.max(1, Math.floor((sampleRate * durationMs) / 1000));
  const dataSize = sampleCount * channels * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * channels * bytesPerSample, 28);
  buffer.writeUInt16LE(channels * bytesPerSample, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  return {
    ...multipartFile(name, 'audio/wav', buffer),
  };
}

async function createUploadSession(): Promise<UploadSession> {
  const ctx = await pwRequest.newContext({
    baseURL,
    extraHTTPHeaders: {
      accept: 'application/json',
    },
  });

  const auth = AuthHelper.fromEnv(ctx, baseURL);
  const token = await auth.getAuthToken();
  const session = await auth.getLoginSession();

  return {
    ctx,
    token,
    userId: session.userId,
  };
}

async function postMultipart(
  session: UploadSession,
  path: string,
  multipart: Record<string, UploadMultipartValue>,
  params?: Record<string, string>,
): Promise<{ status: number; body: UploadEnvelope }> {
  const response = await session.ctx.post(path, {
    headers: {
      Authorization: `Bearer ${session.token}`,
      accept: 'application/json',
    },
    params,
    multipart,
  });

  console.log(`[API] POST ${path} -> ${response.status()}`);

  const body = await response.json() as UploadEnvelope;
  return {
    status: response.status(),
    body,
  };
}

test.describe('Upload Service - Upload smoke tests', () => {
  test('BP-TC-17344: POST /upload uploads a media file and returns created metadata @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createUploadSession();

    try {
      const result = await postMultipart(session, '/upload', {
        file: await fixtureFile('bp-tc-17344.txt', 'text/plain'),
      });

      console.log('[API DEBUG] POST /upload');
      console.log(JSON.stringify(result.body, null, 2));

      if (result.status !== 201 || (result.body.success ?? result.body.status) !== true) {
        testInfo.annotations.push({
          type: 'observed',
          description: `Observed POST /upload returning HTTP ${result.status} with code=${String(result.body.code)} and message="${String(result.body.message)}".`,
        });
      }

      expect(result.status).toBe(200);
      expectSuccessfulEnvelope(result.body);
      expectNoSensitiveFields(result.body);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-17378: POST /upload/export uploads a file for export and returns created metadata @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createUploadSession();

    try {
      expect(session.userId).toBeTruthy();

      const result = await postMultipart(
        session,
        '/upload/export',
        {
          file: await fixtureFile('bp-tc-17378.csv', 'text/csv'),
        },
        { userId: String(session.userId) },
      );

      console.log(`[API DEBUG] POST /upload/export?userId=${String(session.userId)}`);
      console.log(JSON.stringify(result.body, null, 2));

      if (result.status !== 201 || (result.body.success ?? result.body.status) !== true) {
        testInfo.annotations.push({
          type: 'observed',
          description: `Observed POST /upload/export returning HTTP ${result.status} with code=${String(result.body.code)} and message="${String(result.body.message)}".`,
        });
      }

      expect(result.status).toBe(200);
      expectSuccessfulEnvelope(result.body);
      expectNoSensitiveFields(result.body);
    } finally {
      await session.ctx.dispose();
    }
  });

  test('BP-TC-17412: POST /upload/whatsapp-media-upload uploads WhatsApp media and returns created metadata @smoke @functional @destructive', async ({}, testInfo) => {
    const session = await createUploadSession();

    try {
      const result = await postMultipart(session, '/upload/whatsapp-media-upload', {
        file: wavFixture('bp-tc-17412.wav'),
      });

      console.log('[API DEBUG] POST /upload/whatsapp-media-upload');
      console.log(JSON.stringify(result.body, null, 2));

      if (result.status !== 201 || (result.body.success ?? result.body.status) !== true) {
        testInfo.annotations.push({
          type: 'observed',
          description: `Observed POST /upload/whatsapp-media-upload returning HTTP ${result.status} with code=${String(result.body.code)} and message="${String(result.body.message)}".`,
        });
      }

      expect(result.status).toBe(200);
      expectSuccessfulEnvelope(result.body);
      expectNoSensitiveFields(result.body);
    } finally {
      await session.ctx.dispose();
    }
  });
});
