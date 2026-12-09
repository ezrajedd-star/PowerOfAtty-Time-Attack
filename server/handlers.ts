// Request -> Response handlers for the Vercel Functions in api/ (also served by the
// Vite dev server). Only the Admin SDK touches secrets/*.
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, adminEmail, ConfigError, createCustomToken, verifyIdToken } from './firebaseAdmin.js';
import { hashPassword, validateNewPassword, verifyPassword, type StoredPassword } from './password.js';
import { attemptsLeft, checkRateLimit, clientIp, formatWait, hashIp, recordFailure, type RateRecord } from './rateLimit.js';

const OPERATOR_UID = 'operator';

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  });
}

async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function serverError(err: unknown): Response {
  if (err instanceof ConfigError) return json(500, { error: 'CONFIG', message: `Server not configured: ${err.message}` });
  console.error(err);
  return json(500, { error: 'INTERNAL', message: 'Server error. Try again.' });
}

export async function handleOperatorLogin(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'METHOD', message: 'Use POST' });
  const body = await readJson(req);
  const password = body?.password;
  if (typeof password !== 'string' || !password) return json(400, { error: 'BAD_REQUEST', message: 'Enter the password' });

  try {
    const db = adminDb();
    const rateRef = db.doc(`secrets/loginRate_${hashIp(clientIp(req.headers))}`);
    const now = Date.now();

    const rateSnap = await rateRef.get();
    const rate = (rateSnap.exists ? rateSnap.data() : null) as RateRecord | null;
    const check = checkRateLimit(rate, now);
    if (!check.allowed) {
      return json(
        429,
        { error: 'RATE_LIMITED', message: `Too many wrong passwords. Try again in ${formatWait(check.retryAfterMs)}.` },
        { 'Retry-After': String(Math.ceil(check.retryAfterMs / 1000)) },
      );
    }

    const [pwSnap, cfgSnap] = await Promise.all([db.doc('secrets/operatorPassword').get(), db.doc('config/public').get()]);
    if (!pwSnap.exists) return json(409, { error: 'NOT_SET', message: 'Operator password not set yet' });

    const ok = await verifyPassword(password, pwSnap.data() as StoredPassword);
    if (!ok) {
      const next = await db.runTransaction(async tx => {
        const snap = await tx.get(rateRef);
        const updated = recordFailure((snap.exists ? snap.data() : null) as RateRecord | null, Date.now());
        tx.set(rateRef, { ...updated, updatedAt: FieldValue.serverTimestamp() });
        return updated;
      });
      if (next.lockedUntil > Date.now()) {
        return json(429, { error: 'RATE_LIMITED', message: `Too many wrong passwords. Try again in ${formatWait(next.lockedUntil - Date.now())}.` });
      }
      const left = attemptsLeft(next, Date.now());
      return json(401, { error: 'WRONG_PASSWORD', message: `Wrong password. ${left} ${left === 1 ? 'attempt' : 'attempts'} left before a 10-minute lock.` });
    }

    if (rateSnap.exists) await rateRef.delete();
    const pwv = Number(cfgSnap.data()?.passwordVersion ?? 0);
    const token = await createCustomToken(OPERATOR_UID, { role: 'operator', pwv });
    return json(200, { token });
  } catch (err) {
    return serverError(err);
  }
}

export async function handleSetOperatorPassword(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'METHOD', message: 'Use POST' });
  const authHeader = req.headers.get('authorization') ?? '';
  const idToken = /^Bearer\s+(.+)$/i.exec(authHeader)?.[1];
  if (!idToken) return json(401, { error: 'UNAUTHENTICATED', message: 'Sign in as admin first' });

  try {
    let decoded;
    try {
      decoded = await verifyIdToken(idToken);
    } catch (err) {
      if (err instanceof ConfigError) throw err;
      return json(401, { error: 'UNAUTHENTICATED', message: 'Your sign-in expired. Sign in again.' });
    }
    if (decoded.email_verified !== true || (decoded.email ?? '').toLowerCase() !== adminEmail()) {
      return json(403, { error: 'FORBIDDEN', message: 'Only the admin can change the operator password' });
    }

    const body = await readJson(req);
    const newPassword = body?.newPassword;
    const invalid = validateNewPassword(newPassword);
    if (invalid) return json(400, { error: 'BAD_REQUEST', message: invalid });

    const stored = await hashPassword(newPassword as string);
    const db = adminDb();
    const version = await db.runTransaction(async tx => {
      const cfgRef = db.doc('config/public');
      const cfg = await tx.get(cfgRef);
      const next = Number(cfg.data()?.passwordVersion ?? 0) + 1;
      tx.set(db.doc('secrets/operatorPassword'), { ...stored, updatedAt: FieldValue.serverTimestamp() });
      tx.set(cfgRef, { passwordVersion: next }, { merge: true });
      return next;
    });
    return json(200, { ok: true, passwordVersion: version });
  } catch (err) {
    return serverError(err);
  }
}
