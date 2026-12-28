/**
 * The loader: the small classic script a page includes (loader*.js), and start.js
 * for module users. It costs almost nothing until a visitor
 * shows they're about to search:
 *
 *   - listens for search buttons, Cmd/Ctrl+K and `#/search` (core/triggers.ts);
 *   - on hover or focus of a button, loads the dialog (search.js), the adapter
 *     (adapters/<name>.js) and the locale pack (locales/<lang>.js) together;
 *   - on a click, the shortcut or `#/search`, loads them if needed and opens.
 *
 * Settings, lowest first: the loader's default adapter, its script tag
 * (`data-*`, or the query string of its `src`, the only option through Ghost's
 * `sodoSearch.url`), what `start()` is given, then a
 * `<script type="application/json" data-sm-search-config>` block, anywhere on the page.
 *
 * A loader that isn't deferred runs before the rest of the page is there, block included.
 * It listens right away, so an early click isn't lost, and takes its settings once the
 * page is parsed: before anything loads, and before sodo's deferred script runs.
 *
 * On a page that still runs Ghost's sodo-search (this loader added by code
 * injection), it takes over: its listeners run first and stop sodo's, and Ghost's
 * Content API key and locale are read from sodo's own script tag.
 */
import type { AdapterEnv, AdapterModule, CommandHandler, SearchAdapter, SearchConfig } from '../core/types';
import { pickLocale } from '../core/i18n';
import { listenForTriggers, type TriggerOptions } from '../core/triggers';


export interface StartOptions {
  /** The folder the bundles are in, ending in `/`. */
  base: string;
  /** The tag to read `data-*` settings from; the loader's own `<script>`. */
  script?: HTMLScriptElement | null;
  /** The adapter when nothing else names one. */
  defaultAdapter?: string | null;
  /** A bundle in adapters/ ('ghost', 'pagefind'), the URL of an adapter module, or null for none. */
  adapter?: string | null;
  /** Options for the adapter's `createAdapter`. */
  options?: Record<string, unknown>;
  locale?: string;
  /** The page's own strings, over the locale pack and the site's. */
  labels?: Record<string, string>;
  config?: SearchConfig;
  triggers?: Omit<TriggerOptions, 'takeover'>;
  /** 'idle': load everything once the page is idle, instead of on intent. */
  preload?: 'intent' | 'idle';
}

/** What the page can see of a started loader. */
export interface Loader {
  /** Loads the dialog, adapter and locale (once); resolves with the element. */
  load(): Promise<SearchElement>;
  open(): void;
}

type SearchElement = HTMLElement & {
  adapter: SearchAdapter | null;
  translations: Record<string, string> | null;
  labels: Record<string, string | null>;
  config: Record<string, unknown> | null;
  registerCommand(name: string, handler: CommandHandler): () => void;
  show(): void;
};

type Settings = Omit<StartOptions, 'base' | 'script' | 'defaultAdapter'>;

const LOADER_MARK = 'data-sm-search-loader';
const ADAPTER_NAME = /^[a-z0-9-]+$/;
const warn = (message: string, ...rest: unknown[]) => console.warn(`[synapsmedia-search] ${message}`, ...rest);

/** The script tag's settings: its query string, then its data-* attributes (camelCase keys). */
function scriptParams(script: HTMLScriptElement | null | undefined): Record<string, string> {
  const params: Record<string, string> = {};
  try {
    if (script?.src) {
      new URL(script.src, location.href).searchParams.forEach((value, key) => {
        params[key.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = value;
      });
    }
  } catch {
    // a malformed src: no query settings
  }
  for (const [key, value] of Object.entries(script?.dataset ?? {})) if (value !== undefined) params[key] = value;
  return params;
}

const flag = (value: string | undefined) => (value === undefined ? undefined : value !== 'false');
const number = (value: string | undefined) => (value === undefined || value === '' ? undefined : Number(value));

function settingsFromParams(params: Record<string, string>): Settings {
  const config: SearchConfig = {};
  if (params.theme) config.theme = params.theme as SearchConfig['theme'];
  if (params.layout) config.layout = params.layout as SearchConfig['layout'];
  if (params.debounce) config.debounce = number(params.debounce);
  if (params.pageSize) config.pageSize = number(params.pageSize);
  if (params.minQueryLength) config.minQueryLength = number(params.minQueryLength);
  return {
    adapter: params.adapter,
    locale: params.locale,
    config,
    triggers: { selector: params.triggerSelector, hotkey: flag(params.hotkey), hashRouting: flag(params.hashRouting) },
    preload: params.preload === 'idle' ? 'idle' : undefined,
  };
}

/** The page's `<script type="application/json" data-sm-search-config>`, if any. While the page is still being parsed, it may come later. */
function settingsFromPage(parsed: boolean): Settings {
  const block = document.querySelector<HTMLScriptElement>('script[type="application/json"][data-sm-search-config]');
  if (!block) return {};
  try {
    const value = JSON.parse(block.textContent || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch (error) {
    if (parsed) warn('ignoring the data-sm-search-config block, it is not valid JSON', error);
    return {};
  }
}

/** Later layers win; `config`, `labels`, `options` and `triggers` merge key by key. */
function merge(...layers: Settings[]): Settings {
  const out: Settings = {};
  for (const layer of layers) {
    for (const [key, value] of Object.entries(layer) as [keyof Settings, any][]) {
      if (value === undefined) continue;
      if (key === 'config' || key === 'labels' || key === 'options' || key === 'triggers') {
        const defined = Object.fromEntries(Object.entries(value ?? {}).filter(([, v]) => v !== undefined));
        (out as any)[key] = { ...(out as any)[key], ...defined };
      } else {
        (out as any)[key] = value;
      }
    }
  }
  return out;
}

function domReady(): Promise<void> {
  if (document.readyState !== 'loading') return Promise.resolve();
  return new Promise((resolve) => document.addEventListener('DOMContentLoaded', () => resolve(), { once: true }));
}

/** iOS opens the on-screen keyboard only for a focus inside the tap: hold it on a stand-in while we load. */
function focusStandIn(): HTMLInputElement {
  const input = document.createElement('input');
  input.setAttribute('aria-hidden', 'true');
  input.style.cssText = 'opacity:0;position:fixed;top:0;left:0;width:1px;height:1px;';
  document.body.appendChild(input);
  input.focus();
  return input;
}

export function start(startOptions: StartOptions): Loader {
  const root = document.documentElement;
  const own = startOptions.script ?? null;

  // A second loader on the page (e.g. both sodoSearch.url and code injection): the first one wins.
  if (root.hasAttribute(LOADER_MARK)) {
    warn('another loader already runs on this page; this one does nothing.');
    return { load: () => Promise.reject(new Error('not started')), open() {} };
  }
  root.setAttribute(LOADER_MARK, '');

  // Ghost's own search tag: this loader's, through sodoSearch.url, or sodo-search's, to take over.
  const ghostTag = own?.hasAttribute('data-sodo-search')
    ? own
    : document.querySelector<HTMLScriptElement>('script[data-sodo-search]');
  const takeover = !!ghostTag && ghostTag !== own;

  const params = scriptParams(own);
  const { script: _s, base, defaultAdapter, ...given } = startOptions;

  const adminUrl = (ghostTag?.dataset.sodoSearch || location.origin).replace(/\/+$/, '');
  const siteUrl = location.origin + new URL(adminUrl, location.href).pathname.replace(/\/+$/, '');

  let settings: Settings = {}; // final once the page is parsed, which load() waits for
  let loading: Promise<SearchElement> | null = null;
  let loaded: SearchElement | null = null;

  const load = (): Promise<SearchElement> => {
    loading ??= (async () => {
      await domReady();
      const locale = settings.locale || ghostTag?.dataset.locale || root.lang || 'en';
      const env: AdapterEnv = { adminUrl, siteUrl, contentApiKey: ghostTag?.dataset.key || null, locale, params };
      const localePack = pickLocale(locale, __LOCALES__);
      const adapterUrl = !settings.adapter ? null
        : ADAPTER_NAME.test(settings.adapter) ? `${base}adapters/${settings.adapter}.js`
        : new URL(settings.adapter, document.baseURI).href;

      const el = (document.querySelector('sm-search') as SearchElement | null)
        ?? (document.body.appendChild(document.createElement('sm-search')) as SearchElement);

      // The adapter is created as soon as its module arrives, while the dialog is still
      // downloading, so whatever it fetches first (a site's settings) runs alongside.
      // An adapter the page set already (before the bundle loaded) stays.
      const createAdapter = (adapterModule: AdapterModule | null): SearchAdapter | null => {
        if (el.adapter || !adapterModule?.createAdapter) return null;
        try {
          return adapterModule.createAdapter(settings.options ?? {}, env);
        } catch (error) {
          warn(`the ${settings.adapter} adapter could not start: ${error instanceof Error ? error.message : error}`);
          return null;
        }
      };

      const [core, adapter, pack] = await Promise.all([
        import(/* @vite-ignore */ `${base}search.js`),
        adapterUrl
          ? (import(/* @vite-ignore */ adapterUrl) as Promise<AdapterModule>).then(createAdapter, (error) => {
              warn(`could not load the adapter ${adapterUrl}`, error);
              return null;
            })
          : null,
        localePack
          ? import(/* @vite-ignore */ `${base}locales/${localePack}.js`).then((m) => m.default, () => null)
          : null,
      ]);
      core.defineSynapsMediaSearch();

      if (!el.hasAttribute('locale')) el.setAttribute('locale', locale);
      if (pack) el.translations = pack;
      if (settings.config) el.config = settings.config as Record<string, unknown>;
      if (settings.labels) el.labels = settings.labels;
      if (adapter && !el.adapter) el.adapter = adapter;

      el.dispatchEvent(new CustomEvent('sm-search:ready', { bubbles: true, composed: true, detail: { element: el, adapter: el.adapter } }));
      loaded = el;
      return el;
    })().catch((error) => {
      loading = null; // the next attempt tries again
      warn('could not load search', error);
      throw error;
    });
    return loading;
  };

  const open = (source?: string) => {
    if (loaded) {
      loaded.show();
      return;
    }
    const standIn = source === 'click' && document.body ? focusStandIn() : null;
    load()
      .then((el) => el.show(), () => {})
      .finally(() => standIn && setTimeout(() => standIn.remove(), 300));
  };

  const intent = () => {
    load().catch(() => {});
  };
  const listen = (parsed: boolean) => {
    settings = merge({ adapter: defaultAdapter ?? undefined }, settingsFromParams(params), given, settingsFromPage(parsed));
    // Whether `#/search` in the address is ours to handle is known only once the page is parsed.
    const stop = listenForTriggers({ open, intent }, { ...settings.triggers, ...(parsed ? {} : { hashRouting: false }), takeover });
    if (parsed && settings.preload === 'idle') {
      const idle = (window as any).requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 1));
      const whenIdle = () => idle(intent);
      if (document.readyState === 'complete') whenIdle();
      else window.addEventListener('load', whenIdle, { once: true });
    }
    return stop;
  };

  if (document.readyState === 'loading') {
    const stop = listen(false);
    // 'interactive': parsed, and the deferred scripts (sodo's among them) haven't run yet.
    document.addEventListener('readystatechange', () => {
      stop();
      listen(true);
    }, { once: true });
  } else {
    listen(true);
  }

  return { load, open: () => open() };
}
