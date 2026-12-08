import type { AdapterEnv, SearchAdapter, SearchContext, SearchItem, SearchResponse } from '../../core/types';
import { applyUIConfig, type SearchUIConfig } from '../ui-config';
import { SynapsMediaAnalytics } from './analytics';

/**
 * Adapter for Synaps Media's Complete Search. The site's settings come with the
 * script (no extra request); queries and events go to the search API:
 *
 *   GET  <api>/<siteKey>/search?q=&page=   posts, tags and authors, with highlight ranges
 *   POST <api>/<siteKey>/events            query and click events (insights)
 *
 * Falls back to Ghost's own search when the site's search is off (`config: null`)
 * or the search API fails to answer. The Ghost adapter (and its search library)
 * is downloaded only then.
 */
export interface SynapsMediaAdapterOptions {
  siteKey: string;
  /** The search API's base URL. */
  api: string;
  /** The site's widget settings. `null`: search is off for the site, use Ghost's. */
  config?: SearchUIConfig | null;
  /** Ghost fallback (data-sodo-search / data-key). */
  ghostFallback?: { adminUrl: string; apiKey: string };
}

interface ResultItem {
  id: string;
  type: string;
  url: string;
  title: string;
  excerpt?: string;
  image?: string;
  visibility?: string;
  highlights?: SearchItem['highlights'];
  meta?: Record<string, unknown>;
}

interface SearchResult {
  query: string;
  page: number;
  totalHits: number;
  totalPages: number;
  posts: ResultItem[];
  tags: ResultItem[];
  authors: ResultItem[];
}

function toItem(item: ResultItem): SearchItem {
  return {
    id: item.id,
    type: item.type === 'page' ? 'post' : item.type,
    url: item.url || '#',
    title: item.title || '',
    excerpt: item.excerpt,
    image: item.image,
    visibility: item.visibility,
    highlights: item.highlights,
    meta: { ...item.meta, kind: item.type },
  };
}

export class SynapsMediaAdapter implements SearchAdapter {
  #siteKey: string;
  #api: string;
  #config: SearchUIConfig | null;
  #ghostFallback?: SynapsMediaAdapterOptions['ghostFallback'];
  #fallback: SearchAdapter | null = null;
  #ctx: SearchContext | null = null;
  #analytics: SynapsMediaAnalytics;
  #pagination = { query: '', page: 1, totalPages: 0 };

  /** On the search API: the element's default wait. Once on the Ghost fallback, its 0. */
  get debounce(): number | undefined {
    return this.#fallback?.debounce;
  }

  constructor(options: SynapsMediaAdapterOptions) {
    this.#siteKey = options.siteKey;
    this.#api = options.api.replace(/\/+$/, '');
    this.#config = options.config === undefined ? {} : options.config;
    this.#ghostFallback = options.ghostFallback;
    this.#analytics = new SynapsMediaAnalytics(this.#endpoint('events'), options.siteKey);
  }

  #endpoint(action: 'search' | 'events'): string {
    return `${this.#api}/${encodeURIComponent(this.#siteKey)}/${action}`;
  }

  async init(ctx: SearchContext): Promise<void> {
    this.#ctx = ctx;
    if (!this.#config) {
      await this.#activateFallback(ctx);
      return;
    }
    applyUIConfig(ctx.element, this.#config);
  }

  async #activateFallback(ctx: SearchContext): Promise<boolean> {
    if (!this.#ghostFallback) return false;
    const { GhostAdapter } = await import('../ghost/index');
    this.#fallback = new GhostAdapter(this.#ghostFallback);
    await this.#fallback.init?.(ctx);
    return true;
  }

  /** Search results carry their images; only the Ghost fallback looks them up. */
  async resolveImages(items: SearchItem[], ctx: SearchContext): Promise<Record<string, string | null>> {
    return this.#fallback?.resolveImages ? this.#fallback.resolveImages(items, ctx) : {};
  }

  async #fetch(query: string, page: number, signal: AbortSignal): Promise<SearchResult> {
    const url = new URL(this.#endpoint('search'));
    url.searchParams.set('q', query);
    if (page > 1) url.searchParams.set('page', String(page));
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`Search failed with status ${res.status}`);
    return res.json();
  }

  async search(query: string, ctx: SearchContext): Promise<SearchResponse> {
    if (this.#fallback) return this.#fallback.search(query, ctx);

    let result: SearchResult;
    try {
      result = await this.#fetch(query, 1, ctx.signal);
    } catch (error) {
      // The search API is down: Ghost's own search for the rest of the visit.
      if (ctx.signal.aborted || !(await this.#activateFallback(this.#ctx ?? ctx))) throw error;
      return this.#fallback!.search(query, ctx);
    }

    this.#pagination = { query, page: 1, totalPages: result.totalPages };
    return {
      query,
      sections: [
        { id: 'authors', items: result.authors.map(toItem) },
        { id: 'tags', items: result.tags.map(toItem) },
        {
          id: 'posts',
          items: result.posts.map(toItem),
          hasMore: result.totalPages > 1,
          total: result.totalHits,
        },
      ],
    };
  }

  async loadMore(sectionId: string, query: string, ctx: SearchContext) {
    if (this.#fallback) return this.#fallback.loadMore?.(sectionId, query, ctx) ?? { items: [], hasMore: false };
    if (sectionId !== 'posts' || this.#pagination.query !== query) return { items: [], hasMore: false };

    const page = this.#pagination.page + 1;
    const result = await this.#fetch(query, page, ctx.signal);
    this.#pagination = { query, page, totalPages: result.totalPages };
    return { items: result.posts.map(toItem), hasMore: page < result.totalPages };
  }

  onResults(response: SearchResponse): void {
    if (this.#fallback) return;
    const posts = response.sections.find((s) => s.id === 'posts');
    this.#analytics.trackSearch(response.query, posts?.total ?? posts?.items.length ?? 0);
  }

  onSelect(item: SearchItem, _position: number, query: string): void {
    if (this.#fallback) return;
    this.#analytics.trackClick(item, query);
  }
}

/**
 * For loaders (adapters/synapsmedia.js). The site key and search API come from
 * `options` (our gateway's loader) or the loader's `data-site` / `data-api`
 * (or `?site=&api=`); Ghost's own key, from the tag Ghost writes, is the fallback.
 */
export function createAdapter(options: Partial<SynapsMediaAdapterOptions>, env: AdapterEnv): SynapsMediaAdapter {
  const siteKey = options.siteKey || env.params.site;
  const api = options.api || env.params.api;
  if (!siteKey || !api) throw new Error('missing site key or search API (data-site and data-api)');
  return new SynapsMediaAdapter({
    siteKey,
    api,
    config: options.config,
    ghostFallback: options.ghostFallback ?? (env.contentApiKey ? { adminUrl: env.adminUrl, apiKey: env.contentApiKey } : undefined),
  });
}
