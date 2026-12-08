import type { SearchItem, SynapsMediaSearchLabels } from './types';
import { appendHighlighted } from './highlight';

export type ItemRenderer = (item: SearchItem, query: string, labels: SynapsMediaSearchLabels) => Node;

function initial(name: string): string {
  return (name || '?').trim().charAt(0).toUpperCase() || '?';
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, part: string | string[], attrs?: Record<string, string>): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.setAttribute('part', Array.isArray(part) ? part.join(' ') : part);
  if (attrs) for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/**
 * Default renderer for post/page-shaped items: image slot, title (with
 * highlight), badge, excerpt. Parts: `item item-<type> item-entry` — the
 * shared `item-entry` covers posts, pages and any custom type rendered here,
 * so a card layout styles them all with one selector.
 */
export const renderPostItem: ItemRenderer = (item, _query, labels) => {
  const a = h('a', ['item', `item-${item.type}`, 'item-entry'], { href: item.url });
  a.dataset.itemId = item.id;

  // Hidden by default (sodo shows no images); a card layout displays it with ::part(item-image).
  a.appendChild(renderItemImage(item));

  const title = h('h4', 'item-title');
  appendHighlighted(title, item.title || labels.untitled, item.title ? item.highlights?.title : undefined);
  a.appendChild(title);

  const badgeText = item.badge ?? visibilityBadge(item.visibility, labels);
  if (badgeText) {
    const badge = h('span', 'badge');
    badge.textContent = badgeText;
    a.appendChild(badge);
  }

  if (item.excerpt) {
    const excerpt = h('p', 'item-excerpt');
    appendHighlighted(excerpt, item.excerpt, item.highlights?.excerpt);
    a.appendChild(excerpt);
  }

  return a;
};

/** Ghost's visibility as a badge: members-only, paid-members only (paid or tiers), none for public. */
export function visibilityBadge(visibility: string | undefined, labels: SynapsMediaSearchLabels): string | undefined {
  if (!visibility || visibility === 'public') return undefined;
  return visibility === 'members' ? labels.membersOnly : labels.paidMembersOnly;
}

/**
 * The feature-image slot of a post. The <img> is lazy, so while the slot is
 * display:none the browser never downloads it. Without a URL yet it stays an
 * empty placeholder the element can fill later (see SearchAdapter.resolveImages).
 */
export function renderItemImage(item: SearchItem): HTMLElement {
  const slot = h('span', item.image ? 'item-image' : ['item-image', 'item-image-empty']);
  slot.setAttribute('aria-hidden', 'true');
  if (item.image) setItemImage(slot, item.image);
  return slot;
}

export function setItemImage(slot: Element, url: string): void {
  const img = document.createElement('img');
  img.src = url;
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  // A missing file leaves the placeholder showing, not a broken-image icon.
  img.addEventListener('error', () => img.remove(), { once: true });
  slot.replaceChildren(img);
  slot.setAttribute('part', 'item-image');
}

/** Default renderer for authors: avatar (or initial) + name. */
export const renderAuthorItem: ItemRenderer = (item) => {
  const a = h('a', ['item', 'item-author'], { href: item.url });
  a.dataset.itemId = item.id;

  if (item.image) {
    const img = h('img', 'avatar', { src: item.image, alt: '' });
    a.appendChild(img);
  } else {
    const fallback = h('span', 'avatar-fallback');
    fallback.textContent = initial(item.title);
    a.appendChild(fallback);
  }

  const title = h('h4', 'item-title');
  title.textContent = item.title;
  a.appendChild(title);

  return a;
};

/** Default renderer for tags: "#" prefix + name (+ optional post count, from meta.count). */
export const renderTagItem: ItemRenderer = (item) => {
  const a = h('a', ['item', 'item-tag'], { href: item.url });
  a.dataset.itemId = item.id;

  const prefix = h('span', 'tag-prefix');
  prefix.textContent = '#';
  a.appendChild(prefix);

  const title = h('h4', 'item-title');
  title.textContent = item.title;
  a.appendChild(title);

  const count = item.meta?.count;
  if (typeof count === 'number') {
    const countEl = h('span', 'item-count');
    countEl.textContent = String(count);
    a.appendChild(countEl);
  }

  return a;
};

export function defaultRendererFor(type: string): ItemRenderer {
  if (type === 'author') return renderAuthorItem;
  if (type === 'tag') return renderTagItem;
  return renderPostItem;
}
