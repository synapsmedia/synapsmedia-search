import type { HighlightRanges } from './types';

/**
 * Word-prefix highlighter, ported from @tryghost/sodo-search's
 * getMatchIndexes/getHighlightParts. Used as a fallback for adapters (like
 * the Ghost Content API one) that don't return their own highlight ranges —
 * a backend that already ranks/snippets server-side (Typesense, Algolia, …)
 * should map its own `<mark>` spans to ranges instead of going through this.
 */
export function matchRanges(text: string, query: string): HighlightRanges {
  if (!text || !query) return [];

  let pattern = '';
  query
    .split(' ')
    .filter(Boolean)
    .forEach((word, idx) => {
      const escaped = word.replace(/\W/g, '\\$&');
      pattern += idx > 0 ? `|^${escaped}|\\s${escaped}` : `^${escaped}|\\s${escaped}`;
    });
  if (!pattern) return [];

  const re = new RegExp(pattern, 'ig');
  const ranges: HighlightRanges = [];
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    // The pattern includes the leading \s boundary in the match; trim it back off.
    const leading = /^\s/.test(m[0]) ? 1 : 0;
    ranges.push([start + leading, start + m[0].length]);
  }
  return ranges;
}

/**
 * Trims an excerpt so the first match isn't buried, with sodo's exact rule
 * (HighlightedSection): when the first match starts past 50 chars, show
 * `'...' + text.slice(start - 20)`. sodo's match start includes the
 * whitespace before the word, while our ranges skip it, hence the -1.
 */
export function trimExcerptToMatch(text: string, ranges: HighlightRanges): { text: string; ranges: HighlightRanges } {
  const first = ranges[0];
  if (!first) return { text, ranges };
  const sodoStart = first[0] > 0 ? first[0] - 1 : 0;
  if (sodoStart <= 50) return { text, ranges };

  const cut = sodoStart - 20;
  const ellipsis = '...';
  const shift = cut - ellipsis.length;
  const adjusted: HighlightRanges = ranges
    .filter(([s]) => s >= cut)
    .map(([s, e]) => [s - shift, e - shift]);
  return { text: ellipsis + text.slice(cut), ranges: adjusted };
}

/** Renders text + ranges into DOM nodes, appended to `parent`. Never uses innerHTML on untrusted text. */
export function appendHighlighted(parent: Node, text: string, ranges: HighlightRanges | undefined, markPart = 'mark'): void {
  if (!ranges || ranges.length === 0) {
    parent.appendChild(document.createTextNode(text));
    return;
  }
  const doc = parent.ownerDocument ?? document;
  let last = 0;
  for (const [start, end] of ranges) {
    if (start > last) parent.appendChild(doc.createTextNode(text.slice(last, start)));
    const mark = doc.createElement('mark');
    mark.setAttribute('part', markPart);
    mark.textContent = text.slice(start, end);
    parent.appendChild(mark);
    last = Math.max(last, end);
  }
  if (last < text.length) parent.appendChild(doc.createTextNode(text.slice(last)));
}
