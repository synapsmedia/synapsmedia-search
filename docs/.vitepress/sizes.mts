import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, posix } from 'node:path';
import { gzipSync } from 'node:zlib';

/**
 * What a visitor downloads, for the chart and the table in install.md: measured from the files of
 * this build and of the sodo-search in package.json, so that they are never out of date.
 */
const dist = join(import.meta.dirname, '../../dist');
const pagefind = join(import.meta.dirname, '../public/sample/index');
const sodo = dirname(createRequire(import.meta.url).resolve('@tryghost/sodo-search/package.json'));

const gzip = (path: string) => gzipSync(readFileSync(path), { level: 9 }).length;

/** The files of dist/ that these load, themselves included; not what they import() later. */
function withImports(entries: string[], seen = new Set<string>()): Set<string> {
  for (const file of entries) {
    if (seen.has(file)) continue;
    seen.add(file);
    const code = readFileSync(join(dist, file), 'utf8');
    withImports([...code.matchAll(/(?:from|import)\s*["'](\.{1,2}\/[^"']+)["']/g)].map(([, path]) => posix.join(posix.dirname(file), path)), seen);
  }
  return seen;
}

/** By adapter: what comes when search opens. With a language, as most of them have a file. */
export const files = Object.fromEntries(['ghost', 'pagefind'].map((name) => [name, [...withImports(['search.js', `adapters/${name}.js`, 'locales/tr.js'])]])) as Record<'ghost' | 'pagefind', string[]>;
export const PAGEFIND_FILES = ['pagefind.js', 'pagefind-worker.js', 'wasm.en.pagefind'];

const sum = (folder: string, names: string[]) => names.reduce((total, name) => total + gzip(join(folder, name)), 0);
const engine = sum(pagefind, PAGEFIND_FILES);

export const sizes = {
  ours: { page: gzip(join(dist, 'loader-ghost.js')), open: sum(dist, files.ghost) },
  pagefind: { page: gzip(join(dist, 'loader-pagefind.js')), open: sum(dist, files.pagefind) + engine, engine },
  ghost: { page: gzip(join(sodo, 'umd/sodo-search.min.js')), open: gzip(join(sodo, 'umd/main.css')) },
  ghostVersion: JSON.parse(readFileSync(join(sodo, 'package.json'), 'utf8')).version as string,
};
export type Sizes = typeof sizes;
