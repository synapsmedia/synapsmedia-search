import FlexSearchModule from 'flexsearch';
import type { AdapterEnv, SearchAdapter, SearchContext, SearchItem, SearchResponse } from '../../core/types';
import { matchRanges, trimExcerptToMatch } from '../../core/highlight';
import { tokenizeCjkByCodePoint } from './cjk';

const { Document, Charset, Encoder } = FlexSearchModule as any;

interface GhostContentPost {
  id: string;
  title: string;
  excerpt?: string;
  url: string;
  feature_image?: string | null;
  visibility?: string;
}
interface GhostContentAuthor {
  id: string;
  name: string;
  url: string;
  profile_image?: string | null;
}
interface GhostContentTag {
  id: string;
  name: string;
  url: string;
}

export interface GhostAdapterOptions {
  /** Site/admin base URL — same value sodo-search reads from `data-sodo-search`. */
  adminUrl: string;
  /** Ghost Content API key — same value sodo-search reads from `data-key`. */
  apiKey: string;
  /**
   * Which sections to index and return. Defaults to all three; an adapter that
   * brings its own posts can ask for just `['authors', 'tags']`, and the posts
   * index is then never downloaded.
   */
  sections?: GhostSection[];
  /**
   * The posts to leave out, as a Ghost filter, e.g. `tag:hash-no-search` for those with the
   * internal tag `#no-search`. Ghost's search index has no tags, so their ids are asked for
   * separately. They stay public: this only keeps them out of the results.
   */
  exclude?: string;
}

export type GhostSection = 'authors' | 'tags' | 'posts';
const ALL_SECTIONS: GhostSection[] = ['authors', 'tags', 'posts'];

const NOT_FOUND_URL = /\/404\/$/;
// Charset.Default folds accents (ş → s, ğ → g, İ → i), but the Turkish dotless ı has no
// decomposition to fold, so "yurtdisinda" would never find "Yurtdışında". Map it to i.
const searchEncoder = () =>
  new Encoder(Charset.Default, {
    mapper: new Map([['ı', 'i']]),
    finalize: (terms: string[]) => terms.flatMap((term) => tokenizeCjkByCodePoint(term)),
  });

function normalize<T>(results: Array<{ result: Array<{ id: string; doc: T }> }>): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (const field of results) {
    for (const hit of field.result) {
      if (!seen.has(hit.id)) {
        out.push(hit.doc);
        seen.add(hit.id);
      }
    }
  }
  return out;
}

/**
 * Ghost Content API adapter — a port of @tryghost/sodo-search's client-side
 * FlexSearch index, exposed as a SearchAdapter. Builds the index lazily on
 * first open (via `init`), same as sodo, so it costs nothing until a visitor
 * actually opens search.
 */
export class GhostAdapter implements SearchAdapter {
  readonly name = 'ghost';
  /** The index lives in the browser, so a search per keypress costs nothing (sodo doesn't wait either). */
  readonly debounce = 0;
  #apiUrl: string;
  #apiKey: string;
  #sections: Set<GhostSection>;
  #exclude?: string;
  #postsIndex: any;
  #authorsIndex: any;
  #tagsIndex: any;
  #ready: Promise<void> | null = null;
  /** post id → feature image URL (null = has none), filled on demand by resolveImages. */
  #images = new Map<string, string | null>();

  constructor(options: GhostAdapterOptions) {
    this.#apiUrl = options.adminUrl.replace(/\/+$/, '');
    this.#apiKey = options.apiKey;
    this.#sections = new Set(options.sections ?? ALL_SECTIONS);
    this.#exclude = options.exclude;
  }

  async init(ctx: SearchContext): Promise<void> {
    if (this.#ready) return this.#ready;
    const rtl = ctx.dir === 'rtl';
    const tokenize = rtl ? 'reverse' : 'forward';
    const encoder = searchEncoder();

    this.#postsIndex = new Document({ tokenize, rtl, document: { id: 'id', index: ['title', 'excerpt'], store: true }, encoder });
    this.#authorsIndex = new Document({ tokenize, rtl, document: { id: 'id', index: ['name'], store: true }, encoder });
    this.#tagsIndex = new Document({ tokenize, rtl, document: { id: 'id', index: ['name'], store: true }, encoder });

    this.#ready = this.#populate(ctx.signal);
    return this.#ready;
  }

  async #populate(signal: AbortSignal): Promise<void> {
    const wanted = (kind: GhostSection) => this.#sections.has(kind);
    const [posts, authors, tags, excluded] = await Promise.all([
      wanted('posts') ? this.#fetch<GhostContentPost>('posts', signal) : [],
      wanted('authors') ? this.#fetch<GhostContentAuthor>('authors', signal) : [],
      wanted('tags') ? this.#fetch<GhostContentTag>('tags', signal) : [],
      wanted('posts') && this.#exclude ? this.#excludedIds(this.#exclude, signal) : new Set<string>(),
    ]);
    posts.filter((p) => !excluded.has(p.id)).forEach((p) => this.#postsIndex.add(p));
    authors.forEach((a) => this.#authorsIndex.add(a));
    tags.forEach((t) => this.#tagsIndex.add(t));
  }

  async #fetch<T>(kind: 'posts' | 'authors' | 'tags', signal: AbortSignal): Promise<T[]> {
    try {
      const url = `${this.#apiUrl}/ghost/api/content/search-index/${kind}/?key=${encodeURIComponent(this.#apiKey)}`;
      const res = await fetch(url, { signal });
      if (!res.ok) return [];
      const json = await res.json();
      return json[kind] || [];
    } catch {
      return [];
    }
  }

  /** The ids of the posts that match `filter`. Without an answer, those it has: search still works then. */
  async #excludedIds(filter: string, signal: AbortSignal): Promise<Set<string>> {
    const ids = new Set<string>();
    try {
      for (let page: number | null = 1; page; ) {
        const params = new URLSearchParams({ key: this.#apiKey, filter, fields: 'id', limit: '100', page: String(page) });
        const res = await fetch(`${this.#apiUrl}/ghost/api/content/posts/?${params}`, { signal });
        if (!res.ok) break;
        const json = (await res.json()) as { posts?: { id: string }[]; meta?: { pagination?: { next?: number | null } } };
        for (const { id } of json.posts ?? []) ids.add(id);
        page = json.meta?.pagination?.next ?? null;
      }
    } catch {
      // offline / aborted
    }
    return ids;
  }

  /**
   * Ghost's search index carries no feature images, so a card layout asks for
   * them here: one Content API request for just the posts on screen, ids not
   * seen before only.
   */
  async resolveImages(items: SearchItem[], ctx: SearchContext): Promise<Record<string, string | null>> {
    const missing = items.filter((i) => i.type === 'post' && !this.#images.has(i.id)).map((i) => i.id);
    if (missing.length) {
      const params = new URLSearchParams({
        key: this.#apiKey,
        filter: `id:[${missing.join(',')}]`,
        fields: 'id,feature_image',
        limit: 'all',
      });
      try {
        const res = await fetch(`${this.#apiUrl}/ghost/api/content/posts/?${params}`, { signal: ctx.signal });
        if (res.ok) {
          const json = (await res.json()) as { posts?: { id: string; feature_image?: string | null }[] };
          for (const post of json.posts ?? []) this.#images.set(post.id, this.#absolute(post.feature_image));
          // Ids the API didn't return (deleted since indexing) have no image either; don't ask again.
          for (const id of missing) if (!this.#images.has(id)) this.#images.set(id, null);
        }
      } catch {
        // offline / aborted: leave them unresolved, a later render asks again
      }
    }
    const out: Record<string, string | null> = {};
    for (const item of items) if (this.#images.has(item.id)) out[item.id] = this.#images.get(item.id)!;
    return out;
  }

  /** Older posts can come back site-relative ("/content/images/…"): resolve against the site, not the page. */
  #absolute(url: string | null | undefined): string | null {
    if (!url) return null;
    try {
      return new URL(url, `${this.#apiUrl}/`).href;
    } catch {
      return null;
    }
  }

  async search(query: string, ctx: SearchContext): Promise<SearchResponse> {
    // Chosen before another adapter fell back to this one. Results that ignore them would be wrong.
    if (ctx.filters.length) throw new Error("Ghost's own search has no filters");
    await this.init(ctx);
    await this.#ready;

    const postDocs = normalize<GhostContentPost>(this.#postsIndex.search(query, { enrich: true }));
    const authorDocs = normalize<GhostContentAuthor>(this.#authorsIndex.search(query, { enrich: true })).filter(
      (a) => !NOT_FOUND_URL.test(a.url || ''),
    );
    const tagDocs = normalize<GhostContentTag>(this.#tagsIndex.search(query, { enrich: true })).filter(
      (t) => !NOT_FOUND_URL.test(t.url || ''),
    );

    const sections = [
      { id: 'authors', items: authorDocs.map((a) => authorToItem(a)) },
      { id: 'tags', items: tagDocs.map((t) => tagToItem(t)) },
      { id: 'posts', items: postDocs.map((p) => postToItem(p, query)) },
    ].filter((section) => this.#sections.has(section.id as GhostSection));
    return { query, sections };
  }
}

function postToItem(post: GhostContentPost, query: string): SearchItem {
  const titleRanges = matchRanges(post.title || '', query);
  let excerpt = post.excerpt || '';
  let excerptRanges = matchRanges(excerpt, query);
  if (excerptRanges.length) {
    const trimmed = trimExcerptToMatch(excerpt, excerptRanges);
    excerpt = trimmed.text;
    excerptRanges = trimmed.ranges;
  }

  return {
    id: post.id,
    type: 'post',
    url: post.url,
    title: post.title,
    excerpt,
    image: post.feature_image ?? undefined,
    visibility: post.visibility,
    highlights: { title: titleRanges, excerpt: excerptRanges },
  };
}

function authorToItem(author: GhostContentAuthor): SearchItem {
  return { id: author.id, type: 'author', url: author.url, title: author.name, image: author.profile_image ?? undefined };
}

function tagToItem(tag: GhostContentTag): SearchItem {
  return { id: tag.id, type: 'tag', url: tag.url, title: tag.name };
}

/**
 * For loaders (adapters/ghost.js): Ghost's site URL and Content API key come from
 * the script tag Ghost writes, unless `options` names them.
 */
export function createAdapter(options: Partial<GhostAdapterOptions>, env: AdapterEnv): GhostAdapter {
  const apiKey = options.apiKey || env.contentApiKey;
  if (!apiKey) throw new Error('missing Content API key (data-key on the script tag)');
  const exclude = options.exclude || env.params.exclude;
  return new GhostAdapter({ ...options, adminUrl: options.adminUrl || env.adminUrl, apiKey, exclude });
}
