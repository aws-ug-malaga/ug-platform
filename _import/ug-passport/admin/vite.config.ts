import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Served from /admin/ on the same CloudFront distribution as the member app.
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: { port: 5174 },
});
