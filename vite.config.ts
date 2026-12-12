import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Dev only: serve /api/* from the same handlers the Vercel Functions use.
// Reads FIREBASE_SERVICE_ACCOUNT / ADMIN_EMAIL from .env.local (never bundled for the browser).
function devApi(env: Record<string, string>): Plugin {
  const routes: Record<string, string> = {
    '/api/operator-login': 'handleOperatorLogin',
    '/api/admin/set-operator-password': 'handleSetOperatorPassword',
  };
  return {
    name: 'dev-api',
    configureServer(server) {
      for (const key of ['FIREBASE_SERVICE_ACCOUNT', 'ADMIN_EMAIL']) {
        if (env[key] && !process.env[key]) process.env[key] = env[key];
      }
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        const handlerName = routes[path];
        if (!handlerName) return next();
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          if (!headers.has('x-forwarded-for')) headers.set('x-forwarded-for', req.socket.remoteAddress ?? 'local');
          const request = new Request(`http://localhost${req.url}`, {
            method: req.method,
            headers,
            body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
          });
          const mod = await server.ssrLoadModule('/server/handlers.ts');
          const response: Response = await mod[handlerName](request);
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          console.error(err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'INTERNAL', message: 'Dev server error' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  // Shown in Admin, to tell which version a device is running.
  const sha = (process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev').slice(0, 7);
  const built = new Date().toISOString().slice(0, 16).replace('T', ' ');
  return {
    define: { __APP_VERSION__: JSON.stringify(`${sha} · built ${built} UTC`) },
    plugins: [
      react(),
      tailwindcss(),
      devApi(env),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: ['favicon.ico', 'favicon.png', 'apple-touch-icon.png', 'logo-lockup.webp', 'logo-ubec-mags.webp'],
        manifest: {
          name: 'Power of Atty Timing',
          short_name: 'Power of Atty',
          description: 'Live Time Attack results for Power of Atty by Ubec Mags.',
          theme_color: '#0A0A0B',
          background_color: '#0A0A0B',
          display: 'standalone',
          start_url: '/',
          icons: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,webp,woff2}'],
          navigateFallbackDenylist: [/^\/api\//],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        },
      }),
    ],
    build: { chunkSizeWarningLimit: 1000 },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
    },
  };
});
