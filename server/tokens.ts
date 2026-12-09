// Firebase custom tokens and ID-token checks, done with jose instead of
// firebase-admin/auth. firebase-admin/auth require()s jwks-rsa, which require()s
// the ES-module-only jose, and Vercel's Node runtime refuses that, so importing
// firebase-admin/auth made every login function crash on start.
import {
  createRemoteJWKSet, decodeJwt, importPKCS8, jwtVerify, SignJWT, UnsecuredJWT, type JWTPayload, type JWTVerifyGetKey,
} from 'jose';

/** The audience Firebase Auth expects in a custom token. */
export const CUSTOM_TOKEN_AUDIENCE = 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';
/** Google's public keys for Firebase ID tokens. */
export const ID_TOKEN_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface IdTokenClaims extends JWTPayload {
  sub: string;
  email?: string;
  email_verified?: boolean;
}

/** A custom token for signInWithCustomToken, signed with the service-account key (valid 1 hour). */
export async function signCustomToken(sa: ServiceAccount, uid: string, claims: Record<string, unknown>, nowMs = Date.now()): Promise<string> {
  const key = await importPKCS8(sa.private_key, 'RS256');
  const iat = Math.floor(nowMs / 1000);
  return new SignJWT({ uid, claims })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(sa.client_email)
    .setSubject(sa.client_email)
    .setAudience(CUSTOM_TOKEN_AUDIENCE)
    .setIssuedAt(iat)
    .setExpirationTime(iat + 3600)
    .sign(key);
}

let googleKeys: JWTVerifyGetKey | null = null;

/** Checks a Firebase ID token's signature, issuer, audience and expiry. Throws if any is wrong. */
export async function verifyFirebaseIdToken(idToken: string, projectId: string, getKey?: JWTVerifyGetKey): Promise<IdTokenClaims> {
  const keys = getKey ?? (googleKeys ??= createRemoteJWKSet(new URL(ID_TOKEN_JWKS_URL)));
  const { payload } = await jwtVerify(idToken, keys, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ['RS256'],
  });
  if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('ID token has no subject');
  return payload as IdTokenClaims;
}

// ---- Firebase Auth emulator (local development only; never on Vercel) ----
// The emulator issues and accepts unsigned tokens, as firebase-admin does with it.

export function usingAuthEmulator(): boolean {
  return !!process.env.FIREBASE_AUTH_EMULATOR_HOST && !process.env.VERCEL;
}

export function unsignedCustomToken(uid: string, claims: Record<string, unknown>): string {
  return new UnsecuredJWT({ uid, claims })
    .setIssuer('firebase-auth-emulator@example.com')
    .setSubject('firebase-auth-emulator@example.com')
    .setAudience(CUSTOM_TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('1h')
    .encode();
}

export function decodeEmulatorIdToken(idToken: string): IdTokenClaims {
  const payload = decodeJwt(idToken);
  if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('ID token has no subject');
  return payload as IdTokenClaims;
}
