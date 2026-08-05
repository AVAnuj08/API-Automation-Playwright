const LOWERCASE = 'abcdefghjkmnpqrstuvwxyz';
const UPPERCASE = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SPECIALS = '!@#$%^&*()-_=+?';
const ALL = `${LOWERCASE}${UPPERCASE}${DIGITS}${SPECIALS}`;

function randomChar(source: string): string {
  const index = Math.floor(Math.random() * source.length);
  return source[index];
}

function shuffle(values: string[]): string[] {
  for (let index = values.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
  }
  return values;
}

/**
 * - Author: Anuj
 * - Date: 03 July 2026
 *
 * - Summary: Generate a password that satisfies the BotPenguin password policy.
 *
 * - Description:
 * - This function guarantees at least one lowercase letter, uppercase letter, digit,
 * - and special character. It appends a timestamp suffix to reduce collisions across
 * - repeated API test runs in the shared E2 environment.
 *
 * - Usage:
 * - Use for disposable accounts or password-change tests that need valid passwords.
 * - Pass a larger length when a test needs to exercise longer accepted passwords.
 */
export function generatePolicyPassword(length = 18): string {
  const timestampSuffix = Date.now().toString(36);
  const targetLength = Math.max(length, 16, timestampSuffix.length + 4);
  const chars = [
    randomChar(LOWERCASE),
    randomChar(UPPERCASE),
    randomChar(DIGITS),
    randomChar(SPECIALS),
  ];

  while (chars.length < targetLength - timestampSuffix.length) {
    chars.push(randomChar(ALL));
  }

  return `${shuffle(chars).join('')}${timestampSuffix}`;
}
