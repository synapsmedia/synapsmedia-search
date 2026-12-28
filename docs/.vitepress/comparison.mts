import { readFileSync } from 'node:fs';
import { kb } from './kb.mts';

/** The tables of comparison.md, from what scripts/compare.mjs measured. */
interface Engine { ready: number; firstResults: number; nextResults: number; page: number; code: number; data: number; next: number; found: Record<string, { posts: number }> }
const { engines, contain, ...site } = JSON.parse(readFileSync(new URL('../comparison.json', import.meta.url), 'utf8')) as {
  posts: number; words: number; ghostIndex: { excerpts500: number; excerpts150: number }; contain: Record<string, number>; engines: Record<string, Engine>;
};

const NAMES: [string, string][] = [['sodo', 'Ghost\'s own search'], ['ghost', 'sm-search, Ghost\'s index'], ['pagefind', 'sm-search, Pagefind'], ['service', 'sm-search, a service']];
const table = (head: string[], rows: string[][]) => [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
const perEngine = (head: string[], cells: (engine: Engine) => string[]) => table(['', ...head], NAMES.map(([key, name]) => [name, ...cells(engines[key])]));
const seconds = (ms: number) => (ms < 50 ? 'at once' : `${(ms / 1000).toFixed(1)} s`);

export const comparison: Record<string, string> = {
  COMPARED_POSTS: String(site.posts),
  COMPARED_WORDS: String(site.words),
  PER_POST_LONG: `${(site.ghostIndex.excerpts500 / site.posts / 1024).toFixed(2)} KB`,
  PER_POST_SHORT: `${(site.ghostIndex.excerpts150 / site.posts / 1024).toFixed(2)} KB`,
  DOWNLOAD_TABLE: perEngine(['Every page', 'First search', 'Together', 'Each further search'], ({ page, code, data, next }) => [kb(page), kb(code + data), kb(page + code + data), next ? kb(next) : 'nothing']),
  SPEED_TABLE: perEngine(['Ready to type', 'First results', 'Results of the next search'], ({ ready, firstResults, nextResults }) => [seconds(ready), seconds(firstResults), seconds(nextResults)]),
  FOUND_TABLE: table(
    ['Search for', 'Posts with it', 'Ghost\'s own search', 'sm-search, Ghost\'s index', 'sm-search, Pagefind', 'sm-search, a service'],
    Object.entries(contain).map(([query, posts]) => [`\`${query}\``, posts ? String(posts) : 'a typo', ...NAMES.map(([key]) => String(engines[key].found[query].posts))]),
  ),
};
