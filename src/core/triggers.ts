/**
 * What opens search: clicks on `[data-ghost-search]` (Ghost's convention, also
 * `[data-sm-search]`), Cmd+K / Ctrl+K while the page has such a button, and a
 * `#/search` URL. The same rules as @tryghost/sodo-search (apps/sodo-search/src/app.tsx).
 *
 * `takeover` is for a page that still runs sodo-search (our loader added by code
 * injection): the listeners sit on `window` in the capture phase, which runs before
 * sodo's on `document`, and stop the event there. Hover and focus on a button are
 * stopped too, as sodo downloads its whole-site index on them.
 */
export const DEFAULT_TRIGGER_SELECTOR = '[data-ghost-search], [data-sm-search]';

export interface TriggerOptions {
  selector?: string;
  /** Cmd+K / Ctrl+K. Default true. */
  hotkey?: boolean;
  /** `#/search` opens search. Default true. */
  hashRouting?: boolean;
  takeover?: boolean;
}

export interface TriggerHandlers {
  open(source: 'click' | 'hotkey' | 'hash', event?: Event): void;
  /** A visitor is about to search (hover or focus on a button): a moment to start loading. */
  intent?(): void;
}

export function isSearchShortcut(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey'>, isMac: boolean): boolean {
  // Ctrl+K is "delete to end of line" in macOS text fields, so Macs only get Cmd+K.
  return (e.key === 'k' || e.key === 'K') && (e.metaKey || (!isMac && e.ctrlKey));
}

function isSearchUrl(): boolean {
  const [path] = window.location.hash.slice(1).split('?');
  return path === '/search' || path === '/search/';
}

/** Starts listening; returns a function that stops. Checks the current URL right away. */
export function listenForTriggers(handlers: TriggerHandlers, options: TriggerOptions = {}): () => void {
  const selector = options.selector || DEFAULT_TRIGGER_SELECTOR;
  const takeover = !!options.takeover;
  const target: Window | Document = takeover ? window : document;
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const trigger = (e: Event) => (e.target instanceof Element ? e.target.closest(selector) : null);
  const stop = (e: Event) => {
    if (takeover) e.stopImmediatePropagation();
  };

  const onClick = (e: Event) => {
    if (!trigger(e)) return;
    e.preventDefault();
    stop(e);
    handlers.open('click', e);
  };
  const onIntent = (e: Event) => {
    if (!trigger(e)) return;
    stop(e);
    handlers.intent?.();
  };
  const onKeydown = (e: Event) => {
    const key = e as KeyboardEvent;
    if (!isSearchShortcut(key, isMac) || !document.querySelector(selector)) return;
    e.preventDefault();
    e.stopPropagation();
    stop(e);
    handlers.open('hotkey', e);
  };
  const onHash = () => {
    if (!isSearchUrl()) return;
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    handlers.open('hash');
  };

  target.addEventListener('click', onClick, true);
  target.addEventListener('pointerover', onIntent, true);
  target.addEventListener('focusin', onIntent, true);
  if (options.hotkey !== false) target.addEventListener('keydown', onKeydown, takeover);
  if (options.hashRouting !== false) {
    window.addEventListener('hashchange', onHash);
    onHash();
  }

  return () => {
    target.removeEventListener('click', onClick, true);
    target.removeEventListener('pointerover', onIntent, true);
    target.removeEventListener('focusin', onIntent, true);
    target.removeEventListener('keydown', onKeydown, takeover);
    window.removeEventListener('hashchange', onHash);
  };
}

/** For pages that import search.js themselves: the buttons, hotkey and `#/search` open `element`. */
export function bindTriggers(element: { show(): void }, options: Omit<TriggerOptions, 'takeover'> = {}): () => void {
  return listenForTriggers({ open: () => element.show() }, options);
}
