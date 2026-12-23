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
 * Falls back to Ghost's own search when the index can't be loaded or searched, or when
 * the site's settings say search is off (`null`). The Ghost adapter is downloaded only then.
 */
export interface PagefindAdapterOptions {
  /** The folder Pagefind wrote, e.g. `https://example.com/.search/pagefind/`. */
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

/** A result with its text. Stray: it matches the query in name only (see isStray). */
interface LoadedItem {
  item: SearchItem;
  stray: boolean;
}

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
    const pagefind = (await import(/* @vite-ignore */ `${this.#index}pagefind.js`)) as PagefindModule;
    // Pagefind searches image URLs like any metadata; at weight 0 such a match scores 0 (see #find).
    await pagefind.options({ ranking: { metaWeights: { image: 0 } } });
    await pagefind.init();
    return pagefind;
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

    const size = pageSize(ctx);
    const pages = await Promise.all(found.map(({ results }) => this.#load(results.slice(0, size), query)));
    ctx.signal.throwIfAborted();

    // Results for a word the index doesn't have (see isStray): the whole section is.
    pages.forEach((page, i) => {
      if (page.every((loaded) => loaded.stray)) found[i].results = [];
    });
    this.#pending = new Map(found.map(({ id, results }) => [id, { query, results: results.slice(size) }]));
    return found.map(({ id, results }, i) => ({
      id,
      items: results.length ? pages[i].map((loaded) => loaded.item) : [],
      hasMore: results.length > size,
      total: results.length,
    }));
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

  /** Downloads the results' text. One that can't be had is left out, unless that's all of them. */
  async #load(results: PagefindResult[], query: string): Promise<LoadedItem[]> {
    const loaded = await Promise.allSettled(results.map((result) => result.data()));
    const items: LoadedItem[] = [];
    let failure: PromiseRejectedResult | undefined;
    loaded.forEach((entry, i) => {
      if (entry.status === 'fulfilled') items.push(this.#toItem(results[i].id, entry.value, query));
      else failure = entry;
    });
    if (failure && !items.length) throw failure.reason;
    return items;
  }

  #toItem(id: string, data: PagefindData, query: string): LoadedItem {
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

    const around = parseExcerpt(data.excerpt);
    const stray = isStray(around, query);
    if (item.type === 'post') {
      const { text, ranges } = withoutTitle(around, title, showDotlessI(data.content));
      const excerpt = trimExcerptToMatch(text, ranges);
      item.excerpt = excerpt.text;
      item.highlights!.excerpt = excerpt.ranges;
    }
    return { item, stray };
  }

  async loadMore(sectionId: string, query: string, ctx: SearchContext): Promise<LoadMoreResult> {
    if (this.#fallback) return this.#fallback.loadMore?.(sectionId, query, ctx) ?? { items: [], hasMore: false };
    const pending = this.#pending.get(sectionId);
    if (!pending || pending.query !== query) return { items: [], hasMore: false };

    const size = pageSize(ctx);
    const loaded = await this.#load(pending.results.slice(0, size), query);
    pending.results = pending.results.slice(size);
    return { items: loaded.map(({ item }) => item), hasMore: pending.results.length > 0 };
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
 * For a word that no word in the index starts with, Pagefind looks for the longest one that
 * begins it. That helps with endings ("hostings" finds "hosting"), but can come down to
 * "a": then "aple" finds every page with an "a". Such a result matches only words of one or
 * two letters that nobody typed. Only Latin
 * letters count: in Chinese, two characters can be a whole word.
 */
function isStray({ text, ranges }: Excerpt, query: string): boolean {
  if (!ranges.length) return false;
  const typed = fold(query).split(/[^\p{L}\p{N}]+/u);
  return ranges.every(([from, to]) => {
    const word = fold(text.slice(from, to));
    return /^[a-z]{1,2}$/.test(word) && !typed.includes(word);
  });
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
