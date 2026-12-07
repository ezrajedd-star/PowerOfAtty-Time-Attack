import { createHash } from 'node:crypto';

// After MAX_FAILURES failed logins within WINDOW_MS from one IP, refuse for LOCK_MS.
export const MAX_FAILURES = 5;
export const WINDOW_MS = 10 * 60 * 1000;
export const LOCK_MS = 10 * 60 * 1000;

export interface RateRecord {
  /** Epoch ms of recent failures (only those inside the window are kept). */
  failures: number[];
  lockedUntil: number;
}

export const EMPTY_RECORD: RateRecord = { failures: [], lockedUntil: 0 };

export type RateCheck = { allowed: true } | { allowed: false; retryAfterMs: number };

export function checkRateLimit(record: RateRecord | null | undefined, now: number): RateCheck {
  const r = record ?? EMPTY_RECORD;
  if (r.lockedUntil > now) return { allowed: false, retryAfterMs: r.lockedUntil - now };
  return { allowed: true };
}

/** The record after one more failure. Locks once MAX_FAILURES fall inside the window. */
export function recordFailure(record: RateRecord | null | undefined, now: number): RateRecord {
  const r = record ?? EMPTY_RECORD;
  const failures = [...r.failures.filter(t => now - t < WINDOW_MS), now];
  if (failures.length >= MAX_FAILURES) return { failures: [], lockedUntil: now + LOCK_MS };
  return { failures, lockedUntil: r.lockedUntil > now ? r.lockedUntil : 0 };
}

export function attemptsLeft(record: RateRecord, now: number): number {
  return Math.max(0, MAX_FAILURES - record.failures.filter(t => now - t < WINDOW_MS).length);
}

/** We store a hash of the IP, never the IP itself. */
export function hashIp(ip: string): string {
  return createHash('sha256').update(`powerofatty-login:${ip}`).digest('hex').slice(0, 40);
}

export function clientIp(headers: Headers): string {
  const fwd = headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return headers.get('x-real-ip')?.trim() || 'unknown';
}

export function formatWait(ms: number): string {
  const min = Math.ceil(ms / 60_000);
  return min <= 1 ? 'about a minute' : `${min} minutes`;
}
