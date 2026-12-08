import type { SearchItem } from '../../core/types';

/**
 * Search insights for the site owner: one "query" event per settled search and one
 * "click" event per opened result, posted to the search API. Sent as text/plain with
 * `keepalive`, so there's no CORS preflight and a click's event survives the
 * navigation it causes.
 *
 * A visitor can opt out per site: localStorage `sm_search_analytics_excluded_<siteKey>` = 1.
 */
const SEARCH_DEBOUNCE_MS = 600;

function exclusionKey(siteKey: string): string {
  return `sm_search_analytics_excluded_${siteKey}`;
}

export function isAnalyticsExcluded(siteKey: string): boolean {
  try {
    return localStorage.getItem(exclusionKey(siteKey)) === '1';
  } catch {
    return false;
  }
}

export function setAnalyticsExcluded(siteKey: string, excluded: boolean): void {
  try {
    if (excluded) localStorage.setItem(exclusionKey(siteKey), '1');
    else localStorage.removeItem(exclusionKey(siteKey));
  } catch {
    // storage may be unavailable (private browsing, etc.)
  }
}

export class SynapsMediaAnalytics {
  #url: string;
  #siteKey: string;
  #pendingTimer: ReturnType<typeof setTimeout> | null = null;
  #tracked = new Set<string>();

  constructor(url: string, siteKey: string) {
    this.#url = url;
    this.#siteKey = siteKey;
  }

  #send(body: Record<string, unknown>): void {
    if (isAnalyticsExcluded(this.#siteKey)) return;
    try {
      fetch(this.#url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }).catch(() => {});
    } catch {
      // ignore
    }
  }

  /** Called per rendered result set; only the query the visitor settles on is sent, once. */
  trackSearch(query: string, hits: number): void {
    if (this.#pendingTimer) clearTimeout(this.#pendingTimer);
    const q = query.trim();
    if (!q) return;
    this.#pendingTimer = setTimeout(() => {
      this.#pendingTimer = null;
      if (this.#tracked.has(q)) return;
      this.#tracked.add(q);
      this.#send({ type: 'query', q, hits });
    }, SEARCH_DEBOUNCE_MS);
  }

  trackClick(item: SearchItem, query: string): void {
    const q = query.trim();
    if (!q) return;
    const meta = item.meta ?? {};
    const primaryTag = meta.primaryTag as { slug?: string; name?: string } | undefined;
    this.#send({
      type: 'click',
      q,
      id: item.id,
      kind: (meta.kind as string) ?? item.type,
      url: item.url,
      title: item.title,
      tagSlug: primaryTag?.slug,
      tagName: primaryTag?.name,
    });
  }
}
