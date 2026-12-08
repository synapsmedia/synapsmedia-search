// Seeds src/locales/<lang>.json from Ghost's sodo-search translations
// (@tryghost/i18n, MIT: packages/i18n/locales/<lang>/search.json in the Ghost repo).
// After that the files are ours: this adds missing locales and missing strings,
// never overwrites a string already translated here.
//
//   node scripts/import-ghost-locales.mjs <path to Ghost>/packages/i18n/locales
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const source = process.argv[2];
if (!source) {
  console.error('usage: node scripts/import-ghost-locales.mjs <Ghost>/packages/i18n/locales');
  process.exit(1);
}
const target = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'locales');

// Ghost's keys are the English sentences; ours are names (src/core/types.ts).
const KEYS = {
  'Search posts, tags and authors': 'searchPlaceholder',
  Cancel: 'cancel',
  'Clear search': 'clearSearch',
  Posts: 'posts',
  Authors: 'authors',
  Tags: 'tags',
  'Show more results': 'showMoreResults',
  'No matches found': 'noResults',
};

await mkdir(target, { recursive: true });
let added = 0;
for (const entry of await readdir(source, { withFileTypes: true })) {
  if (!entry.isDirectory() || entry.name === 'en') continue;
  const file = path.join(source, entry.name, 'search.json');
  if (!existsSync(file)) continue;
  const ghost = JSON.parse(await readFile(file, 'utf8'));

  const out = path.join(target, `${entry.name}.json`);
  const ours = existsSync(out) ? JSON.parse(await readFile(out, 'utf8')) : {};
  let changed = false;
  for (const [sentence, key] of Object.entries(KEYS)) {
    const text = ghost[sentence];
    if (typeof text === 'string' && text.trim() && !ours[key]) {
      ours[key] = text;
      changed = true;
    }
  }
  if (!changed || Object.keys(ours).length === 0) continue;
  await writeFile(out, `${JSON.stringify(ours, null, 2)}\n`);
  added += 1;
}
console.log(`${added} locale files written to ${path.relative(process.cwd(), target)}`);
