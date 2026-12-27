import type { SearchItem, SynapsMediaSearchLabels } from './types';
import { appendHighlighted } from './highlight';

/** `date`: the post's, in the visitor's language, when the dialog shows dates. */
export type ItemRenderer = (item: SearchItem, query: string, labels: SynapsMediaSearchLabels, date?: string) => Node;

export function initial(name: string): string {
  return (name || '?').trim().charAt(0).toUpperCase() || '?';
}

/**
 * Names an element: `data-part` for the dialog's own styles and code, and `part`, with which a
 * page's ::part() rules reach it. The element takes `part` away again when the site's owner
 * chose the layout (see syncParts).
 */
export function setPart(el: Element, part: string): void {
  el.setAttribute('data-part', part);
  el.setAttribute('part', part);
}

/** The same for an element that's in the dialog already, where it may have no `part`. */
export function replacePart(el: Element, part: string): void {
  el.setAttribute('data-part', part);
  if (el.hasAttribute('part')) el.setAttribute('part', part);
}

/**
 * Makes `part` and `data-part` agree under `root`: a page's template or renderer only sets
 * `part`. With `exposed` off, no element keeps a `part`.
 */
export function syncParts(root: ParentNode, exposed: boolean): void {
  root.querySelectorAll('[part], [data-part]').forEach((el) => {
    setPart(el, el.getAttribute('part') ?? el.getAttribute('data-part')!);
    if (!exposed) el.removeAttribute('part');
  });
}

/** "+ Filter" at the end of a tag's or an author's line. */
function appendFilterButton(line: HTMLElement, item: SearchItem, labels: SynapsMediaSearchLabels): void {
  if (!item.filter) return;
  const button = h('button', 'item-filter', { type: 'button', tabindex: '-1' });
  button.textContent = `+ ${labels.filter}`;
  line.appendChild(button);
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, part: string | string[], attrs?: Record<string, string>): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  setPart(el, Array.isArray(part) ? part.join(' ') : part);
  if (attrs) for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/**
 * Default renderer for post/page-shaped items: image slot, title (with
 * highlight), badge, date, excerpt. Parts: `item item-<type> item-entry` — the
 * shared `item-entry` covers posts, pages and any custom type rendered here,
 * so a card layout styles them all with one selector.
 */
export const renderPostItem: ItemRenderer = (item, _query, labels, date) => {
  const a = h('a', ['item', `item-${item.type}`, 'item-entry'], { href: item.url });
  a.dataset.itemId = item.id;

  // Hidden by default (sodo shows no images); a card layout displays it with ::part(item-image).
  a.appendChild(renderItemImage(item));

  const title = h('h4', 'item-title');
  appendHighlighted(title, item.title || labels.untitled, item.title ? item.highlights?.title : undefined);
  a.appendChild(title);

  const badgeText = item.badge ?? visibilityBadge(item.visibility, labels);
  const badge = h('span', 'badge');
  badge.textContent = badgeText ?? '';
  if (date) {
    // On one line, in every layout.
    const info = h('span', 'item-info');
    const time = h('time', 'item-date', { datetime: item.publishedAt!.slice(0, 10) });
    time.textContent = date;
    info.append(...(badgeText ? [badge] : []), time);
    a.appendChild(info);
  } else if (badgeText) a.appendChild(badge);

  if (item.excerpt) {
    const excerpt = h('p', 'item-excerpt');
    appendHighlighted(excerpt, item.excerpt, item.highlights?.excerpt);
    a.appendChild(excerpt);
  }

  return a;
};

/** "12 Mar 2026": the date as written in `publishedAt`, whatever the visitor's time zone. */
export function formatDate(publishedAt: string | undefined, locale: string): string | undefined {
  const date = new Date(publishedAt?.slice(0, 10) ?? '');
  if (Number.isNaN(date.getTime())) return undefined;
  const options = { dateStyle: 'medium', timeZone: 'UTC' } as const;
  try {
    return new Intl.DateTimeFormat(locale, options).format(date);
  } catch {
    return new Intl.DateTimeFormat('en', options).format(date); // a locale the browser doesn't know
  }
}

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
  img.loading = 'lazy';
  img.decoding = 'async';
  img.alt = '';
  const resized = ghostSizes(url);
  if (resized) {
    img.sizes = 'auto, 300px';
    img.srcset = resized;
  }
  img.src = url;
  img.addEventListener('error', () => {
    // A site that doesn't resize: the original. A missing file leaves the placeholder showing,
    // not a broken-image icon.
    if (img.srcset) img.removeAttribute('srcset');
    else img.remove();
  });
  slot.replaceChildren(img);
  replacePart(slot, 'item-image');
}

/** Ghost's smaller versions of an uploaded image, as a `srcset`; the original can be megabytes. */
function ghostSizes(url: string): string | null {
  const [, start, file] = url.match(/^(.*\/content\/images\/)(\d{4}\/.+\.(?:jpe?g|png|webp))$/i) ?? [];
  return file ? [300, 600].map((width) => `${start}size/w${width}/${file} ${width}w`).join(', ') : null;
}

/** Default renderer for authors: avatar (or initial) + name. */
export const renderAuthorItem: ItemRenderer = (item, _query, labels) => {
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
  appendFilterButton(a, item, labels);

  return a;
};

/** Default renderer for tags: "#" prefix + name (+ optional post count, from meta.count). */
export const renderTagItem: ItemRenderer = (item, _query, labels) => {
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
  appendFilterButton(a, item, labels);

  return a;
};

export function defaultRendererFor(type: string): ItemRenderer {
  if (type === 'author') return renderAuthorItem;
  if (type === 'tag') return renderTagItem;
  return renderPostItem;
}
