// Builds dist/ in two passes:
//
//   1. ES modules, sharing chunks: search.js (the dialog), start.js (the loader as a
//      module), adapters/<name>.js, locales/<lang>.js, pagefind-record.js (for
//      whoever builds a Pagefind index), stop-words.js and stop-words/<lang>.js, plus
//      chunks/*-[hash].js.
//      Also dist/labels.json, every locale's strings plus the built-in English, and
//      dist/stop-words.json, every list of stop words: for tools that show a site's
//      defaults (one file, no module loading).
//   2. One classic script per loader (loader.js, loader-<adapter>.js). Ghost writes its
//      search tag as a plain <script>, which can't hold `import` statements, so these
//      are self-contained and reach the modules above with import().
//
// Inside one version everything has a stable name, except the hashed chunks.
import { build } from 'vite';
import { transform } from 'esbuild';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const locales = (await readdir(path.join(root, 'src/locales')))
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.slice(0, -'.json'.length))
  .sort();
const stopWords = (await readdir(path.join(root, 'src/stop-words'))).map((file) => file.slice(0, -'.json'.length)).sort();

export const ADAPTERS = ['ghost', 'pagefind'];
export const LOADERS = ['loader', ...ADAPTERS.map((name) => `loader-${name}`)];

// ES2022: class private fields stay native instead of WeakMap helpers. Every
// browser with dynamic import() of modules and <dialog> has them.
const TARGET = 'es2022';

// Vite's library mode leaves whitespace in ES output (for downstream bundlers).
// These files go to browsers as they are, so minify them fully.
const minifyModules = {
  name: 'minify-modules',
  async renderChunk(code) {
    const result = await transform(code, { minify: true, format: 'esm', target: TARGET });
    return { code: result.code, map: null };
  },
};

const shared = {
  root,
  configFile: false,
  logLevel: 'warn',
  define: { __LOCALES__: JSON.stringify(locales) },
  json: { namedExports: false },
  resolve: {
    // FlexSearch's compact build: the Document, Encoder and Charset the Ghost adapter
    // uses, without workers and storage (28 KB instead of 51 KB, same results).
    alias: [{ find: /^flexsearch$/, replacement: path.join(root, 'node_modules/flexsearch/dist/flexsearch.compact.module.min.js') }],
  },
};

console.log(`Building the modules (${ADAPTERS.length} adapters, ${locales.length} locales)…`);
// Library mode: unlike app mode, it leaves import() alone (no preload helper that
// assumes the files sit at the site's root).
await build({
  ...shared,
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: TARGET,
    minify: 'esbuild',
    lib: {
      entry: {
        search: 'src/entries/search.ts',
        start: 'src/entries/start.ts',
        'pagefind-record': 'src/entries/pagefind-record.ts',
        'stop-words': 'src/entries/stop-words.ts',
        ...Object.fromEntries(ADAPTERS.map((name) => [`adapters/${name}`, `src/adapters/${name}/index.ts`])),
        ...Object.fromEntries(locales.map((name) => [`locales/${name}`, `src/locales/${name}.json`])),
        ...Object.fromEntries(stopWords.map((name) => [`stop-words/${name}`, `src/stop-words/${name}.json`])),
      },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
    },
    rollupOptions: {
      output: { chunkFileNames: 'chunks/[name]-[hash].js' },
      plugins: [minifyModules],
    },
  },
});

// The built-in English comes from src/core/i18n.ts, which imports only types, so its
// stripped JavaScript runs on its own.
const i18n = await transform(await readFile(path.join(root, 'src/core/i18n.ts'), 'utf8'), { loader: 'ts', format: 'esm' });
const { DEFAULT_LABELS } = await import(`data:text/javascript,${encodeURIComponent(i18n.code)}`);
const labels = { en: DEFAULT_LABELS };
for (const name of locales) {
  labels[name] = JSON.parse(await readFile(path.join(root, 'src/locales', `${name}.json`), 'utf8'));
}
await writeFile(path.join(root, 'dist/labels.json'), JSON.stringify(labels));

const lists = {};
for (const name of stopWords) lists[name] = JSON.parse(await readFile(path.join(root, 'src/stop-words', `${name}.json`), 'utf8'));
await writeFile(path.join(root, 'dist/stop-words.json'), JSON.stringify(lists));

for (const name of LOADERS) {
  console.log(`Building ${name}.js…`);
  await build({
    ...shared,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      target: TARGET,
      minify: 'esbuild',
      lib: {
        entry: `src/entries/${name}.ts`,
        name: 'SynapsMediaSearchLoader',
        formats: ['iife'],
        fileName: () => `${name}.js`,
      },
    },
  });
}
