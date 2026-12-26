import { fold } from '../../core/highlight';
import type { FilterValue } from '../../core/types';

/** An index's filters with their values: `{ year: { 2026: 12 }, tag: { News: 4 } }`. */
export type FilterCounts = Record<string, Record<string, number> | undefined>;

export interface Candidate extends FilterValue {
  /** The search without the words that name the filter. */
  query: string;
}

const wordsOf = (text: string) => fold(text.normalize('NFC')).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/**
 * The filters that the end of `query` can stand for, best first: a year that has posts, or a
 * tag or author with a word that starts with the last one typed ("jon", "weber" and "jonas
 * web" are all Jonas Weber). A tag or an author only next to other words: alone, its own line
 * in the results has the button.
 */
export function filterCandidates(query: string, counts: FilterCounts, chosen: readonly FilterValue[]): Candidate[] {
  const typed = [...query.matchAll(/[\p{L}\p{M}\p{N}]+/gu)];
  const last = typed[typed.length - 1];
  if (!last) return [];
  const isChosen = (id: string, value: string) => chosen.some((filter) => filter.id === id && filter.value === value);
  /** What comes before the word at `index`. */
  const before = (index: number) => query.slice(0, typed[index].index).trim();

  const year = last[0];
  if (/^\d{4}$/.test(year) && counts.year?.[year] && !isChosen('year', year)) return [{ id: 'year', value: year, query: before(typed.length - 1) }];

  const words = typed.map(([word]) => fold(word.normalize('NFC')));
  const start = words[words.length - 1];
  const found: { candidate: Candidate; exact: boolean; count: number }[] = [];
  for (const id of ['tag', 'author']) {
    for (const [value, count] of Object.entries(counts[id] ?? {})) {
      if (!count || isChosen(id, value)) continue;
      const name = wordsOf(value);
      // One or two letters begin too many names.
      if (!name.some((word) => word === start || (start.length > 2 && word.startsWith(start)))) continue;
      let from = words.length - 1;
      while (from > 0 && name.includes(words[from - 1])) from -= 1;
      const rest = before(from);
      if (rest) found.push({ candidate: { id, value, query: rest }, exact: name.join(' ') === words.slice(from).join(' '), count });
    }
  }
  return found.sort((a, b) => Number(b.exact) - Number(a.exact) || b.count - a.count).map(({ candidate }) => candidate);
}
