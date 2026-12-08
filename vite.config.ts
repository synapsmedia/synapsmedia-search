import { defineConfig } from 'vite';
import { readdirSync } from 'node:fs';

// Dev server for the demo only. dist/ is built by scripts/build.mjs.
const locales = readdirSync(new URL('./src/locales', import.meta.url))
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.slice(0, -'.json'.length));

export default defineConfig({
  root: 'demo',
  define: { __LOCALES__: JSON.stringify(locales) },
  // As in scripts/build.mjs: FlexSearch's compact build.
  resolve: {
    alias: [{ find: /^flexsearch$/, replacement: new URL('./node_modules/flexsearch/dist/flexsearch.compact.module.min.js', import.meta.url).pathname }],
  },
  server: {
    host: true,
  },
});
