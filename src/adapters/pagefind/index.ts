import type { AdapterEnv, FilterSuggestion, FilterValue, HighlightRanges, LoadMoreResult, SearchAdapter, SearchContext, SearchItem, SearchResponse, SearchSection } from '../../core/types';
import { fold, matchRanges, trimExcerptToMatch } from '../../core/highlight';
import { withoutStopWords } from '../../core/stop-words';
import { decodeDate, markDotlessI, showDotlessI } from './record';
import { filterCandidates, type FilterCounts } from './suggest';

/**
 * Adapter for a Pagefind index (https://pagefind.app): full-text search from static
 * files, with no server. Pagefind's own script (`<index>/pagefind.js`) is part of the
 * index and always matches its version, so it isn't bundled here.
 *
 * Build the index with `pagefindRecord()` (./record.ts) for sections, badges and images.
 * An index Pagefind made from a site's HTML works too: all its results are listed as posts.
 *
 * A folder can also hold several indexes, searched as one: `indexes.json` names their
 * folders, `{ "indexes": ["a1b2/", "c3d4/"] }`. Whoever builds them can then rebuild one part
 * of a large site, and can put each build in a new folder: only `indexes.json` changes in place.
 * Divide the posts by date, and name the index with the newest first: "Newest first" follows that order.
 *
 * Records with a date, tags and authors can be filtered by them (see suggest.ts).
 *
 * Falls back to Ghost's own search when the index can't be loaded or searched. The Ghost
 * adapter is downloaded only then.
 */
export interface PagefindAdapterOptions {
  /** The folder Pagefind wrote, or the one with `indexes.json`, e.g. `https://example.com/pagefind/`. */
  index: string;
  /** What the records' paths are relative to. */
  siteUrl: string;
  /** Ghost fallback (data-sodo-search / data-key), with what it leaves out as the index does. */
  ghostFallback?: { adminUrl: string; apiKey: string; exclude?: string };
  /**
   * Words to leave out of a search that has others: the language of a built-in list (`en`, see
   * STOP_WORDS), words of your own, or a function that gets them, called when the adapter starts.
   * The first search waits for it; if it fails, no word is left out.
   */
  stopWords?: string | string[] | (() => string[] | Promise<string[]>);
}

/** The built-in lists, each a file of its own that is only downloaded when it's used. */
const STOP_WORDS: Record<string, () => Promise<{ default: string[] }>> = {
  de: () => import('../../stop-words/de.json'),
  en: () => import('../../stop-words/en.json'),
  es: () => import('../../stop-words/es.json'),
  fr: () => import('../../stop-words/fr.json'),
  it: () => import('../../stop-words/it.json'),
  nl: () => import('../../stop-words/nl.json'),
  pt: () => import('../../stop-words/pt.json'),
  tr: () => import('../../stop-words/tr.json'),
};

async function loadStopWords(from: PagefindAdapterOptions['stopWords']): Promise<string[]> {
  try {
    if (typeof from !== 'string') return (typeof from === 'function' ? await from() : from) ?? [];
    const language = from.toLowerCase().split(/[-_]/)[0];
    if (!language) return [];
    if (!Object.hasOwn(STOP_WORDS, language)) throw new Error(`there is no list for "${from}", only for ${Object.keys(STOP_WORDS).join(', ')}`);
    return (await STOP_WORDS[language]()).default;
  } catch (error) {
    console.warn('[synapsmedia-search] searching without stop words:', error);
    return [];
  }
}

// The parts of Pagefind's browser API used here.
interface PagefindData {
  url: string;
  raw_url?: string;
  /** The record's whole text. */
  content: string;
  /** Around the match, with <mark> tags; `<` and `>` in the text itself are escaped. */
  excerpt: string;
  meta: Record<string, string | undefined>;
  filters: Record<string, string[] | undefined>;
}
interface PagefindResult {
  id: string;
  score: number;
  data(): Promise<PagefindData>;
}
interface PagefindModule {
  options(options: IndexOptions): Promise<void>;
  init(): Promise<void>;
  mergeIndex(folder: string, options: IndexOptions): Promise<void>;
  /** Every filter of the index, with how many records have each value. */
  filters(): Promise<FilterCounts>;
  /** Without a query, all records that pass the filters. `filters` in the answer: how many of the results have each value. */
  search(query: string | null, options?: { filters?: Where; sort?: Record<string, 'asc' | 'desc'> }): Promise<{
    results: PagefindResult[];
    filters: FilterCounts;
  }>;
}
interface IndexOptions {
  ranking?: { metaWeights?: Record<string, number> };
  /** A filter that all of an index's records get. */
  mergeFilter?: Record<string, string>;
}
type Where = Record<string, { any: string[] }>;

/** Next to the posts. */
const SIDE_SECTIONS = [
  { id: 'authors', kind: 'author' },
  { id: 'tags', kind: 'tag' },
];

/** How many of the best pages can go first for their title (see #titledFirst). */
const TITLED_PAGES = 3;

/**
 * What a match in each field of `meta` counts for, next to 1 for a word in the text; an index
 * without one of them ignores its weight. The title's is high enough to put title matches
 * first (Pagefind's own is 5). Pagefind searches image URLs and dates like any other field: at 0 such
 * a match scores 0 (see #matches).
 */
const META_WEIGHTS = { title: 10, excerpt: 3, tags: 3, authors: 2, image: 0, date: 0 };

/** Matched results whose text hasn't been downloaded yet, per section. */
interface Pending {
  query: string;
  /** What was searched for: the query without its stop words. */
  words: string;
  /** By date, a group per index, since strays are a matter of one index (see isStray). Else one group. */
  groups: PagefindResult[][];
}
interface Found {
  id: string;
  groups: PagefindResult[][];
  includesPages?: boolean;
}

export class PagefindAdapter implements SearchAdapter {
  #index: string;
  #siteUrl: string;
  #ghostFallback?: PagefindAdapterOptions['ghostFallback'];
  #pagefind: Promise<PagefindModule>;
  #stopWords: Promise<string[]>;
  #fallback: SearchAdapter | null = null;
  #ctx: SearchContext | null = null;
  #pending = new Map<string, Pending>();
  #counts?: Promise<FilterCounts>;
  #parts = 1;

  get name(): string {
    return this.#fallback?.name ?? 'pagefind';
  }

  /**
   * Every search downloads the texts it shows, so wait for a pause in the typing: at 100 ms there was
   * a search for nearly every letter, and more text for half a word than for the word. 0 on the Ghost fallback.
   */
  get debounce(): number | undefined {
    return this.#fallback ? this.#fallback.debounce : 250;
  }

  constructor(options: PagefindAdapterOptions) {
    this.#index = withSlash(options.index);
    this.#siteUrl = withSlash(options.siteUrl);
    this.#ghostFallback = options.ghostFallback;
    // Started now, so it runs while the dialog itself downloads.
    this.#pagefind = this.#start();
    this.#pagefind.catch(() => {}); // handled in init()
    this.#stopWords = loadStopWords(options.stopWords);
  }

  async #start(): Promise<PagefindModule> {
    const [main, ...others] = await this.#folders();
    const pagefind = (await import(/* @vite-ignore */ `${main}pagefind.js`)) as PagefindModule;
    const ranking = { metaWeights: META_WEIGHTS };
    await pagefind.options({ ranking });
    await pagefind.init();
    if (others.length) {
      // Pagefind only ranks across indexes. To list them one after the other, `part` tells them apart.
      await pagefind.options({ mergeFilter: { part: '0' } });
      await Promise.all(others.map((folder, i) => pagefind.mergeIndex(folder, { ranking, mergeFilter: { part: String(i + 1) } })));
      this.#parts += others.length;
    }
    return pagefind;
  }

  /** The indexes to search: those `indexes.json` names, or without one, the folder itself. */
  async #folders(): Promise<string[]> {
    const manifest = `${this.#index}indexes.json`;
    const res = await fetch(manifest);
    if (res.status === 404) return [this.#index];
    if (!res.ok) throw new Error(`${manifest} answered ${res.status}`);
    const { indexes } = (await res.json()) as { indexes?: string[] };
    if (!indexes?.length) throw new Error(`${manifest} names no indexes`);
    return indexes.map((folder) => withSlash(new URL(folder, manifest).href));
  }

  async init(ctx: SearchContext): Promise<void> {
    this.#ctx = ctx;
    try {
      await this.#pagefind;
    } catch (error) {
      if (!(await this.#activateFallback(ctx))) throw error;
    }
  }

  async #activateFallback(ctx: SearchContext): Promise<boolean> {
    if (!this.#ghostFallback) return false;
    const { GhostAdapter } = await import('../ghost/index');
    const fallback = new GhostAdapter(this.#ghostFallback);
    await fallback.init(ctx);
    this.#fallback = fallback;
    return true;
  }

  /** An index carries its images; only the Ghost fallback looks them up. */
  async resolveImages(items: SearchItem[], ctx: SearchContext): Promise<Record<string, string | null>> {
    return this.#fallback?.resolveImages ? this.#fallback.resolveImages(items, ctx) : {};
  }

  async search(query: string, ctx: SearchContext): Promise<SearchResponse> {
    if (this.#fallback) return this.#fallback.search(query, ctx);
    try {
      return await this.#searchIndex(query, ctx);
    } catch (error) {
      // The index is broken or gone: Ghost's own search for the rest of the visit.
      if (ctx.signal.aborted || !(await this.#activateFallback(this.#ctx ?? ctx))) throw error;
      return this.#fallback!.search(query, ctx);
    }
  }

  async #searchIndex(query: string, ctx: SearchContext): Promise<SearchResponse> {
    const pagefind = await this.#pagefind;
    const counts = await (this.#counts ??= this.#countPosts(pagefind));
    const stopWords = await this.#stopWords;
    const words = withoutStopWords(query, stopWords);
    // The searches only read what is in memory by now, or the same pieces of the index.
    const [found, offer, available] = await Promise.all([
      this.#find(pagefind, query, words, ctx, counts),
      this.#suggest(pagefind, query, ctx, counts, stopWords).catch(() => undefined), // results matter more
      this.#available(pagefind, ctx.filters, counts),
    ]);
    ctx.signal.throwIfAborted(); // a newer query is running: don't download this one's results

    const pending = new Map<string, Pending>(found.map(({ id, groups }) => [id, { query, words, groups }]));
    const pages = await Promise.all(found.map(({ id }) => this.#nextPage(pending.get(id)!, pageSize(ctx))));
    ctx.signal.throwIfAborted();

    this.#pending = pending;
    this.#offered = (kind, value) => !!available[kind]?.[value] && !ctx.filters.some((filter) => filter.id === kind && filter.value === value);
    const sections = found.map(({ id, includesPages }, i): SearchSection => ({
      id,
      includesPages,
      items: pages[i].items.map((item) => this.#withFilter(item)),
      hasMore: pages[i].hasMore,
      canSortByDate: id === 'posts' && !!counts.year,
    }));
    return { query, sections, suggestion: offer };
  }

  /** How many posts each filter has: `filters()` counts the pages too. */
  async #countPosts(pagefind: PagefindModule): Promise<FilterCounts> {
    const all = await pagefind.filters();
    if (!all.kind) return all;
    const { filters } = await pagefind.search(null, { filters: whereOf([], all) });
    return { ...filters, kind: all.kind };
  }

  /** Whether a tag's or an author's line offers it as a filter. */
  #offered: (kind: string, value: string) => boolean = () => false;

  #withFilter(item: SearchItem): SearchItem {
    if (this.#offered(item.type, item.title)) item.filter = { id: item.type, value: item.title, image: item.image };
    return item;
  }

  /** The matches of each section, best or newest first. `query` is `typed` without its stop words. */
  async #find(pagefind: PagefindModule, typed: string, query: string, ctx: SearchContext, counts: FilterCounts): Promise<Found[]> {
    const posts = async (): Promise<Found> => {
      if (counts.year && (ctx.newestFirst || !query.trim())) return { id: 'posts', groups: await this.#newest(pagefind, query, ctx.filters, counts) };
      // Filters and dates are about posts: next to those, pages would only be in the way.
      const includesPages = !!query.trim() && !ctx.filters.length && !!counts.kind?.page && !ctx.hiddenSections?.includes('pages');
      const group = includesPages ? await this.#postsAndPages(pagefind, typed, query, ctx) : await this.#posts(pagefind, query, ctx.filters, counts);
      return { id: 'posts', groups: [group], includesPages };
    };
    // Without a query, everything would match. An index without kinds, made from a site's HTML: everything is a post.
    if (!query.trim() || !counts.kind) return [await posts()];
    const side = SIDE_SECTIONS.map(async ({ id, kind }) => ({ id, groups: [await this.#matches(pagefind, query, { kind: { any: [kind] } })] }));
    return Promise.all([...side, posts()]);
  }

  /** Posts and pages in one list, the best first. */
  async #postsAndPages(pagefind: PagefindModule, typed: string, query: string, ctx: SearchContext): Promise<PagefindResult[]> {
    const [all, pages] = await Promise.all([['post', 'page'], ['page']].map((any) => this.#matches(pagefind, query, { kind: { any } })));
    ctx.signal.throwIfAborted();
    // These texts are needed anyway: don't let them wait for the pages' titles. Pagefind downloads each only once.
    void Promise.allSettled(all.slice(0, pageSize(ctx)).map((result) => result.data()));
    return this.#titledFirst(all, pages, [typed, query]);
  }

  /** "About" is most likely meant for the page of that name, not for the posts with "about" in their titles. */
  async #titledFirst(all: PagefindResult[], pages: PagefindResult[], queries: string[]): Promise<PagefindResult[]> {
    const best = pages.slice(0, TITLED_PAGES);
    const loaded = await Promise.allSettled(best.map((page) => page.data()));
    const titled = new Set(best.filter((_, i) => {
      const entry = loaded[i];
      return entry.status === 'fulfilled' && queries.some((query) => startsWithWords(showDotlessI(entry.value.meta.title ?? ''), query));
    }).map(({ id }) => id));
    return [...all.filter(({ id }) => titled.has(id)), ...all.filter(({ id }) => !titled.has(id))];
  }

  async #matches(pagefind: PagefindModule, query: string, filters: Where): Promise<PagefindResult[]> {
    const { results } = await pagefind.search(query.trim() ? markDotlessI(query) : null, { filters });
    // 0: only in an image's URL (see META_WEIGHTS).
    return query.trim() ? results.filter((result) => result.score > 0) : results;
  }

  #posts(pagefind: PagefindModule, query: string, chosen: readonly FilterValue[], counts: FilterCounts): Promise<PagefindResult[]> {
    return this.#matches(pagefind, query, whereOf(chosen, counts));
  }

  /** The posts by date, per index. In a sorted answer the scores say nothing, so the matches come from an unsorted one. */
  async #newest(pagefind: PagefindModule, query: string, chosen: readonly FilterValue[], counts: FilterCounts): Promise<PagefindResult[][]> {
    const matches = new Set((await this.#posts(pagefind, query, chosen, counts)).map(({ id }) => id));
    const where = whereOf(chosen, counts);
    const parts = await Promise.all(
      Array.from({ length: this.#parts }, (_, i) =>
        pagefind.search(query.trim() ? markDotlessI(query) : null, {
          filters: this.#parts > 1 ? { ...where, part: { any: [String(i)] } } : where,
          sort: { date: 'desc' },
        }),
      ),
    );
    return parts.map(({ results }) => results.filter(({ id }) => matches.has(id)));
  }

  /** The best filter for the end of the query that leaves results, counted as accepting it would. */
  async #suggest(pagefind: PagefindModule, query: string, { filters }: SearchContext, counts: FilterCounts, stopWords: string[]): Promise<FilterSuggestion | undefined> {
    for (const candidate of filterCandidates(query, counts, filters).slice(0, 3)) {
      const { id, value } = candidate;
      const rest = withoutStopWords(candidate.query, stopWords);
      const results = await this.#posts(pagefind, rest, [...filters.filter((filter) => filter.id !== id), candidate], counts);
      // The best one is a stray only when they all are.
      if (!results.length || (rest && !(await this.#load(results.slice(0, 1), rest)).length)) continue;
      return { ...candidate, image: id === 'author' ? await this.#imageOf(pagefind, value) : undefined, count: results.length };
    }
  }

  async #imageOf(pagefind: PagefindModule, author: string): Promise<string | undefined> {
    const results = await this.#matches(pagefind, author, { kind: { any: ['author'] } });
    return (await this.#load(results.slice(0, 3), author)).find((item) => item.title === author)?.image;
  }

  /** The tags and authors that still have posts next to the other filters. */
  async #available(pagefind: PagefindModule, chosen: readonly FilterValue[], counts: FilterCounts): Promise<FilterCounts> {
    const of = async (id: string) => {
      const others = chosen.filter((filter) => filter.id !== id);
      return others.length ? (await pagefind.search(null, { filters: whereOf(others, counts) })).filters[id] : counts[id];
    };
    return { tag: await of('tag'), author: await of('author') };
  }

  /**
   * Takes at least a page of results (fewer when there are no more) from a section's pending
   * ones, leaving out strays (see isStray). In a group those come after the real matches, so
   * a whole batch of them means that only strays are left in it.
   */
  async #nextPage(pending: Pending, size: number): Promise<LoadMoreResult> {
    const items: SearchItem[] = [];
    pending.groups = pending.groups.filter((group) => group.length);
    while (items.length < size && pending.groups.length) {
      const [group, ...others] = pending.groups;
      const batch = await this.#load(group.slice(0, size), pending.words);
      const rest = batch.length ? group.slice(size) : [];
      pending.groups = rest.length ? [rest, ...others] : others;
      items.push(...batch);
    }
    return { items, hasMore: pending.groups.length > 0 };
  }

  /** The results with their text, without strays. One that can't be had is left out, unless that's all of them. */
  async #load(results: PagefindResult[], query: string): Promise<SearchItem[]> {
    const loaded = await Promise.allSettled(results.map((result) => result.data()));
    const failure = loaded.find((entry) => entry.status === 'rejected');
    if (failure && loaded.every((entry) => entry.status === 'rejected')) throw failure.reason;
    return loaded.flatMap((entry, i) => (entry.status === 'fulfilled' ? this.#toItem(results[i].id, entry.value, query) ?? [] : []));
  }

  /** The result as the dialog shows it; null for a stray. */
  #toItem(id: string, data: PagefindData, query: string): SearchItem | null {
    const around = parseExcerpt(data.excerpt);
    if (isStray(matchedWords(around, data.meta), query)) return null;

    const kind = data.filters.kind?.[0] ?? 'post';
    const title = showDotlessI(data.meta.title ?? '');
    const image = data.meta.image;
    const item: SearchItem = {
      id,
      type: kind === 'page' ? 'post' : kind,
      url: new URL(data.raw_url ?? data.url, this.#siteUrl).href,
      title,
      image: image ? new URL(image, this.#siteUrl).href : undefined,
      visibility: data.filters.visibility?.[0],
      publishedAt: data.meta.date && decodeDate(data.meta.date),
      highlights: { title: matchRanges(title, query) },
      meta: { kind },
    };

    if (item.type === 'post') {
      const { text, ranges } = withoutTitle(around, title, showDotlessI(data.content));
      const excerpt = trimExcerptToMatch(text, ranges);
      item.excerpt = excerpt.text;
      item.highlights!.excerpt = excerpt.ranges;
    }
    return item;
  }

  async loadMore(sectionId: string, query: string, ctx: SearchContext): Promise<LoadMoreResult> {
    if (this.#fallback) return this.#fallback.loadMore?.(sectionId, query, ctx) ?? { items: [], hasMore: false };
    const pending = this.#pending.get(sectionId);
    if (!pending || pending.query !== query) return { items: [], hasMore: false };
    const { items, hasMore } = await this.#nextPage(pending, pageSize(ctx));
    return { items: items.map((item) => this.#withFilter(item)), hasMore };
  }
}

/** The posts that pass these filters: one of the values of each. */
function whereOf(chosen: readonly FilterValue[], counts: FilterCounts): Where {
  const where: Where = counts.kind ? { kind: { any: ['post'] } } : {};
  for (const { id, value } of chosen) (where[id] ??= { any: [] }).any.push(value);
  return where;
}

const withSlash = (url: string) => url.replace(/\/*$/, '/');

/** Results per section before "Show more", so no more text is downloaded than is shown. */
const pageSize = (ctx: SearchContext): number => (ctx.element as HTMLElement & { pageSize?: number }).pageSize ?? 10;

interface Excerpt {
  text: string;
  ranges: HighlightRanges;
}

/** Pagefind's excerpt as plain text and ranges. It marks whole words with their punctuation: that's left out. */
function parseExcerpt(html: string): Excerpt {
  let text = '';
  const ranges: HighlightRanges = [];
  html.split(/<\/?mark>/).forEach((part, i) => {
    const plain = showDotlessI(part.replaceAll('&lt;', '<').replaceAll('&gt;', '>'));
    const word = i % 2 ? plain.match(/[\p{L}\p{N}](?:.*[\p{L}\p{M}\p{N}])?/su) : null;
    if (word) ranges.push([text.length + word.index!, text.length + word.index! + word[0].length]);
    text += plain;
  });
  return { text, ranges };
}

/**
 * The page's text starts with its title, which the dialog already shows above the excerpt.
 * Pagefind's excerpt can start anywhere in it.
 */
function withoutTitle({ text, ranges }: Excerpt, title: string, content: string): Excerpt {
  title = title.replace(/\s+/g, ' '); // as Pagefind does to the text
  const at = title && content.startsWith(title) ? content.indexOf(text) : -1;
  if (at < 0 || at >= title.length) return { text, ranges };
  const rest = title.length - at;
  const start = rest + text.slice(rest).match(/^[\s.]*/)![0].length;
  return {
    text: text.slice(start),
    ranges: ranges.filter(([from]) => from >= start).map(([from, to]) => [from - start, to - start]),
  };
}

/**
 * The words that made a page a result: those marked in its text. Without any, the match was in
 * its tags or authors, which Pagefind doesn't mark, so it is one of their words.
 */
function matchedWords({ text, ranges }: Excerpt, { tags = '', authors = '' }: PagefindData['meta']): string[] {
  if (ranges.length) return ranges.map(([from, to]) => text.slice(from, to));
  return showDotlessI(`${tags} ${authors}`).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
}

/** Whether the text starts with these words, the last of which can be unfinished. */
function startsWithWords(text: string, words: string): boolean {
  const plain = (value: string) => fold(value.normalize('NFC')).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).join(' ');
  const start = plain(words);
  return !!start && plain(text).startsWith(start);
}

/**
 * For a word that no word in an index starts with, Pagefind looks for the longest one that
 * begins it. That helps with endings ("hostings" finds "hosting"), but can come down to one
 * or two letters: then "aple" finds every page with an "a". With several indexes, each does
 * so for itself, next to the real matches of another.
 *
 * So a result counts only when one of its matched words has the first three letters of a word
 * in the query (y is i: "flies" does find "fly"). Only words in plain Latin letters are
 * judged: two characters can be a whole word in Chinese, and Pagefind may fold a letter
 * like ø that this code doesn't.
 */
function isStray(words: string[], query: string): boolean {
  const plain = (word: string) => fold(word.normalize('NFC')).replaceAll('y', 'i');
  if (!query.trim()) return false;
  const typed = plain(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const judged = (word: string) => /^[ -~\u2018-\u201d]*$/.test(word); // ASCII and curly quotes
  if (!words.length || !typed.every(judged)) return false;
  return words.map(plain).every((word) => judged(word) && !typed.some((start) => word.includes(start.slice(0, 3))));
}

/**
 * For loaders (adapters/pagefind.js). `options.index` or the loader's `data-index` (`?index=`)
 * says where the index is, relative to the site. The site is the one the page is on, unless
 * `options.siteUrl` or `data-site-url` (`?site-url=`) says otherwise. `data-stop-words`
 * (`?stop-words=en`) is the language of a built-in list.
 */
export function createAdapter(options: Partial<PagefindAdapterOptions> & { exclude?: string }, env: AdapterEnv): PagefindAdapter {
  const index = options.index || env.params.index;
  if (!index) throw new Error("missing the address of the index (?index= on the loader's URL, or data-index)");
  const siteUrl = options.siteUrl || env.params.siteUrl || env.siteUrl;
  return new PagefindAdapter({
    index: new URL(index, withSlash(siteUrl)).href,
    siteUrl,
    stopWords: options.stopWords ?? env.params.stopWords,
    ghostFallback: options.ghostFallback ?? (env.contentApiKey ? { adminUrl: env.adminUrl, apiKey: env.contentApiKey, exclude: options.exclude || env.params.exclude } : undefined),
  });
}
