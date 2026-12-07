import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

export interface StoredPassword {
  algo: 'scrypt';
  salt: string; // base64
  hash: string; // base64
  N: number;
  r: number;
  p: number;
  keyLen: number;
}

const DEFAULTS = { N: 16384, r: 8, p: 1, keyLen: 64 };

export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PASSWORD_LENGTH = 128;

function scryptAsync(password: string, salt: Buffer, keyLen: number, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, keyLen, { ...opts, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export function validateNewPassword(pw: unknown): string | null {
  if (typeof pw !== 'string') return 'Password is required';
  if (pw.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters`;
  if (pw.length > MAX_PASSWORD_LENGTH) return `Use at most ${MAX_PASSWORD_LENGTH} characters`;
  return null;
}

export async function hashPassword(password: string): Promise<StoredPassword> {
  const salt = randomBytes(16);
  const { N, r, p, keyLen } = DEFAULTS;
  const key = await scryptAsync(password, salt, keyLen, { N, r, p });
  return { algo: 'scrypt', salt: salt.toString('base64'), hash: key.toString('base64'), N, r, p, keyLen };
}

export async function verifyPassword(password: string, stored: StoredPassword): Promise<boolean> {
  if (typeof password !== 'string' || password.length > MAX_PASSWORD_LENGTH) return false;
  const expected = Buffer.from(stored.hash, 'base64');
  const key = await scryptAsync(password, Buffer.from(stored.salt, 'base64'), expected.length, { N: stored.N, r: stored.r, p: stored.p });
  return key.length === expected.length && timingSafeEqual(key, expected);
}
