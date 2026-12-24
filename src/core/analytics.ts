import type { SearchAdapter, SearchItem, SearchResponse } from './types';

/**
 * Search analytics for the site owner: one "query" event per settled search and one "click"
 * event per opened result, posted as JSON to an endpoint of the site's choice. It listens to
 * the dialog's own events, so it works with any adapter.
 *
 * Sent as text/plain with `keepalive`, so there's no CORS preflight and a click's event
 * survives the navigation it causes.
 *
 * A visitor can opt out on a site: localStorage `sm_search_analytics_excluded` = 1.
 */
const SETTLE_MS = 600;
const EXCLUSION_KEY = 'sm_search_analytics_excluded';

type SearchElement = HTMLElement & { adapter?: SearchAdapter | null };

function isExcluded(): boolean {
  try {
    return localStorage.getItem(EXCLUSION_KEY) === '1';
  } catch {
    return false;
  }
}

/** Posts on the site; a tag or author found next to them isn't a hit. */
const hitsOf = (response: SearchResponse): number =>
  response.sections
    .filter(({ id }) => id !== 'tags' && id !== 'authors')
    .reduce((sum, { total, items }) => sum + (total ?? items.length), 0);

/** Starts sending the searches made in this dialog to `url`. */
export function trackSearches(element: SearchElement, url: string): void {
  const sent = new Set<string>();
  let settle: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const send = (event: Record<string, unknown>) => {
    if (isExcluded()) return;
    try {
      // The adapter that answered: one that fell back to another names that one.
      const body = JSON.stringify({ ...event, adapter: element.adapter?.name });
      fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body }).catch(() => {});
    } catch {
      // ignore
    }
  };

  // Only the query the visitor settles on is sent, once per page.
  element.addEventListener('sm-search:results', (e) => {
    const { query, response } = (e as CustomEvent<{ query: string; response: SearchResponse }>).detail;
    const q = query.trim();
    clearTimeout(timer);
    settle = () => {
      settle = null;
      if (!q || sent.has(q)) return;
      sent.add(q);
      send({ type: 'query', q, hits: hitsOf(response) });
    };
    timer = setTimeout(() => settle?.(), SETTLE_MS);
  });

  element.addEventListener('sm-search:select', (e) => {
    const { item, query } = (e as CustomEvent<{ item: SearchItem; query: string }>).detail;
    const q = query.trim();
    if (!q) return;
    // The page is about to go: a search answered just now is settled too.
    clearTimeout(timer);
    settle?.();
    const meta = item.meta ?? {};
    const primaryTag = meta.primaryTag as { slug?: string; name?: string } | undefined;
    send({
      type: 'click',
      q,
      id: item.id,
      kind: (meta.kind as string) ?? item.type,
      url: item.url,
      title: item.title,
      tagSlug: primaryTag?.slug,
      tagName: primaryTag?.name,
    });
  });
}
