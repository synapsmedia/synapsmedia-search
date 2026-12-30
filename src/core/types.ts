/**
 * Backend-agnostic data contract for <sm-search>.
 *
 * Any search backend — the built-in Ghost and Pagefind
 * adapters, or a theme/site author's own code — produces a SearchResponse from
 * a query string. The element only ever renders this shape, and translates
 * what it shows itself: section names come from the section `id`, badges from
 * the item's `visibility`, so adapters carry no UI strings.
 */

import type { LAYOUTS } from './dialog-styles';

/** [start, end) character offset pairs into `title` / `excerpt`, marking matched text. */
export type HighlightRanges = [number, number][];

/** A way to narrow the results: posts with a tag, by an author, from a year, or one of the adapter's own. */
export interface FilterValue {
  /** The element words 'tag', 'author' and 'year'; for others it shows `label`. */
  id: string;
  /** What the adapter gets back in `SearchContext.filters`. */
  value: string;
  /** What the visitor reads, when that's not `value`. */
  label?: string;
  /** A small picture before the name, e.g. an author's. */
  image?: string;
}

/** A filter for something the visitor typed, offered in the search field. */
export interface FilterSuggestion extends FilterValue {
  /** How many results it leaves. Don't offer one that leaves none. */
  count?: number;
  /** The search without the words that become the filter, e.g. 'ghost' for 'ghost 2026'. */
  query: string;
}

export interface SearchItem {
  /** Stable id, used for React-less DOM diffing and for the `select` event. */
  id: string;
  /** Result kind. The built-in renderer knows 'post' | 'page' | 'author' | 'tag'; anything else falls back to the 'post' look. */
  type: string;
  url: string;
  title: string;
  excerpt?: string;
  /** Avatar/feature image URL. */
  image?: string;
  highlights?: {
    title?: HighlightRanges;
    excerpt?: HighlightRanges;
  };
  /** Ghost's visibility ('public' | 'members' | 'paid' | 'tiers'): the element shows the translated badge. */
  visibility?: string;
  /** When a post was published, in ISO format: `2026-03-12`, or with a time. Shown as its first ten characters say, so give it in the site's time zone. */
  publishedAt?: string;
  /** For a tag or an author, say: a button on its line narrows the results to it. */
  filter?: FilterValue;
  /** A badge of the adapter's own, shown instead of the visibility one. */
  badge?: string;
  /** Passthrough bag for custom renderers/templates — never read by the default renderer. */
  meta?: Record<string, unknown>;
}

export interface SearchSection {
  /** Stable id, e.g. 'posts' | 'tags' | 'authors'. Used to key `loadMore()`. */
  id: string;
  /** Only for sections of the adapter's own: 'posts', 'pages', 'tags' and 'authors' are named by the element. */
  label?: string;
  /** For 'posts': pages can be among them, so the section is called "Posts & Pages". */
  includesPages?: boolean;
  items: SearchItem[];
  /** True when more items exist beyond `items`. */
  hasMore?: boolean;
  /** Offers "Newest first" next to the section's name (`SearchContext.newestFirst`). */
  canSortByDate?: boolean;
  /** Total match count, if known (for "12 of 340 results" style labels). */
  total?: number;
}

export interface SearchResponse {
  query: string;
  sections: SearchSection[];
  /** The best filter for what the visitor typed last, if there is one. */
  suggestion?: FilterSuggestion;
}

export interface SearchContext {
  signal: AbortSignal;
  locale: string;
  dir: 'ltr' | 'rtl';
  /**
   * What the visitor narrowed the results to. Values with the same `id` are alternatives
   * (2025 or 2026), different ids all apply. With filters, the query can be empty.
   * An adapter only gets what it offered itself. If it can't apply one after all, it throws.
   */
  filters: readonly FilterValue[];
  /** Results by date instead of by how well they match. */
  newestFirst: boolean;
  /**
   * `config.hiddenSections`. The element leaves these sections out by itself. An adapter that lists
   * pages among the posts has to leave those out when this has 'pages'.
   */
  hiddenSections?: readonly string[];
  /** The host element, for adapters that need to read attributes or dispatch extra events. */
  element: HTMLElement;
  /** A string in the visitor's language: the page's labels, then the locale, then `fallback`. */
  t(key: string, fallback?: string): string;
}

/** What a command tells the visitor. */
export interface CommandResult {
  /** One or two sentences, shown under the search field. */
  message: string;
  /** It didn't work: the text stays in the field, to be corrected. */
  error?: boolean;
}

/**
 * Runs `/name arg arg`, typed in the search field. `args` are the words after the name, as typed.
 * Without a result the field is only emptied.
 */
export type CommandHandler = (
  args: string[],
  ctx: Pick<SearchContext, 'locale' | 'dir' | 'element' | 't'>,
) => CommandResult | void | Promise<CommandResult | void>;

export interface LoadMoreResult {
  items: SearchItem[];
  hasMore: boolean;
}

/**
 * Implemented by a backend integration (src/adapters). Assign an instance to
 * the element's `adapter`, or skip this entirely and answer the
 * `sm-search:query` event with `detail.respondWith(promise)`.
 */
export interface SearchAdapter {
  /** The search engine that answers, e.g. 'ghost'. After falling back to another adapter: that one's name. */
  readonly name?: string;
  /**
   * How long (ms) the element waits after the last keypress before calling
   * `search`, unless the page sets the element's `debounce` attribute. A
   * backend that searches in the browser says 0; one that makes a request
   * per search can leave it out for the element's default (200).
   */
  readonly debounce?: number;
  /** Called once, lazily, the first time the dialog opens. */
  init?(ctx: SearchContext): void | Promise<void>;
  search(query: string, ctx: SearchContext): Promise<SearchResponse>;
  loadMore?(sectionId: string, query: string, ctx: SearchContext): Promise<LoadMoreResult>;
  /**
   * Fills in `image` for items whose backend search doesn't carry one (Ghost's
   * search index has no feature images). Called only for results whose image
   * slot the page's CSS actually displays, so list-style dialogs never pay for
   * it. Resolve with item id → image URL (or null for "has none").
   */
  resolveImages?(items: SearchItem[], ctx: SearchContext): Promise<Record<string, string | null>>;
  /** Observers — called after the core has already rendered/handled the event. Never block on these. */
  onResults?(response: SearchResponse, ctx: SearchContext): void;
  onSelect?(item: SearchItem, position: number, query: string, ctx: SearchContext): void;
}

/** What a loader knows about the page when it creates an adapter. */
export interface AdapterEnv {
  /**
   * Where Ghost's Content API answers: `data-sodo-search`, else the page's origin. Ghost writes
   * Ghost Admin's address there, which can be on another domain than the site.
   */
  adminUrl: string;
  /** The site as the visitor sees it: the page's origin, and the subdirectory in `adminUrl`. */
  siteUrl: string;
  /** Ghost's Content API key (`data-key`), if the page has one. */
  contentApiKey: string | null;
  locale: string;
  /** The loader's other settings (its data-* attributes and query string), for adapter options. */
  params: Record<string, string>;
}

/** What an adapter bundle (adapters/<name>.js) exports, so a loader can create it. */
export interface AdapterModule<Options = Record<string, unknown>> {
  createAdapter(options: Options, env: AdapterEnv): SearchAdapter;
}

/** Strings by key: the UI's (SynapsMediaSearchLabels) plus adapters' own, as `<adapter>.<key>`. */
export type Translations = Partial<SynapsMediaSearchLabels> & Record<string, string>;

export type SearchLayout = (typeof LAYOUTS)[number];

/** Element settings besides strings. Attributes on the element win over these. */
export interface SearchConfig {
  theme?: 'light' | 'dark' | 'auto';
  /** How results are laid out. Without one, the page's `--sm-search-layout`, or else `list`. */
  layout?: SearchLayout;
  /** The date of a post that has one. Without this, the page's `--sm-search-dates`, or else `hide`. */
  dates?: 'show' | 'hide';
  /** Design tokens by name without the `--sm-search-` prefix, e.g. `{ radius: '0' }`. */
  tokens?: Record<string, string>;
  /** Tokens for one of the two themes only, e.g. `{ light: { bg: '#fff' }, dark: { bg: '#111' } }`. */
  colors?: { light?: Record<string, string>; dark?: Record<string, string> };
  /** Sections that never show, by id, e.g. `['pages', 'tags']`. Without tags or authors, they aren't offered as filters either. */
  hiddenSections?: readonly string[];
  pageSize?: number;
  minQueryLength?: number;
  debounce?: number;
}

/**
 * What an adapter brings from the site's own settings, e.g. what its owner chose in a dashboard.
 * How the dialog looks (theme, layout, dates, tokens, colors) wins over the page's; the rest is below
 * the page's labels and config.
 */
export interface SiteSettings {
  labels?: Translations;
  config?: SearchConfig;
}

export interface SynapsMediaSearchLabels {
  searchPlaceholder: string;
  cancel: string;
  clearSearch: string;
  posts: string;
  /** Of the posts when pages can be among them. Without one, a text for `posts` in the same place is used. */
  postsAndPages: string;
  pages: string;
  authors: string;
  tags: string;
  results: string;
  showMoreResults: string;
  noResults: string;
  loading: string;
  error: string;
  membersOnly: string;
  paidMembersOnly: string;
  untitled: string;
  newestFirst: string;
  /** With `{year}`. */
  publishedIn: string;
  filter: string;
  removeFilter: string;
}
