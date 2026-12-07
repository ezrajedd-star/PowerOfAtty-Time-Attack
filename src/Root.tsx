import { lazy, Suspense } from 'react';
import { isFirebaseConfigured } from './firebaseConfig';

// Firebase modules are only loaded once a config exists.
const App = lazy(() => import('./App'));
const DisplayRoute = lazy(() => import('./DisplayRoute'));

export default function Root() {
  if (!isFirebaseConfigured) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
        <img src="/logo-lockup.webp" alt="Power of Atty by Ubec Mags" className="w-full" />
        <p className="text-lg font-bold text-white">Firebase is not configured yet</p>
        <p className="text-sm text-muted">Paste the Firebase web config into src/firebaseConfig.ts (see the README) and redeploy.</p>
      </div>
    );
  }
  const isDisplay = window.location.pathname.replace(/\/+$/, '') === '/display';
  return <Suspense fallback={null}>{isDisplay ? <DisplayRoute /> : <App />}</Suspense>;
}
