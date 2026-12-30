import type { SynapsMediaSearchLabels, Translations } from './types';

/**
 * Built-in English strings. The first eight are @tryghost/sodo-search's own copy
 * (its `search` i18n namespace); locale packs (src/locales) translate them.
 */
export const DEFAULT_LABELS: SynapsMediaSearchLabels = {
  searchPlaceholder: 'Search posts, tags and authors',
  cancel: 'Cancel',
  clearSearch: 'Clear search',
  posts: 'Posts',
  postsAndPages: 'Posts & Pages',
  pages: 'Pages',
  authors: 'Authors',
  tags: 'Tags',
  results: 'Results',
  showMoreResults: 'Show more results',
  noResults: 'No matches found',
  loading: 'Searching…',
  error: 'Something went wrong. Please try again.',
  membersOnly: 'Members only',
  paidMembersOnly: 'Paid members only',
  untitled: 'Untitled',
  newestFirst: 'Newest first',
  publishedIn: 'Published in {year}',
  filter: 'Filter',
  removeFilter: 'Remove filter',
};

/** RTL locale prefixes, same list sodo-search's i18n registry treats as RTL. */
const RTL_LOCALES = new Set(['ar', 'fa', 'he', 'ur']);

export function dirForLocale(locale: string): 'ltr' | 'rtl' {
  const lang = (locale || 'en').split('-')[0].toLowerCase();
  return RTL_LOCALES.has(lang) ? 'rtl' : 'ltr';
}

/**
 * The locale pack to load for `locale`, from those that exist: an exact match
 * (case-insensitive, `pt_BR` = `pt-BR`), else the language alone (`tr-TR` → `tr`).
 * English is built in, so it never needs a pack.
 */
export function pickLocale(locale: string | null | undefined, available: readonly string[]): string | null {
  const wanted = (locale || '').trim().replace(/_/g, '-').toLowerCase();
  if (!wanted) return null;
  const byLower = new Map(available.map((name) => [name.toLowerCase(), name]));
  const found = byLower.get(wanted) ?? byLower.get(wanted.split('-')[0]);
  return found && found !== 'en' ? found : null;
}

/**
 * All strings, from the weakest layer to the strongest. A layer with its own name for posts and
 * none for posts and pages means its own for both: "Articles" stays "Articles".
 */
export function mergeLabels(...layers: Translations[]): SynapsMediaSearchLabels & Translations {
  return Object.assign({}, DEFAULT_LABELS, ...layers.map((layer) => (layer.posts && !layer.postsAndPages ? { ...layer, postsAndPages: layer.posts } : layer)));
}

/** Drops empty and non-string values, so a pack or override never blanks a string. */
export function cleanStrings(value: unknown): Translations {
  const out: Record<string, string> = {};
  if (value && typeof value === 'object') {
    for (const [key, text] of Object.entries(value as Record<string, unknown>)) {
      if (typeof text === 'string' && text) out[key] = text;
    }
  }
  return out as Translations;
}
