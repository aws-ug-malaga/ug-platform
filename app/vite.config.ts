import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// The group name, colours and logo are NOT baked in at build time: the app reads
// /config.json (written by the CDK stack) so one build works for any user group.
export default defineConfig({
  plugins: [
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
