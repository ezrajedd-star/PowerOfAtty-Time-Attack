import { useCallback, useEffect, useState } from 'react';
import { onIdTokenChanged, signInWithCustomToken, signInWithPopup, signOut as fbSignOut, type User } from 'firebase/auth';
import { ADMIN_EMAIL, auth, googleProvider } from '../firebase';
import type { Role } from '../types';

export interface AuthState {
  user: User | null;
  role: Role;
  /** passwordVersion baked into the operator's token; null for others. */
  pwv: number | null;
  ready: boolean;
}

export function roleFor(user: User | null, claims: Record<string, unknown>): Role {
  if (!user) return null;
  if (user.email && user.email.toLowerCase() === ADMIN_EMAIL && user.emailVerified) return 'admin';
  if (claims.role === 'operator') return 'operator';
  return null;
}

export function useAuth(passwordVersion: number | null) {
  const [state, setState] = useState<AuthState>({ user: null, role: null, pwv: null, ready: false });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(
    () =>
      onIdTokenChanged(auth, async user => {
        if (!user) return setState({ user: null, role: null, pwv: null, ready: true });
        const token = await user.getIdTokenResult();
        const role = roleFor(user, token.claims);
        setState({ user, role, pwv: typeof token.claims.pwv === 'number' ? token.claims.pwv : null, ready: true });
      }),
    [],
  );

  // The operator password changed: this device's operator token no longer works.
  useEffect(() => {
    if (state.role === 'operator' && passwordVersion !== null && state.pwv !== passwordVersion) {
      fbSignOut(auth).then(() => setNotice('The operator password was changed. Please sign in again.'));
    }
  }, [state.role, state.pwv, passwordVersion]);

  // A Google account that isn't the admin gets nothing from signing in.
  useEffect(() => {
    if (state.user && !state.role && state.user.providerData.some(p => p.providerId === 'google.com')) {
      fbSignOut(auth).then(() => setNotice(`${state.user?.email ?? 'That account'} is not the admin account.`));
    }
  }, [state.user, state.role]);

  const operatorLogin = useCallback(async (password: string) => {
    const res = await fetch('/api/operator-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.token) throw new Error(body.message || `Login failed (${res.status})`);
    await signInWithCustomToken(auth, body.token);
    setNotice(null);
  }, []);

  const adminLogin = useCallback(async () => {
    setNotice(null);
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signOut = useCallback(() => fbSignOut(auth), []);

  return { ...state, notice, setNotice, operatorLogin, adminLogin, signOut };
}

export async function adminFetch(path: string, body: unknown): Promise<unknown> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in as admin first');
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { message?: string }).message || `Request failed (${res.status})`);
  return data;
}
