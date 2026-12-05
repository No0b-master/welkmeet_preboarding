import { defineConfig } from 'vite';
import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

function staticRoutePages() {
  let outputDirectory;
  return {
    name: 'static-route-pages',
    apply: 'build',
    configResolved(config) { outputDirectory = resolve(config.root, config.build.outDir); },
    async closeBundle() {
      for (const page of ['dashboard', 'privacy', 'terms']) {
        const directory = resolve(outputDirectory, page);
        await mkdir(directory, { recursive: true });
        await copyFile(resolve(outputDirectory, 'index.html'), resolve(directory, 'index.html'));
      }
    },
  };
}

export default defineConfig({
  base: process.env.SITE_BASE_PATH || '/',
  plugins: [staticRoutePages()],
  server: {
    allowedHosts: ['hemispheroidal-darcel-nonemanating.ngrok-free.dev'],
  },
});