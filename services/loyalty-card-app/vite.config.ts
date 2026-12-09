import react from '@vitejs/plugin-react';
import { devGroup } from '@ug-platform/web-common/vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// The group name, colours and art are NOT baked in at build time: the app reads
// /config.json (written by infra/, the service's CDK app) so one build works for any user group.
export default defineConfig({
  plugins: [
    devGroup(__dirname),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Loyalty Card',
        short_name: 'Loyalty Card',
        display: 'standalone',
        start_url: '/',
        background_color: '#0F172A',
        theme_color: '#0F172A',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
      workbox: { navigateFallbackDenylist: [/^\/config\.json$/] },
    }),
  ],
});
