import { defineConfig } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

function staticRoutePages() {
  let outputDirectory;
  return {
    name: 'static-route-pages',
    apply: 'build',
    configResolved(config) { outputDirectory = resolve(config.root, config.build.outDir); },
    async closeBundle() {
      const html = await readFile(resolve(outputDirectory, 'index.html'), 'utf8');
      for (const page of ['dashboard', 'privacy', 'terms', 'delete-account']) {
        const directory = resolve(outputDirectory, page);
        await mkdir(directory, { recursive: true });
        // The no-JavaScript Meta fallback can't be gated by the script check, so drop it from the private dashboard.
        const pageHtml = page === 'dashboard' ? html.replace(/<noscript>.*?facebook\.com\/tr.*?<\/noscript>/s, '') : html;
        await writeFile(resolve(directory, 'index.html'), pageHtml);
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