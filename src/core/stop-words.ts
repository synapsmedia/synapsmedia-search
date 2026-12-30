import { fold } from './highlight';

/** How words are compared: like the search itself, without case or accents. */
const key = (word: string): string =>
  fold(word.normalize('NFC')).replaceAll('\u2019', "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '');

/**
 * The query without its stop words: words like "the" and "how", which are in nearly every post
 * and so only make it harder to find the right one. For before the search; show visitors what
 * they typed.
 *
 * Quoted text stays whole, and so does a query of nothing but stop words. A language that puts
 * no spaces between words has nothing to take out.
 */
export function withoutStopWords(query: string, stopWords: Iterable<string>): string {
  const ignored = new Set(Array.from(stopWords, key));
  ignored.delete(''); // or a lone "&" would go too
  if (!ignored.size) return query;
  const parts = query.match(/"[^"]*"?|[^\s"]+/g) ?? [];
  const kept = parts.filter((part) => part.startsWith('"') || !ignored.has(key(part)));
  return kept.length < parts.length && kept.some((part) => key(part)) ? kept.join(' ') : query;
}
