// Server-side Firebase: Firestore through firebase-admin, tokens through jose
// (see tokens.ts for why firebase-admin/auth is not used).
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import {
  decodeEmulatorIdToken, signCustomToken, unsignedCustomToken, usingAuthEmulator, verifyFirebaseIdToken,
  type IdTokenClaims, type ServiceAccount,
} from './tokens.js';

export const DEFAULT_ADMIN_EMAIL = 'ezrajedd@gmail.com';

export function adminEmail(): string {
  return (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
}

export class ConfigError extends Error {}

let account: ServiceAccount | null = null;

/** The service account from the FIREBASE_SERVICE_ACCOUNT env var (server only). */
export function serviceAccount(): ServiceAccount {
  if (account) return account;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new ConfigError('FIREBASE_SERVICE_ACCOUNT is not set on the server');
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new ConfigError('FIREBASE_SERVICE_ACCOUNT is not valid JSON');
  }
  const { project_id, client_email, private_key } = json;
  if (typeof project_id !== 'string' || typeof client_email !== 'string' || typeof private_key !== 'string') {
    throw new ConfigError('FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email or private_key');
  }
  // Keys pasted with literal "\n" sequences still work.
  account = { ...(json as object), project_id, client_email, private_key: private_key.replace(/\\n/g, '\n') };
  return account;
}

let app: App | null = null;

export function adminApp(): App {
  if (app) return app;
  if (getApps().length) return (app = getApps()[0]);
  const sa = serviceAccount();
  app = initializeApp({ credential: cert(sa as never), projectId: sa.project_id });
  return app;
}

export const adminDb = () => getFirestore(adminApp());

/** A Firebase custom token for signInWithCustomToken. */
export async function createCustomToken(uid: string, claims: Record<string, unknown>): Promise<string> {
  if (usingAuthEmulator()) return unsignedCustomToken(uid, claims);
  return signCustomToken(serviceAccount(), uid, claims);
}

/** Verifies a Firebase ID token from the browser. Throws if it is invalid or expired. */
export async function verifyIdToken(idToken: string): Promise<IdTokenClaims> {
  if (usingAuthEmulator()) return decodeEmulatorIdToken(idToken);
  return verifyFirebaseIdToken(idToken, serviceAccount().project_id);
}
