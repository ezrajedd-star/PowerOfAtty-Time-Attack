import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export const DEFAULT_ADMIN_EMAIL = 'ezrajedd@gmail.com';

export function adminEmail(): string {
  return (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
}

export class ConfigError extends Error {}

let app: App | null = null;

/** Firebase Admin from the FIREBASE_SERVICE_ACCOUNT env var (server only). */
export function adminApp(): App {
  if (app) return app;
  if (getApps().length) return (app = getApps()[0]);
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new ConfigError('FIREBASE_SERVICE_ACCOUNT is not set on the server');
  let json: Record<string, string>;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new ConfigError('FIREBASE_SERVICE_ACCOUNT is not valid JSON');
  }
  // Keys pasted with literal "\n" sequences still work.
  if (json.private_key) json.private_key = json.private_key.replace(/\\n/g, '\n');
  app = initializeApp({ credential: cert(json as never), projectId: json.project_id });
  return app;
}

export const adminDb = () => getFirestore(adminApp());
export const adminAuth = () => getAuth(adminApp());
