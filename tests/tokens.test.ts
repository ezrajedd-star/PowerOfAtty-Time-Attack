import { generateKeyPairSync } from 'node:crypto';
import { createLocalJWKSet, exportJWK, importPKCS8, jwtVerify, SignJWT, type JWK } from 'jose';
import { describe, expect, it } from 'vitest';
import { CUSTOM_TOKEN_AUDIENCE, signCustomToken, verifyFirebaseIdToken } from '../server/tokens';

function keyPair() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { pem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publicKey };
}

const sa = (pem: string) => ({ project_id: 'power-of-atty', client_email: 'firebase-adminsdk@power-of-atty.iam.gserviceaccount.com', private_key: pem });

describe('custom tokens', () => {
  it('are RS256 JWTs signed by the service account with the Firebase claims', async () => {
    const { pem, publicKey } = keyPair();
    const token = await signCustomToken(sa(pem), 'operator', { role: 'operator', pwv: 3 }, Date.UTC(2026, 11, 9));
    const { payload, protectedHeader } = await jwtVerify(token, publicKey, { currentDate: new Date(Date.UTC(2026, 11, 9, 0, 30)) });
    expect(protectedHeader.alg).toBe('RS256');
    expect(payload.iss).toBe(sa(pem).client_email);
    expect(payload.sub).toBe(sa(pem).client_email);
    expect(payload.aud).toBe(CUSTOM_TOKEN_AUDIENCE);
    expect(payload.uid).toBe('operator');
    expect(payload.claims).toEqual({ role: 'operator', pwv: 3 });
    expect(payload.exp! - payload.iat!).toBe(3600);
  });
});

describe('ID token check', () => {
  const now = Math.floor(Date.now() / 1000);
  async function setup() {
    const { pem, publicKey } = keyPair();
    const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
    const getKey = createLocalJWKSet({ keys: [jwk] });
    const key = await importPKCS8(pem, 'RS256');
    const sign = (over: { iss?: string; aud?: string; exp?: number; kid?: string } = {}) =>
      new SignJWT({ email: 'ezrajedd@gmail.com', email_verified: true })
        .setProtectedHeader({ alg: 'RS256', kid: over.kid ?? 'k1' })
        .setIssuer(over.iss ?? 'https://securetoken.google.com/power-of-atty')
        .setAudience(over.aud ?? 'power-of-atty')
        .setSubject('uid-123')
        .setIssuedAt(now - 60)
        .setExpirationTime(over.exp ?? now + 3600)
        .sign(key);
    return { getKey, sign };
  }

  it('accepts a valid token and returns its claims', async () => {
    const { getKey, sign } = await setup();
    const claims = await verifyFirebaseIdToken(await sign(), 'power-of-atty', getKey);
    expect(claims).toMatchObject({ sub: 'uid-123', email: 'ezrajedd@gmail.com', email_verified: true });
  });

  it('rejects another project, an expired token and a forged signature', async () => {
    const { getKey, sign } = await setup();
    await expect(verifyFirebaseIdToken(await sign({ aud: 'other-project' }), 'power-of-atty', getKey)).rejects.toThrow();
    await expect(verifyFirebaseIdToken(await sign({ iss: 'https://securetoken.google.com/other' }), 'power-of-atty', getKey)).rejects.toThrow();
    await expect(verifyFirebaseIdToken(await sign({ exp: now - 10 }), 'power-of-atty', getKey)).rejects.toThrow();
    const forger = await setup();
    await expect(verifyFirebaseIdToken(await forger.sign(), 'power-of-atty', getKey)).rejects.toThrow();
  });
});
