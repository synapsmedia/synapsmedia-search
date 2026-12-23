// Sizes of dist/ (gzip), and what a visitor downloads on each path, against budgets.
// Fails (exit 1) when over a budget.
//
//   npm run build && node scripts/size-report.mjs
import { readFile, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const KB = 1024;

const gzip = new Map();
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (entry.name.endsWith('.js')) gzip.set(path.relative(dist, full), gzipSync(await readFile(full), { level: 9 }).length);
  }
}
await walk(dist);

/** A module and everything it imports, statically or with import() of a literal path. */
async function closure(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const code = await readFile(path.join(dist, file), 'utf8');
  for (const [, spec] of code.matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)) {
    await closure(path.relative(dist, path.resolve(path.dirname(path.join(dist, file)), spec)), seen);
  }
  return seen;
}
const sum = (files) => [...files].reduce((total, file) => total + (gzip.get(file) ?? 0), 0);
const kb = (bytes) => `${(bytes / KB).toFixed(1)} KB`;

const core = await closure('search.js');
const paths = [
  { name: 'page load (loader only)', files: new Set(['loader-ghost.js']), budget: 3 * KB },
  { name: 'dialog (search.js and its chunks)', files: core, budget: 15 * KB },
  {
    name: 'first search, Ghost adapter + locale',
    files: new Set(['loader-ghost.js', ...core, ...(await closure('adapters/ghost.js')), 'locales/tr.js']),
    budget: 35 * KB,
  },
  {
    // The Ghost fallback is a separate import(), loaded only when needed: not counted.
    name: 'first search, Synaps Media adapter + locale',
    files: new Set(['loader-synapsmedia.js', ...core, 'adapters/synapsmedia.js', 'locales/tr.js']),
    budget: 25 * KB,
  },
  {
    // Not counted: the Ghost fallback, and Pagefind's own files, which come with the index
    // (about 85 KB, most of it WebAssembly, then the pieces of the index a search needs).
    name: 'first search, Pagefind adapter + locale',
    files: new Set(['loader-pagefind.js', ...core, 'adapters/pagefind.js', 'locales/tr.js']),
    budget: 25 * KB,
  },
];

console.log('gzip sizes:');
for (const [file, size] of [...gzip].filter(([f]) => !f.startsWith('locales/')).sort()) console.log(`  ${file.padEnd(40)} ${kb(size)}`);
const locales = [...gzip].filter(([f]) => f.startsWith('locales/')).map(([, s]) => s);
console.log(`  locales/*.js (${locales.length})${' '.repeat(22)} ${kb(Math.max(...locales))} at most`);

let over = false;
console.log('\npaths:');
for (const { name, files, budget } of paths) {
  const total = sum(files);
  const ok = total <= budget;
  over ||= !ok;
  console.log(`  ${ok ? 'ok  ' : 'OVER'} ${name.padEnd(44)} ${kb(total).padStart(8)} / ${kb(budget)}`);
}
if (over) process.exit(1);
