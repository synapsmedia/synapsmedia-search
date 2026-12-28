import { readFileSync } from 'node:fs';
import { kb } from './kb.mts';

/** The tables of comparison.md, from what scripts/compare.mjs measured. */
interface Engine { ready: number; firstResults: number; nextResults: number; page: number; code: number; data: number; next: number }
interface Edition { posts: number; ghostIndex: number; engines: Record<string, Engine> }
const { site, words, contain, found, editions: [small, all] } = JSON.parse(readFileSync(new URL('../comparison.json', import.meta.url), 'utf8')) as {
  site: string; words: number; contain: Record<string, number>; found: Record<string, Record<string, { posts: number }>>; editions: [Edition, Edition];
};

const NAMES: [string, string][] = [['sodo', 'Ghost\'s own search'], ['ghost', 'sm-search, Ghost\'s index'], ['pagefind', 'sm-search, Pagefind'], ['service', 'sm-search, a service']];
const table = (head: string[], rows: string[][]) => [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
const perEngine = (head: string[], cells: (small: Engine, all: Engine) => string[]) => table(['', ...head], NAMES.map(([key, name]) => [name, ...cells(small.engines[key], all.engines[key])]));
const seconds = (ms: number) => (ms < 50 ? 'at once' : `${(ms / 1000).toFixed(1)} s`);
/** One number when the size of the site hardly matters. */
const further = (few: number, many: number) => (!many ? 'nothing' : many < few * 1.1 ? kb(many) : `${kb(few)} to ${kb(many)}`);
const first = ({ page, code, data }: Engine) => kb(page + code + data);

export const comparison: Record<string, string> = {
  COMPARED_SITE: `[${site}](https://${site})`,
  COMPARED_WORDS: String(words),
  POSTS_SMALL: String(small.posts),
  POSTS_ALL: String(all.posts),
  INDEX_SMALL: kb(small.ghostIndex),
  INDEX_ALL: kb(all.ghostIndex),
  DOWNLOAD_TABLE: perEngine(
    ['A page without a search', `First search, ${small.posts} posts`, `First search, ${all.posts} posts`, 'Each further search'],
    (few, many) => [kb(few.page), first(few), first(many), further(few.next, many.next)],
  ),
  SPEED_TABLE: perEngine(
    ['Ready to type', `First results, ${small.posts} posts`, `First results, ${all.posts} posts`, 'Next search'],
    (few, many) => [seconds(few.ready), seconds(few.firstResults), seconds(many.firstResults), seconds(few.nextResults)],
  ),
  FOUND_TABLE: table(
    ['Search for', 'Posts with it', ...NAMES.map(([, name]) => name)],
    Object.entries(contain).map(([query, posts]) => [`\`${query}\``, posts ? String(posts) : 'a typo', ...NAMES.map(([key]) => String(found[key][query].posts))]),
  ),
};
