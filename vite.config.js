import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.SITE_BASE_PATH || '/',
  server: {
    allowedHosts: ['hemispheroidal-darcel-nonemanating.ngrok-free.dev'],
  },
});