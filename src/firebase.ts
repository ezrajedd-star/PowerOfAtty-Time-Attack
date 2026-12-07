import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';

export const app = initializeApp(firebaseConfig);

// Offline cache: track Wi-Fi is patchy, so operator writes queue and replay.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Keep in step with firestore.rules and the server's ADMIN_EMAIL.
export const ADMIN_EMAIL = 'ezrajedd@gmail.com';

export const SITE_URL = 'https://powerofatty.vercel.app';
