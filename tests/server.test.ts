import { describe, expect, it } from 'vitest';
import { hashPassword, validateNewPassword, verifyPassword } from '../server/password';
import {
  attemptsLeft, checkRateLimit, clientIp, EMPTY_RECORD, hashIp, LOCK_MS, MAX_FAILURES, recordFailure, WINDOW_MS, type RateRecord,
} from '../server/rateLimit';

describe('password hashing', () => {
  it('verifies the right password and rejects others', async () => {
    const stored = await hashPassword('pit-lane-2026');
    expect(stored.algo).toBe('scrypt');
    expect(stored.hash).not.toContain('pit-lane');
    expect(await verifyPassword('pit-lane-2026', stored)).toBe(true);
    expect(await verifyPassword('pit-lane-2025', stored)).toBe(false);
    expect(await verifyPassword('', stored)).toBe(false);
  });
  it('uses a random salt each time', async () => {
    const a = await hashPassword('same-password');
    const b = await hashPassword('same-password');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
    expect(await verifyPassword('same-password', b)).toBe(true);
  });
  it('validates new passwords', () => {
    expect(validateNewPassword('12345')).toMatch(/at least 6/);
    expect(validateNewPassword('123456')).toBeNull();
    expect(validateNewPassword(undefined)).not.toBeNull();
    expect(validateNewPassword('x'.repeat(129))).toMatch(/at most/);
  });
});

describe('login rate limit', () => {
  const t0 = 1_000_000_000;

  it('allows attempts until 5 failures in 10 minutes, then locks for 10 minutes', () => {
    let r: RateRecord = EMPTY_RECORD;
    for (let i = 0; i < MAX_FAILURES - 1; i++) {
      r = recordFailure(r, t0 + i * 1000);
      expect(checkRateLimit(r, t0 + i * 1000).allowed).toBe(true);
    }
    expect(attemptsLeft(r, t0 + 5000)).toBe(1);
    r = recordFailure(r, t0 + 5000);
    const locked = checkRateLimit(r, t0 + 6000);
    expect(locked.allowed).toBe(false);
    if (!locked.allowed) expect(locked.retryAfterMs).toBe(LOCK_MS - 1000);
    expect(checkRateLimit(r, t0 + 5000 + LOCK_MS).allowed).toBe(true);
  });

  it('forgets failures older than the window', () => {
    let r: RateRecord = EMPTY_RECORD;
    for (let i = 0; i < MAX_FAILURES - 1; i++) r = recordFailure(r, t0 + i);
    r = recordFailure(r, t0 + WINDOW_MS + 10); // the old 4 have expired
    expect(checkRateLimit(r, t0 + WINDOW_MS + 11).allowed).toBe(true);
    expect(r.failures).toHaveLength(1);
  });

  it('treats a missing record as no failures', () => {
    expect(checkRateLimit(null, t0).allowed).toBe(true);
    expect(recordFailure(undefined, t0).failures).toEqual([t0]);
  });

  it('hashes the IP instead of storing it', () => {
    const h = hashIp('203.0.113.7');
    expect(h).not.toContain('203');
    expect(h).toBe(hashIp('203.0.113.7'));
    expect(h).not.toBe(hashIp('203.0.113.8'));
  });

  it('reads the client IP from the proxy headers', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '198.51.100.1, 10.0.0.1' }))).toBe('198.51.100.1');
    expect(clientIp(new Headers({ 'x-real-ip': '198.51.100.2' }))).toBe('198.51.100.2');
    expect(clientIp(new Headers())).toBe('unknown');
  });
});
