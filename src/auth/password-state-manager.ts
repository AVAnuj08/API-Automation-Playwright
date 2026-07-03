import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface PasswordState {
  username: string;
  currentPassword: string;
}

function validatePasswordState(value: unknown, filePath: string): PasswordState {
  if (!value || typeof value !== 'object') {
    throw new Error(`PasswordStateManager: state file "${filePath}" must contain a JSON object.`);
  }

  const candidate = value as Record<string, unknown>;
  const username = typeof candidate.username === 'string' ? candidate.username.trim() : '';
  const currentPassword = typeof candidate.currentPassword === 'string' ? candidate.currentPassword : '';

  if (!username) {
    throw new Error(`PasswordStateManager: state file "${filePath}" is missing a non-empty "username" value.`);
  }

  if (!currentPassword) {
    throw new Error(`PasswordStateManager: state file "${filePath}" is missing a non-empty "currentPassword" value.`);
  }

  return {
    username,
    currentPassword,
  };
}

export class PasswordStateManager {
  constructor(private readonly stateFilePath: string) {}

  getStateFilePath(): string {
    return this.stateFilePath;
  }

  async load(): Promise<PasswordState> {
    let raw: string;
    try {
      raw = await readFile(this.stateFilePath, 'utf8');
    } catch (error) {
      throw new Error(
        `PasswordStateManager: could not read state file "${this.stateFilePath}". ` +
        `Create it with { "username": "...", "currentPassword": "..." }.`
      );
    }

    try {
      return validatePasswordState(JSON.parse(raw) as unknown, this.stateFilePath);
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error(`PasswordStateManager: state file "${this.stateFilePath}" is not valid JSON.`);
      }
      throw error;
    }
  }

  async updatePassword(nextPassword: string): Promise<void> {
    if (!nextPassword) {
      throw new Error('PasswordStateManager: next password must be non-empty.');
    }

    const currentState = await this.load();
    const nextState: PasswordState = {
      username: currentState.username,
      currentPassword: nextPassword,
    };

    const dir = path.dirname(this.stateFilePath);
    const tempFile = `${this.stateFilePath}.tmp`;

    await mkdir(dir, { recursive: true });
    await writeFile(tempFile, `${JSON.stringify(nextState, null, 2)}\n`, 'utf8');
    await rename(tempFile, this.stateFilePath);
  }
}

export function resolvePasswordStateManager(): PasswordStateManager {
  const configuredPath = process.env.CHANGE_PASSWORD_STATE_FILE?.trim() || '.state/change-password-user.json';
  const stateFilePath = path.isAbsolute(configuredPath)
    ? configuredPath
    : path.resolve(process.cwd(), configuredPath);

  return new PasswordStateManager(stateFilePath);
}
