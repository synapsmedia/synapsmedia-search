import type { AdapterEnv, HighlightRanges, LoadMoreResult, SearchAdapter, SearchContext, SearchItem, SearchResponse, SearchSection } from '../../core/types';
import { fold, matchRanges, trimExcerptToMatch } from '../../core/highlight';
import { applyUIConfig, type SearchUIConfig } from '../ui-config';
import { markDotlessI, showDotlessI } from './record';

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
 *
 * Falls back to Ghost's own search when the index can't be loaded or searched, or when
 * the site's settings say search is off (`null`). The Ghost adapter is downloaded only then.
 */
export interface PagefindAdapterOptions {
  /** The folder Pagefind wrote, or the one with `indexes.json`, e.g. `https://example.com/.search/pagefind/`. */
  index: string;
  /** What the records' paths are relative to. */
  siteUrl: string;
  /** The site's widget settings, if the page already has them. `null`: search is off, use Ghost's. */
  config?: SearchUIConfig | null;
  /** Where to fetch the settings when `config` is left out. Without either, or when it fails: the defaults. */
  configUrl?: string;
  /** Ghost fallback (data-sodo-search / data-key). */
  ghostFallback?: { adminUrl: string; apiKey: string };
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
  options(options: { ranking?: { metaWeights?: Record<string, number> } }): Promise<void>;
  init(): Promise<void>;
  mergeIndex(folder: string, options: { ranking?: { metaWeights?: Record<string, number> } }): Promise<void>;
  search(query: string, options?: { filters?: Record<string, { any: string[] }> }): Promise<{
    results: PagefindResult[];
    totalFilters: Record<string, unknown>;
  }>;
}

const SECTIONS = [
  { id: 'authors', kinds: ['author'] },
  { id: 'tags', kinds: ['tag'] },
  { id: 'posts', kinds: ['post', 'page'] },
];

/**
 * What a match in each field of `meta` counts for, next to 1 for a word in the text; an index
 * without one of them ignores its weight. The title's is high enough to put title matches
 * first (Pagefind's own is 5). Pagefind searches image URLs like any other field: at 0 such a
 * match scores 0 (see #find).
 */
const META_WEIGHTS = { title: 10, excerpt: 3, tags: 3, authors: 2, image: 0 };

/** Matched results whose text hasn't been downloaded yet, per section. */
interface Pending {
  query: string;
  results: PagefindResult[];
}

export class PagefindAdapter implements SearchAdapter {
  #index: string;
  #siteUrl: string;
  #ghostFallback?: PagefindAdapterOptions['ghostFallback'];
  #config: Promise<SearchUIConfig | null | undefined>;
  #pagefind: Promise<PagefindModule>;
  #fallback: SearchAdapter | null = null;
  #ctx: SearchContext | null = null;
  #pending = new Map<string, Pending>();

  get name(): string {
    return this.#fallback?.name ?? 'pagefind';
  }

  /** A new word can need another piece of the index, so wait a little; 0 on the Ghost fallback. */
  get debounce(): number | undefined {
    return this.#fallback ? this.#fallback.debounce : 100;
  }

  constructor(options: PagefindAdapterOptions) {
    this.#index = withSlash(options.index);
    this.#siteUrl = withSlash(options.siteUrl);
    this.#ghostFallback = options.ghostFallback;
    // Both started now, so they run while the dialog itself downloads.
    this.#config = options.config === undefined ? fetchConfig(options.configUrl) : Promise.resolve(options.config);
    this.#pagefind = this.#start();
    this.#pagefind.catch(() => {}); // handled in init()
  }

  async #start(): Promise<PagefindModule> {
    const [main, ...others] = await this.#folders();
    const pagefind = (await import(/* @vite-ignore */ `${main}pagefind.js`)) as PagefindModule;
    const options = { ranking: { metaWeights: META_WEIGHTS } };
    await pagefind.options(options);
    await pagefind.init();
    await Promise.all(others.map((folder) => pagefind.mergeIndex(folder, options)));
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
    const config = await this.#config;
    if (config) applyUIConfig(ctx.element, config);
    if (config === null) {
      await this.#activateFallback(ctx);
      return;
    }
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
      return { query, sections: await this.#searchIndex(query, ctx) };
    } catch (error) {
      // The index is broken or gone: Ghost's own search for the rest of the visit.
      if (ctx.signal.aborted || !(await this.#activateFallback(this.#ctx ?? ctx))) throw error;
      return this.#fallback!.search(query, ctx);
    }
  }

  async #searchIndex(query: string, ctx: SearchContext): Promise<SearchSection[]> {
    const pagefind = await this.#pagefind;
    const found = await this.#find(pagefind, query);
    ctx.signal.throwIfAborted(); // a newer query is running: don't download this one's results

    const pending = new Map<string, Pending>(found.map(({ id, results }) => [id, { query, results }]));
    const pages = await Promise.all([...pending.values()].map((section) => this.#nextPage(section, pageSize(ctx))));
    ctx.signal.throwIfAborted();

    this.#pending = pending;
    return found.map(({ id }, i) => ({ id, ...pages[i] }));
  }

  /** The matches of each section, best first. */
  async #find(pagefind: PagefindModule, query: string): Promise<{ id: string; results: PagefindResult[] }[]> {
    const term = markDotlessI(query);
    const matches = (results: PagefindResult[]) => results.filter((result) => result.score > 0);

    const responses = await Promise.all(
      SECTIONS.map(({ kinds }) => pagefind.search(term, { filters: { kind: { any: kinds } } })),
    );
    // An index without kinds, made from a site's HTML: everything is a post.
    if (!responses.some((response) => 'kind' in response.totalFilters)) {
      return [{ id: 'posts', results: matches((await pagefind.search(term)).results) }];
    }
    return SECTIONS.map(({ id }, i) => ({ id, results: matches(responses[i].results) }));
  }

  /**
   * Takes at least a page of results (fewer when there are no more) from a section's pending
   * ones, leaving out strays (see isStray). They score lower than real matches, so a whole
   * batch of them means that only strays are left.
   */
  async #nextPage(pending: Pending, size: number): Promise<LoadMoreResult> {
    const items: SearchItem[] = [];
    while (items.length < size && pending.results.length) {
      const batch = await this.#load(pending.results.slice(0, size), pending.query);
      pending.results = batch.length ? pending.results.slice(size) : [];
      items.push(...batch);
    }
    return { items, hasMore: pending.results.length > 0 };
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
    return this.#nextPage(pending, pageSize(ctx));
  }
}

const withSlash = (url: string) => url.replace(/\/*$/, '/');

/** Results per section before "Show more", so no more text is downloaded than is shown. */
const pageSize = (ctx: SearchContext): number => (ctx.element as HTMLElement & { pageSize?: number }).pageSize ?? 10;

/** The site's settings, `null` when they say search is off, `undefined` when they can't be had. */
async function fetchConfig(url: string | undefined): Promise<SearchUIConfig | null | undefined> {
  if (!url) return undefined;
  try {
    const res = await fetch(url);
    if (!res.ok) return undefined;
    const config: unknown = await res.json();
    return config === null || typeof config === 'object' ? (config as SearchUIConfig | null) : undefined;
  } catch {
    return undefined;
  }
}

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
  const typed = plain(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const judged = (word: string) => /^[ -~\u2018-\u201d]*$/.test(word); // ASCII and curly quotes
  if (!words.length || !typed.every(judged)) return false;
  return words.map(plain).every((word) => judged(word) && !typed.some((start) => word.includes(start.slice(0, 3))));
}

/**
 * For loaders (adapters/pagefind.js). The index is the site's own
 * `<site URL>/.search/pagefind/`, with the site's settings at `<site URL>/.search/config`.
 * `options.index` or the loader's `data-index` (`?index=`) names another index; settings are
 * then fetched only from an `options.configUrl`.
 */
export function createAdapter(options: Partial<PagefindAdapterOptions>, env: AdapterEnv): PagefindAdapter {
  const index = options.index || env.params.index;
  return new PagefindAdapter({
    index: new URL(index || `${env.adminUrl}/.search/pagefind/`, document.baseURI).href,
    siteUrl: options.siteUrl || env.adminUrl,
    config: options.config,
    configUrl: options.configUrl ?? (index ? undefined : `${env.adminUrl}/.search/config`),
    ghostFallback: options.ghostFallback ?? (env.contentApiKey ? { adminUrl: env.adminUrl, apiKey: env.contentApiKey } : undefined),
  });
}
