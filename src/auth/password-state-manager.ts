import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface PasswordState {
  username: string;
  currentPassword: string;
}

/**
 * - Author: Anuj
 * - Date: 03 July 2026
 *
 * - Summary: Validate the persisted password-state JSON structure.
 *
 * - Description:
 * - This helper checks that the state file contains a JSON object with a non-empty
 * - username and currentPassword. It fails with explicit messages so password-rotation
 * - tests do not run against incomplete local state.
 *
 * - Usage:
 * - Used internally by PasswordStateManager.load.
 * - Keep validation strict because this file controls live credential state.
 */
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

/**
 * - Author: Anuj
 * - Date: 03 July 2026
 *
 * - Summary: Manage local password state for change-password test flows.
 *
 * - Description:
 * - This class reads and updates the JSON state file that stores the current password
 * - for a dedicated change-password test user. Updates are written through a temporary
 * - file and rename operation so the state file is not partially written.
 *
 * - Usage:
 * - Use load before a password-change test to get the current credential.
 * - Use updatePassword only after the API confirms the password was changed.
 */
export class PasswordStateManager {
  constructor(private readonly stateFilePath: string) {}

  getStateFilePath(): string {
    return this.stateFilePath;
  }

  /**
   * - Author: Anuj
   * - Date: 03 July 2026
   *
   * - Summary: Load and validate the current password state from disk.
   *
   * - Description:
   * - This method reads the configured JSON file, parses it, and validates the
   * - required fields through validatePasswordState.
   *
   * - Usage:
   * - Call before login or change-password flows that depend on stored credentials.
   * - The method throws when the file is missing, invalid, or incomplete.
   */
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

  /**
   * - Author: Anuj
   * - Date: 03 July 2026
   *
   * - Summary: Persist a newly confirmed password to the state file.
   *
   * - Description:
   * - This method preserves the existing username and replaces currentPassword with
   * - the confirmed next password. It writes to a temporary file before renaming it
   * - into place.
   *
   * - Usage:
   * - Call only after the API change-password response is successful.
   * - Do not call for negative tests or failed update attempts.
   */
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

/**
 * - Author: Anuj
 * - Date: 03 July 2026
 *
 * - Summary: Resolve the configured PasswordStateManager instance.
 *
 * - Description:
 * - This function reads CHANGE_PASSWORD_STATE_FILE when provided and otherwise uses
 * - the repository-local .state/change-password-user.json path.
 *
 * - Usage:
 * - Use in tests that need the standard password-state file location.
 * - Prefer the environment variable for CI or isolated local runs.
 */
export function resolvePasswordStateManager(): PasswordStateManager {
  const configuredPath = process.env.CHANGE_PASSWORD_STATE_FILE?.trim() || '.state/change-password-user.json';
  const stateFilePath = path.isAbsolute(configuredPath)
    ? configuredPath
    : path.resolve(process.cwd(), configuredPath);

  return new PasswordStateManager(stateFilePath);
}
