import react from '@vitejs/plugin-react';
import { devGroup } from '@ug-platform/web-common/vite';
import { defineConfig } from 'vite';

// Its own CloudFront distribution (infra/), separate from the member app.
export default defineConfig({
  plugins: [devGroup(__dirname), react()],
  server: { port: 5174 },
});
