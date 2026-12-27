import type { SearchItem, SynapsMediaSearchLabels } from './types';
import { appendHighlighted } from './highlight';
import { visibilityBadge } from './render';

/**
 * No-JS customisation layer: a theme can put
 *   <sm-search><template data-for="post">…</template></sm-search>
 * in the light DOM. Elements inside carrying `data-field="title|excerpt|image|badge|date"`
 * get filled in; the root's `href` is set to the item URL; `data-item-id` is
 * set for CSS/JS hooks. Falls through to the built-in renderer when no
 * template is provided for that type.
 */
export function findTemplate(host: Element, type: string): HTMLTemplateElement | null {
  return host.querySelector<HTMLTemplateElement>(`template[data-for="${type}"]`);
}

export function renderFromTemplate(template: HTMLTemplateElement, item: SearchItem, _query: string, labels: SynapsMediaSearchLabels, date?: string): Node {
  const frag = template.content.cloneNode(true) as DocumentFragment;
  const root = frag.firstElementChild as HTMLElement | null;
  if (!root) return frag;

  root.dataset.itemId = item.id;
  if (root instanceof HTMLAnchorElement) root.href = item.url;

  root.querySelectorAll<HTMLElement>('[data-field]').forEach((el) => {
    const field = el.dataset.field;
    el.textContent = '';
    if (field === 'title') {
      appendHighlighted(el, item.title || labels.untitled, item.title ? item.highlights?.title : undefined);
    } else if (field === 'excerpt') {
      if (!item.excerpt) { el.hidden = true; return; }
      appendHighlighted(el, item.excerpt, item.highlights?.excerpt);
    } else if (field === 'badge') {
      const badge = item.badge ?? visibilityBadge(item.visibility, labels);
      if (!badge) { el.hidden = true; return; }
      el.textContent = badge;
    } else if (field === 'date') {
      if (!date) { el.hidden = true; return; }
      el.textContent = date;
    } else if (field === 'image') {
      if (el instanceof HTMLImageElement) {
        if (!item.image) { el.hidden = true; return; }
        el.src = item.image;
        el.alt = '';
      } else if (item.image) {
        el.style.backgroundImage = `url(${JSON.stringify(item.image)})`;
      }
    } else if (field === 'url') {
      el.textContent = item.url;
    }
  });

  return frag;
}
