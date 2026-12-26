/**
 * What the Pagefind adapter expects of an index, and the helper that builds it.
 * Imports nothing and touches no browser API, so an indexer can run it in Node
 * (`@synapsmedia/search/pagefind-record`).
 */

/** The kinds the dialog has a section for; pages are listed with the posts. */
export type PagefindKind = 'post' | 'page' | 'tag' | 'author';

export interface PagefindSource {
  /** Path or URL of the page. A path is resolved against the site's URL. */
  url: string;
  title: string;
  /** Plain text. An index is a set of public files: leave out anything only members may read. */
  text?: string;
  kind: PagefindKind;
  /** The site's language, e.g. `en`: it picks Pagefind's stemming. The same for every record. */
  language: string;
  /** A post's custom excerpt, or what a tag or author says about itself. Searched too. */
  excerpt?: string | null;
  /** A post's public tags, by name: a search for one finds its posts. */
  tags?: string[];
  /** A post's authors, by name. Leave them out on a site with a single author, whose name would find every post. */
  authors?: string[];
  image?: string | null;
  /** Ghost's visibility: the dialog shows its badge. Defaults to `public`. */
  visibility?: string | null;
  /** When a post was published, in ISO format. As Ghost gives it: its year is that of the site's time zone. */
  publishedAt?: string | null;
}

/** Pagefind's own CustomRecord (index.addCustomRecord). */
export interface PagefindRecord {
  url: string;
  content: string;
  language: string;
  meta: Record<string, string>;
  filters: Record<string, string[]>;
  sort?: Record<string, string>;
}

/**
 * Pagefind ignores accents (ş = s), but the Turkish dotless ı isn't an accented i, so
 * "yurtdisinda" would never find "Yurtdışında". It is indexed as an i with a mark no
 * language puts there (U+033C, combining seagull below). Pagefind ignores the mark like any
 * accent, and showDotlessI turns it back into ı for display.
 */
const MARKED_I = 'i\u033c';

export const markDotlessI = (text: string): string => text.replaceAll('ı', MARKED_I);
export const showDotlessI = (text: string): string => text.replaceAll(MARKED_I, 'ı');

/**
 * Pagefind's Turkish stemming relies on vowel harmony, which an i in place of ı breaks:
 * "kadın" would no longer find "kadınlar". Under a code Pagefind has no stemming for, a
 * word finds the words that start with it, as most search engines do. A page in Turkish
 * still finds this index, as the only one there is.
 */
const languageFor = (language: string) => (/^tr\b/i.test(language) ? 'und' : language);

const sentence = (text: string) => (/[\p{L}\p{N}]$/u.test(text) ? `${text}.` : text);

/**
 * A post, page, tag or author as a record for Pagefind's `index.addCustomRecord()`.
 *
 * Everything in `meta` is searched, with a weight per field that the adapter sets: a match in
 * the title counts most. The title and excerpt are in the text as well, where Pagefind can
 * highlight them. The adapter doesn't repeat the title in the excerpt it shows. Tags and
 * authors are only in `meta`: in the text they would show up in excerpts.
 *
 * Kind and visibility are filters, which come back with a result but aren't searched: as
 * metadata, "members" would find every members-only post. The image has to be metadata; the
 * adapter ignores matches in it.
 *
 * A post's year, tags and authors are filters as well: visitors narrow the results with them.
 */
export function pagefindRecord(source: PagefindSource): PagefindRecord {
  const title = source.title.trim();
  const text = source.text?.trim() ?? '';
  const excerpt = source.excerpt?.trim() ?? '';
  // An excerpt can be just the start of the text.
  const parts = [title, excerpt && !text.startsWith(excerpt) ? sentence(excerpt) : '', text];

  const meta: Record<string, string> = { title: markDotlessI(title) };
  if (excerpt) meta.excerpt = markDotlessI(excerpt);
  if (source.tags?.length) meta.tags = markDotlessI(source.tags.join(', '));
  if (source.authors?.length) meta.authors = markDotlessI(source.authors.join(', '));
  if (source.image) meta.image = source.image;

  return {
    url: source.url,
    content: markDotlessI(parts.filter(Boolean).join(' ')),
    language: languageFor(source.language),
    meta,
    filters: { kind: [source.kind], visibility: [source.visibility || 'public'], ...filtersOf(source) },
    ...(source.publishedAt ? { sort: { date: new Date(source.publishedAt).toISOString() } } : {}),
  };
}

function filtersOf({ publishedAt, tags = [], authors = [] }: PagefindSource): Record<string, string[]> {
  const values = { year: publishedAt ? [publishedAt.slice(0, 4)] : [], tag: tags, author: authors };
  return Object.fromEntries(Object.entries(values).filter(([, list]) => list.length).map(([id, list]) => [id, list.map((value) => value.trim())]));
}
