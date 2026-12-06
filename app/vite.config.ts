import react from '@vitejs/plugin-react';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Local development without a deployed backend:
 *  - /group-assets/* is served from groups/<UG_GROUP>/assets
 *  - /config.json falls back to groups/<UG_GROUP>/group.json (unless public/config.json exists)
 * Then open http://localhost:5173/demo to see the passports with fake data.
 */
function devGroup(): Plugin {
  const group = process.env.UG_GROUP ?? 'example';
  const groupDir = resolve(__dirname, '..', 'groups', group);
  const types: Record<string, string> = { '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
  return {
    name: 'dev-group',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0]!;
        if (url.startsWith('/group-assets/')) {
          const file = normalize(join(groupDir, 'assets', decodeURIComponent(url.slice('/group-assets/'.length))));
          if (!file.startsWith(join(groupDir, 'assets')) || !existsSync(file)) return next();
          res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
          return res.end(readFileSync(file));
        }
        if (url === '/config.json' && !existsSync(resolve(__dirname, 'public', 'config.json'))) {
          const { aws: _aws, ...publicGroup } = JSON.parse(readFileSync(join(groupDir, 'group.json'), 'utf8'));
          res.setHeader('content-type', 'application/json');
          return res.end(
            JSON.stringify({ region: 'eu-west-1', apiUrl: '', userPoolId: 'eu-west-1_demo', userPoolClientId: 'demo', group: publicGroup }),
          );
        }
        next();
      });
    },
  };
}

// The group name, colours and art are NOT baked in at build time: the app reads
// /config.json (written by the CDK stack) so one build works for any user group.
export default defineConfig({
  plugins: [
    devGroup(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Passport',
        short_name: 'Passport',
        display: 'standalone',
        start_url: '/',
        background_color: '#0F172A',
        theme_color: '#0F172A',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
      workbox: { navigateFallbackDenylist: [/^\/admin/, /^\/config\.json$/] },
    }),
  ],
});
