import type { AdapterEnv, SearchAdapter, SearchContext, SearchItem, SearchResponse } from '../../core/types';
import { applyUIConfig, type SearchUIConfig } from '../ui-config';
import { SynapsMediaAnalytics } from './analytics';

/**
 * Adapter for Synaps Media's Complete Search. The search API lives on the site
 * itself, under `<site URL>/.search/`:
 *
 *   GET  <api>/config                the site's settings (labels, colours, theme);
 *                                    null when search is off for the site
 *   GET  <api>/search?q=&page=       posts, tags and authors, with highlight ranges
 *   POST <api>/events                query and click events (insights)
 *
 * The settings are fetched when the adapter is created, which the loader does
 * when a visitor reaches for search, alongside the dialog's own download.
 *
 * Falls back to Ghost's own search when the site's search is off (config `null`),
 * or when the settings or search requests fail. The Ghost adapter (and its search
 * library) is downloaded only then.
 */
export interface SynapsMediaAdapterOptions {
  /** The search API's base URL, e.g. `https://example.com/.search/`. */
  api: string;
  /**
   * The site's widget settings, if the page already has them. Left out, they're
   * fetched from `<api>/config`. `null`: search is off for the site, use Ghost's.
   */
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
  #api: string;
  #config: Promise<SearchUIConfig | null>;
  #ghostFallback?: SynapsMediaAdapterOptions['ghostFallback'];
  #fallback: SearchAdapter | null = null;
  #ctx: SearchContext | null = null;
  #analytics: SynapsMediaAnalytics;
  #pagination = { query: '', page: 1, totalPages: 0 };

  get name(): string {
    return this.#fallback?.name ?? 'synapsmedia';
  }

  /** On the search API: the element's default wait. Once on the Ghost fallback, its 0. */
  get debounce(): number | undefined {
    return this.#fallback?.debounce;
  }

  constructor(options: SynapsMediaAdapterOptions) {
    this.#api = options.api.replace(/\/+$/, '');
    this.#ghostFallback = options.ghostFallback;
    this.#analytics = new SynapsMediaAnalytics(this.#endpoint('events'));
    // Started now, so it runs while the dialog itself downloads.
    this.#config = options.config === undefined ? this.#fetchConfig() : Promise.resolve(options.config);
  }

  #endpoint(action: 'config' | 'search' | 'events'): string {
    return `${this.#api}/${action}`;
  }

  /** The site's settings; null (Ghost's search) when search is off or they can't be had. */
  async #fetchConfig(): Promise<SearchUIConfig | null> {
    try {
      const res = await fetch(this.#endpoint('config'));
      if (!res.ok) return null;
      const config: unknown = await res.json();
      return config && typeof config === 'object' ? (config as SearchUIConfig) : null;
    } catch {
      return null;
    }
  }

  async init(ctx: SearchContext): Promise<void> {
    this.#ctx = ctx;
    const config = await this.#config;
    if (!config) {
      await this.#activateFallback(ctx);
      return;
    }
    applyUIConfig(ctx.element, config);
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
 * For loaders (adapters/synapsmedia.js). The search API is the site's own
 * `<site URL>/.search/`, from the URL Ghost writes in `data-sodo-search`;
 * `options.api` or the loader's `data-api` (`?api=`) can name another. Ghost's
 * own key, from the same tag, is the fallback.
 */
export function createAdapter(options: Partial<SynapsMediaAdapterOptions>, env: AdapterEnv): SynapsMediaAdapter {
  const api = options.api || env.params.api || `${env.adminUrl}/.search/`;
  return new SynapsMediaAdapter({
    api,
    config: options.config,
    ghostFallback: options.ghostFallback ?? (env.contentApiKey ? { adminUrl: env.adminUrl, apiKey: env.contentApiKey } : undefined),
  });
}
