import type {
  CommandHandler,
  CommandResult,
  SearchAdapter,
  SearchConfig,
  SearchContext,
  SearchItem,
  SearchLayout,
  SearchResponse,
  SearchSection,
  SiteSettings,
  SynapsMediaSearchLabels,
  Translations,
} from './types';
import { Commands } from './commands';
import { cleanStrings, dirForLocale, mergeLabels } from './i18n';
import { DIALOG_STYLES, LAYOUTS } from './dialog-styles';
import { FieldFilters } from './filters';
import { lockBodyScroll, unlockBodyScroll } from './scroll-lock';
import { defaultRendererFor, formatDate, replacePart, setItemImage, setPart, syncParts, type ItemRenderer } from './render';
import { findTemplate, renderFromTemplate } from './templates';

/** Sections every adapter shares, named by the element in the visitor's language. */
const SECTION_LABELS: Record<string, keyof SynapsMediaSearchLabels> = {
  posts: 'posts',
  pages: 'pages',
  authors: 'authors',
  tags: 'tags',
};

/** Properties a page may set before the element is defined (see #upgradeProperty). */
const UPGRADED_PROPERTIES = ['adapter', 'translations', 'labels', 'config', 'renderers'] as const;

interface FlatItem {
  sectionId: string;
  item: SearchItem;
  position: number; // 1-based, within its section (the `position` adapters receive in onSelect)
}

function emit<T>(el: HTMLElement, name: string, detail: T, cancelable = false): CustomEvent<T> {
  const event = new CustomEvent<T>(`sm-search:${name}`, { detail, bubbles: true, composed: true, cancelable });
  el.dispatchEvent(event);
  return event;
}

/**
 * <sm-search> — a self-contained search dialog, styled to match
 * @tryghost/sodo-search out of the box but restylable with CSS custom
 * properties, ::part(), slots, <template> overrides, or the `renderers`
 * property. Backend-agnostic: assign `.adapter`, or answer the
 * `sm-search:query` event with `event.detail.respondWith(promise)`.
 *
 * Strings come in layers, lowest first: built-in English, `translations` (a
 * locale pack), the site's settings an adapter brings (`setSiteSettings`), and
 * `labels`, the page's own. Settings likewise: the adapter's, then `config`,
 * then attributes. Each layer is kept apart, so a locale pack that loads late
 * never undoes the page's labels.
 *
 * The look is the other way round: what the site's owner chose (`setSiteSettings`)
 * wins over the page, value by value, and everything else is the page's. See
 * docs/theming.md.
 *
 * The element doesn't listen for search buttons itself: a loader does, or
 * `bindTriggers(element)` (core/triggers.ts).
 */
export class SynapsMediaSearchElement extends HTMLElement {
  static get observedAttributes() {
    return ['open', 'locale', 'theme', 'placeholder'];
  }

  #root: ShadowRoot;
  #dialog!: HTMLDialogElement;
  #input!: HTMLInputElement;
  #spinner!: HTMLElement;
  #clearBtn!: HTMLButtonElement;
  #cancelBtn!: HTMLButtonElement;
  #messageEl!: HTMLElement;
  #resultsEl!: HTMLElement;
  #filters!: FieldFilters;
  #newestFirst = false;
  #fieldEl!: HTMLElement;
  #footerSlot!: HTMLElement;
  #boxEl!: HTMLElement;
  #tokensStyle!: HTMLStyleElement;

  #adapter: SearchAdapter | null = null;
  #adapterInitPromise: Promise<void> | null = null;
  #translations: Translations = {};
  #siteLabels: Translations = {};
  #pageLabels: Translations = {};
  #labels: SynapsMediaSearchLabels & Translations = mergeLabels();
  #siteConfig: SearchConfig = {};
  #pageConfig: SearchConfig = {};
  /** The `theme` attribute as the page set it; null when the element reflects a config theme. */
  #pageTheme: string | null = null;
  #reflectingTheme = false;
  /** The site's owner chose the layout: the page's ::part() rules, templates and renderers don't apply. */
  #ownerLayout = false;
  #showDates = false;
  #renderers: Partial<Record<string, ItemRenderer>> = {};

  #query = '';
  #lastResponse: SearchResponse | null = null;
  #shown = new Map<string, number>(); // sectionId -> number of items currently displayed
  #flat: FlatItem[] = [];
  #selectedId: string | null = null;
  #abort: AbortController | null = null;
  #debounceTimer: ReturnType<typeof setTimeout> | null = null;
  #requestSeq = 0;
  #commands = new Commands();
  /** The text of the command that is running. */
  #running: string | null = null;

  constructor() {
    super();
    this.#root = this.attachShadow({ mode: 'open', delegatesFocus: true });
    this.#buildShadowDom();
    this.#pageTheme = this.getAttribute('theme');
    for (const name of UPGRADED_PROPERTIES) this.#upgradeProperty(name);
  }

  /**
   * A page can set properties on <sm-search> before its bundle defines it (the
   * element is created early, the bundle loads on demand). Those land on the
   * instance itself and would hide our accessors: take them over.
   */
  #upgradeProperty(name: (typeof UPGRADED_PROPERTIES)[number]) {
    if (!Object.prototype.hasOwnProperty.call(this, name)) return;
    const value = (this as any)[name];
    delete (this as any)[name];
    (this as any)[name] = value;
  }

  // ---- public API -----------------------------------------------------

  get adapter(): SearchAdapter | null {
    return this.#adapter;
  }
  set adapter(value: SearchAdapter | null) {
    this.#adapter = value;
    this.#adapterInitPromise = null;
  }

  /** Every string as shown now, all layers applied. Setting it adds the page's own (merged; `null` removes one). */
  get labels(): SynapsMediaSearchLabels & Translations {
    return this.#labels;
  }
  set labels(value: Partial<Record<string, string | null>>) {
    const next: Record<string, string> = { ...this.#pageLabels };
    for (const [key, text] of Object.entries(value || {})) {
      if (typeof text === 'string' && text) next[key] = text;
      else delete next[key];
    }
    this.#pageLabels = next as Translations;
    this.#updateLabels();
  }

  /** The locale pack (locales/<lang>.js), below the site's and the page's labels. */
  get translations(): Translations {
    return this.#translations;
  }
  set translations(value: Translations | null) {
    this.#translations = cleanStrings(value);
    this.#updateLabels();
  }

  /** Settings besides strings, merged into what's set (`null` removes one). Attributes win over these. */
  get config(): SearchConfig {
    const config = { ...this.#siteConfig, ...this.#pageConfig };
    for (const key of LOOK_KEYS) if (this.#siteConfig[key]) (config as Record<string, unknown>)[key] = this.#siteConfig[key];
    return config;
  }
  set config(value: Partial<Record<keyof SearchConfig, unknown>> | null) {
    this.#pageConfig = mergeConfig(this.#pageConfig, value);
    this.#applyConfig();
  }

  /**
   * For adapters: the site's own settings, e.g. what its owner chose in a dashboard. Its
   * theme, layout, tokens and colours win over the page's: pass only what was really chosen.
   * The rest is below the page's `labels` and `config`. Replaces what an adapter set before.
   */
  setSiteSettings(settings: SiteSettings | null): void {
    this.#siteLabels = cleanStrings(settings?.labels);
    this.#siteConfig = mergeConfig({}, settings?.config ?? null);
    this.#updateLabels();
    this.#applyConfig();
  }

  /** A string in the visitor's language: `labels[key]`, else `fallback`, else the key. */
  t(key: string, fallback?: string): string {
    return this.#labels[key] ?? fallback ?? key;
  }

  /**
   * Lets visitors type `/name` in the search field, with words after it, and press Enter to run
   * `handler`. Such text is never searched for. A name that's taken is replaced. Returns a
   * function that takes the command away.
   */
  registerCommand(name: string, handler: CommandHandler): () => void {
    return this.#commands.register(name, handler);
  }

  get renderers(): Partial<Record<string, ItemRenderer>> {
    return this.#renderers;
  }
  set renderers(value: Partial<Record<string, ItemRenderer>>) {
    this.#renderers = value || {};
  }

  /**
   * Wait after the last keypress before searching, in ms. The `debounce`
   * attribute wins; otherwise the adapter's own suggestion (0 for Ghost's
   * in-browser index), otherwise 200: about the gap between keys inside a
   * word for an average typist, and short enough that with a network round
   * trip on top results still arrive well under half a second.
   */
  get debounce(): number {
    const own = parseDebounce(this.getAttribute('debounce')) ?? parseDebounce(this.config.debounce);
    if (own !== null) return own;
    const suggested = this.#adapter?.debounce;
    return typeof suggested === 'number' && suggested >= 0 ? suggested : DEFAULT_DEBOUNCE_MS;
  }
  set debounce(v: number) {
    this.setAttribute('debounce', String(v));
  }

  get minQueryLength(): number {
    return positive(this.getAttribute('min-query-length')) ?? positive(this.config.minQueryLength) ?? 1;
  }

  get pageSize(): number {
    return positive(this.getAttribute('page-size')) ?? positive(this.config.pageSize) ?? 10;
  }

  get locale(): string {
    return this.getAttribute('locale') || 'en';
  }

  get dir(): 'ltr' | 'rtl' {
    return (this.getAttribute('dir') as 'ltr' | 'rtl') || dirForLocale(this.locale);
  }

  show(): void {
    if (this.hasAttribute('open')) return;
    const evt = emit(this, 'open', {}, true);
    if (evt.defaultPrevented) return;
    this.setAttribute('open', '');
  }

  close(): void {
    if (!this.hasAttribute('open')) return;
    const evt = emit(this, 'close', {}, true);
    if (evt.defaultPrevented) return;
    this.removeAttribute('open');
  }

  toggle(): void {
    if (this.hasAttribute('open')) this.close();
    else this.show();
  }

  /** Programmatically run a query (also updates the visible input if open). */
  search(query: string): void {
    this.#input.value = query;
    this.#syncValueUi();
    this.#runQuery(query, 0);
  }

  setQuery(query: string): void {
    this.search(query);
  }

  refresh(): void {
    if (this.#query || this.#filters.chosen.length) this.#runQuery(this.#query, 0);
  }

  // ---- lifecycle --------------------------------------------------------

  connectedCallback() {
    this.#updateLabels();
    // No theme attribute = light, like sodo (which has no dark mode). theme="dark" / "auto" opt in.
    this.#applyConfig();
  }

  disconnectedCallback() {
    if (this.hasAttribute('open')) unlockBodyScroll();
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
    if (name === 'theme' && !this.#reflectingTheme) this.#pageTheme = newValue;
    if (oldValue === newValue) return;
    if (name === 'theme' && !this.#reflectingTheme) this.#applyConfig();
    else if (name === 'open') {
      if (newValue !== null) this.#onOpen();
      else this.#onClose();
    } else if (name === 'placeholder') {
      this.#syncValueUi();
    } else if (name === 'locale') {
      this.#dialog.setAttribute('dir', this.dir);
    }
  }

  // ---- shadow DOM construction -------------------------------------------

  #buildShadowDom() {
    const style = document.createElement('style');
    style.textContent = DIALOG_STYLES;
    this.#root.appendChild(style);
    // Tokens from the settings (#applyConfig), after the styles above.
    this.#tokensStyle = document.createElement('style');
    this.#root.appendChild(this.#tokensStyle);

    const dialog = document.createElement('dialog');
    dialog.id = 'dialog';
    setPart(dialog, 'dialog');
    dialog.addEventListener('cancel', (e) => {
      // native Esc handling on <dialog> — let close() run the cancelable event pipeline instead
      e.preventDefault();
      this.close();
    });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) this.close(); // click on ::backdrop area outside the shell
    });
    this.#dialog = dialog;

    const shell = document.createElement('div');
    shell.className = 'sms-shell';
    shell.addEventListener('mousedown', (e) => {
      if (e.target === shell) this.close();
    });

    const box = document.createElement('div');
    box.className = 'sms-box';
    setPart(box, 'box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', this.#labels.searchPlaceholder);
    this.#boxEl = box;

    // header / field
    const field = document.createElement('form');
    field.className = 'sms-field';
    setPart(field, 'header');
    // Enter in the input, unless it opened a result (#onInputKeydown).
    field.addEventListener('submit', (e) => {
      e.preventDefault();
      this.#runCommand();
    });
    this.#fieldEl = field;

    // sodo's leading 16px box: the search icon while empty, the clear button once there's a query.
    const lead = document.createElement('div');
    lead.className = 'sms-lead';
    const iconSlot = document.createElement('slot');
    iconSlot.name = 'icon';
    iconSlot.innerHTML = searchIconSvg();
    setPart(iconSlot, 'icon');
    iconSlot.setAttribute('aria-hidden', 'true');
    lead.appendChild(iconSlot);

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    setPart(clearBtn, 'clear');
    clearBtn.hidden = true;
    clearBtn.innerHTML = clearIconSvg();
    clearBtn.setAttribute('aria-label', this.#labels.clearSearch);
    clearBtn.addEventListener('click', () => {
      this.#input.value = '';
      this.#filters.clear();
      this.#onInput();
      this.#input.focus();
    });
    this.#clearBtn = clearBtn;
    lead.appendChild(clearBtn);
    field.appendChild(lead);

    const input = document.createElement('input');
    setPart(input, 'input');
    input.type = 'search';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', 'results');
    input.addEventListener('input', () => this.#onInput());
    input.addEventListener('keydown', (e) => this.#onInputKeydown(e));
    this.#input = input;
    this.#filters = new FieldFilters({
      input,
      onChange: () => {
        this.#syncValueUi();
        this.#runQuery(input.value, 0);
      },
    });
    field.append(this.#filters.element);
    // The input doesn't fill the field while there are filters: the empty rest is still its own.
    field.addEventListener('click', (e) => !(e.target as Element).closest('button') && input.focus());

    const spinner = document.createElement('span');
    setPart(spinner, 'spinner');
    spinner.hidden = true;
    spinner.setAttribute('aria-hidden', 'true');
    spinner.innerHTML = spinnerSvg();
    this.#spinner = spinner;
    field.appendChild(spinner);

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    setPart(cancelBtn, 'cancel');
    cancelBtn.textContent = this.#labels.cancel;
    this.#cancelBtn = cancelBtn;
    cancelBtn.addEventListener('click', () => this.close());
    field.appendChild(cancelBtn);

    box.appendChild(field);

    const headerEndSlot = document.createElement('slot');
    headerEndSlot.name = 'header-end';
    box.appendChild(headerEndSlot);

    // Always there, so that screen readers announce what comes in it.
    const message = document.createElement('div');
    message.setAttribute('role', 'status');
    this.#messageEl = message;
    box.appendChild(message);

    // results
    const results = document.createElement('div');
    results.id = 'results';
    setPart(results, 'results');
    results.setAttribute('role', 'listbox');
    results.setAttribute('aria-label', this.#labels.results);
    results.addEventListener('click', (e) => this.#onResultsClick(e));
    // Like sodo, pointing at a result moves the selection to it (no separate hover highlight).
    // mousemove rather than mouseover: results re-rendering under a resting cursor while the
    // visitor types shouldn't steal the selection from the first result.
    results.addEventListener('mousemove', (e) => this.#onResultsHover(e));
    this.#resultsEl = results;
    box.appendChild(results);

    const footerSlot = document.createElement('slot');
    footerSlot.name = 'footer';
    setPart(footerSlot, 'footer');
    footerSlot.hidden = true;
    this.#footerSlot = footerSlot;
    box.appendChild(footerSlot);

    shell.appendChild(box);
    dialog.appendChild(shell);
    this.#root.appendChild(dialog);

    // reflect footer slot presence
    footerSlot.addEventListener('slotchange', () => {
      footerSlot.hidden = footerSlot.assignedNodes().length === 0;
    });
  }

  #updateLabels() {
    this.#labels = mergeLabels(this.#translations, this.#siteLabels, this.#pageLabels);
    if (!this.#input) return;
    this.#syncValueUi();
    this.#input.setAttribute('aria-label', this.#labels.searchPlaceholder);
    this.#boxEl.setAttribute('aria-label', this.#labels.searchPlaceholder);
    this.#resultsEl.setAttribute('aria-label', this.#labels.results);
    this.#clearBtn.setAttribute('aria-label', this.#labels.clearSearch);
    this.#cancelBtn.textContent = this.#labels.cancel;
    this.#filters.setLabels(this.#labels, this.locale);
    // Section names, badges and messages on screen follow too.
    if (this.#lastResponse) this.#render();
  }

  /** Theme, tokens, layout and dates. */
  #applyConfig() {
    const page = this.#pageConfig;
    const site = this.#siteConfig;
    const theme = themeOf(site.theme) ?? this.#pageTheme ?? themeOf(page.theme) ?? null;
    if (this.getAttribute('theme') !== theme) {
      this.#reflectingTheme = true;
      if (theme) this.setAttribute('theme', theme);
      else this.removeAttribute('theme');
      this.#reflectingTheme = false;
    }

    // The page's as public tokens on the host, where its own `sm-search { --sm-search-… }` still
    // wins. The owner's on the private copies, which no page sets (see dialog-styles.ts).
    this.#tokensStyle.textContent = [
      tokenRules(page, '', (name, value) => `--sm-search-${name}: ${value};`),
      tokenRules(site, ' #dialog', (name, value) => `--_sms-${name}: ${value};`),
      // ::backdrop has no private copies (see dialog-styles.ts): the properties themselves.
      tokenRules(site, ' #dialog::backdrop', (name, value) =>
        name === 'backdrop' ? `background: ${value};` : name === 'backdrop-filter' ? `-webkit-${name}: ${value}; ${name}: ${value};` : ''),
    ].join('\n');

    this.#applyLayout();
  }

  /**
   * The owner's layout, else the page's: `config.layout`, or `--sm-search-layout` in its CSS,
   * which is why this runs again whenever the dialog opens. Dates likewise. The owner's layout comes without `part`
   * attributes: the page's ::part() rules were written for another layout.
   */
  #applyLayout() {
    const css = (name: string) => (this.isConnected ? getComputedStyle(this).getPropertyValue(`--sm-search-${name}`) : '');
    const owner = layoutOf(this.#siteConfig.layout);
    const layout = owner ?? layoutOf(this.#pageConfig.layout) ?? layoutOf(css('layout')) ?? 'list';
    const showDates = (datesOf(this.#siteConfig.dates) ?? datesOf(this.#pageConfig.dates) ?? datesOf(css('dates'))) === 'show';
    if (layout === this.#dialog.dataset.layout && !!owner === this.#ownerLayout && showDates === this.#showDates) return;

    this.#dialog.dataset.layout = layout;
    this.#ownerLayout = !!owner;
    this.#showDates = showDates;
    syncParts(this.#root, !owner);
    if (this.#lastResponse) this.#render(); // templates and renderers, and images the layout shows
  }

  // ---- open/close ---------------------------------------------------

  #onOpen() {
    this.#applyLayout();
    this.#dialog.setAttribute('dir', this.dir);
    if (!this.#dialog.open) this.#dialog.showModal();
    lockBodyScroll();
    // Match sodo: focus after the popup animation settles, and via a
    // throwaway input first so mobile browsers don't jump-scroll to it.
    const decoy = document.createElement('input');
    decoy.style.cssText = 'opacity:0;position:fixed;top:0;left:0;';
    document.body.appendChild(decoy);
    decoy.focus();
    setTimeout(() => {
      this.#input.focus();
      decoy.remove();
    }, 120);

    if (!this.#adapterInitPromise) {
      const ctx = this.#context(new AbortController().signal);
      this.#adapterInitPromise = Promise.resolve(this.#adapter?.init?.(ctx)).catch((err) => {
        emit(this, 'error', { error: err });
      });
    }
  }

  #onClose() {
    if (this.#dialog.open) this.#dialog.close();
    unlockBodyScroll();
    this.#abort?.abort();
    this.#showMessage(null);
  }

  // ---- input / query --------------------------------------------------

  #onInput() {
    this.#filters.suggest(null);
    this.#syncValueUi();
    this.#runQuery(this.#input.value, this.debounce);
  }

  /** Clear button in place of the search icon, and the header shadow, once there's a query. */
  #syncValueUi() {
    const hasFilters = this.#filters.chosen.length > 0;
    const hasValue = this.#input.value.length > 0 || hasFilters;
    this.#input.placeholder = hasFilters ? '' : this.getAttribute('placeholder') || this.#labels.searchPlaceholder;
    this.#clearBtn.hidden = !hasValue;
    this.#fieldEl.classList.toggle('has-value', hasValue);
  }

  #onInputKeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.#moveSelection(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.#moveSelection(-1);
    } else if (e.key === 'Enter') {
      if (e.isComposing || (e as any).keyCode === 229) return; // IME guard, same as sodo
      if (this.#selectedId) {
        e.preventDefault();
        this.#activateSelected();
      }
    } else if (e.key === 'Escape') {
      // input[type=search]'s native "clear value on Escape" default action
      // would otherwise consume this keypress once the field is non-empty,
      // before it ever reaches the <dialog>'s own Escape-to-cancel handling.
      // Handle it ourselves so Escape always closes, like sodo-search's own
      // explicit Escape listener does.
      e.preventDefault();
      this.close();
    }
  }

  #runQuery(query: string, debounceMs: number) {
    this.#query = query;
    if (this.#debounceTimer) clearTimeout(this.#debounceTimer);
    this.#debounceTimer = null;
    this.#showMessage(null);

    if (this.#commands.find(query) || (query.trim().length < this.minQueryLength && !this.#filters.chosen.length)) {
      this.#newestFirst = false;
      this.#abort?.abort();
      this.#spinner.hidden = true;
      this.#lastResponse = null;
      this.#renderEmpty(true);
      return;
    }

    const run = () => {
      this.#debounceTimer = null;
      this.#executeQuery(query);
    };
    if (debounceMs > 0) {
      // Spinner from the first keypress: the wait reads as "searching", not lag.
      this.#spinner.hidden = false;
      this.#debounceTimer = setTimeout(run, debounceMs);
    } else run();
  }

  async #executeQuery(query: string) {
    this.#abort?.abort();
    const controller = new AbortController();
    this.#abort = controller;
    const seq = ++this.#requestSeq;
    this.#spinner.hidden = false;
    this.#input.setAttribute('aria-expanded', 'true');

    const ctx = this.#context(controller.signal);

    try {
      await this.#adapterInitPromise;

      // Listeners call respondWith() synchronously, during dispatch, so the
      // answer lands in a local rather than on the event object.
      let responsePromise: Promise<SearchResponse> | undefined;
      emit(this, 'query', {
        query,
        filters: ctx.filters,
        newestFirst: ctx.newestFirst,
        respondWith: (p: Promise<SearchResponse>) => {
          responsePromise = p;
        },
      }, true);

      if (!responsePromise) {
        if (this.#adapter) responsePromise = this.#adapter.search(query, ctx);
        else throw new Error('sm-search: no adapter set and nothing answered the "sm-search:query" event');
      }

      const response = this.#withoutHidden(await responsePromise);
      if (seq !== this.#requestSeq || controller.signal.aborted) return;

      this.#lastResponse = response;
      // Only for what is in the field now: the visitor may have typed on.
      this.#filters.suggest(this.#input.value === query ? response.suggestion : null);
      syncParts(this.#fieldEl, !this.#ownerLayout);
      this.#shown.clear();
      for (const section of response.sections) this.#shown.set(section.id, Math.min(section.items.length, this.pageSize));
      this.#render();
      emit(this, 'results', { query, response });
      this.#adapter?.onResults?.(response, ctx);
    } catch (err) {
      if (seq !== this.#requestSeq || controller.signal.aborted) return;
      emit(this, 'error', { error: err });
      this.#renderError();
    } finally {
      // Keep spinning while a newer query is still waiting out its debounce.
      if (seq === this.#requestSeq && !this.#debounceTimer) this.#spinner.hidden = true;
    }
  }

  async #runCommand() {
    const text = this.#input.value;
    const { handler, args } = this.#commands.find(text) ?? {};
    if (!handler || !args || text === this.#running) return;
    this.#running = text;
    const seq = ++this.#requestSeq;
    this.#showMessage(null);
    this.#spinner.hidden = false;

    let result: CommandResult | void;
    try {
      const { locale, dir, element, t } = this.#context(new AbortController().signal);
      result = await handler(args, { locale, dir, element, t });
    } catch (err) {
      emit(this, 'error', { error: err });
      result = { message: this.#labels.error, error: true };
    }
    this.#running = null;
    if (seq === this.#requestSeq && !this.#debounceTimer) this.#spinner.hidden = true;
    if (this.#input.value !== text) return; // the visitor typed on

    if (!result?.error) {
      this.#input.value = '';
      this.#syncValueUi();
      this.#runQuery('', 0); // with filters: their results again
    }
    if (result && this.hasAttribute('open')) this.#showMessage(result);
  }

  /** A line under the search field, until the visitor goes on. */
  #showMessage(result: CommandResult | null) {
    this.#messageEl.textContent = '';
    if (!result) return;
    const line = document.createElement('p');
    setPart(line, result.error ? 'message message-error' : 'message');
    line.textContent = result.message;
    this.#messageEl.appendChild(line);
    syncParts(this.#messageEl, !this.#ownerLayout);
  }

  /** Without the sections that `config.hiddenSections` names, nor the filters that go with them. */
  #withoutHidden(response: SearchResponse): SearchResponse {
    const hiddenSections = this.#hiddenSections;
    if (!hiddenSections.length) return response;
    const { sections, suggestion } = response;
    const offered = suggestion && !hiddenSections.includes(`${suggestion.id}s`); // tag → tags, author → authors
    return { ...response, sections: sections.filter(({ id }) => !hiddenSections.includes(id)), suggestion: offered ? suggestion : undefined };
  }

  get #hiddenSections(): readonly string[] {
    const { hiddenSections } = this.config;
    return Array.isArray(hiddenSections) ? hiddenSections : [];
  }

  #context(signal: AbortSignal): SearchContext {
    return {
      signal,
      locale: this.locale,
      dir: this.dir,
      filters: this.#filters.chosen,
      newestFirst: this.#newestFirst,
      hiddenSections: this.#hiddenSections,
      element: this,
      t: (key, fallback) => this.t(key, fallback),
    };
  }

  // ---- rendering --------------------------------------------------------

  #render() {
    this.#resultsEl.innerHTML = '';
    this.#flat = [];

    const response = this.#lastResponse;
    if (!response || response.sections.every((s) => s.items.length === 0)) {
      this.#renderEmpty(false);
      return;
    }

    for (const section of response.sections) {
      if (section.items.length === 0) continue;
      this.#renderSection(section);
    }

    syncParts(this.#resultsEl, !this.#ownerLayout);
    this.#selectedId = this.#flat[0]?.item.id ?? null;
    this.#updateSelectionStyles();
    this.#resolveVisibleImages();
  }

  /** Asks the adapter for images only for empty image slots the page's CSS actually shows. */
  async #resolveVisibleImages() {
    const adapter = this.#adapter;
    if (!adapter?.resolveImages) return;
    const slots = new Map<string, Element>();
    this.#resultsEl.querySelectorAll('[data-part~="item-image-empty"]').forEach((slot) => {
      const id = (slot.closest('[data-item-id]') as HTMLElement | null)?.dataset.itemId;
      if (id && slot.getClientRects().length > 0) slots.set(id, slot); // no rects = display:none
    });
    if (slots.size === 0) return;
    const items = this.#flat.filter((f) => slots.has(f.item.id) && !f.item.image).map((f) => f.item);
    if (items.length === 0) return;
    try {
      const images = await adapter.resolveImages(items, this.#context(this.#abort?.signal ?? new AbortController().signal));
      for (const item of items) {
        const url = images[item.id];
        if (!url) continue;
        item.image = url; // kept on the response, so a re-render (Show more) doesn't ask again
        const slot = slots.get(item.id);
        if (slot?.isConnected) setItemImage(slot, url);
      }
    } catch (err) {
      emit(this, 'error', { error: err });
    }
  }

  #renderSection(section: SearchSection) {
    const shown = this.#shown.get(section.id) ?? Math.min(section.items.length, this.pageSize);
    const visible = section.items.slice(0, shown);

    const sectionEl = document.createElement('div');
    // `section` for every section, plus `section-<id>` so a theme can style just one (e.g. a posts grid).
    setPart(sectionEl, `section section-${section.id.replace(/[^\w-]/g, '-')}`);
    sectionEl.dataset.sectionId = section.id;

    const name = section.id === 'posts' && section.includesPages ? 'postsAndPages' : SECTION_LABELS[section.id];
    const label = section.label ?? (name ? this.#labels[name] : undefined);
    if (label) {
      const title = document.createElement('p');
      setPart(title, 'section-title');
      title.textContent = label;
      sectionEl.appendChild(title);
      if (section.canSortByDate) title.appendChild(this.#sortButton());
    }

    visible.forEach((item, idx) => {
      const position = idx + 1;
      const node = this.#renderItem(item, position);
      sectionEl.appendChild(node);
      // Convention: a renderer/template appends exactly one top-level element per item.
      const itemEl = sectionEl.lastElementChild as HTMLElement | null;
      if (itemEl) {
        itemEl.id = `item-${item.id}`;
        itemEl.dataset.itemId = item.id;
        itemEl.setAttribute('role', 'option');
      }
      this.#flat.push({ sectionId: section.id, item, position });
    });

    const canPageLocally = shown < section.items.length;
    const canLoadMoreRemote = shown >= section.items.length && !!section.hasMore;
    if (canPageLocally || canLoadMoreRemote) {
      const btn = document.createElement('button');
      btn.type = 'button';
      setPart(btn, 'show-more');
      btn.textContent = this.#labels.showMoreResults;
      btn.addEventListener('click', () => this.#loadMore(section.id));
      sectionEl.appendChild(btn);
    }

    this.#resultsEl.appendChild(sectionEl);
  }

  #sortButton(): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    setPart(button, 'sort');
    button.textContent = this.#labels.newestFirst;
    button.setAttribute('aria-pressed', String(this.#newestFirst));
    button.addEventListener('click', () => {
      this.#newestFirst = !this.#newestFirst;
      this.refresh();
    });
    return button;
  }

  #renderItem(item: SearchItem, _position: number): Node {
    const date = this.#showDates ? formatDate(item.publishedAt, this.locale) : undefined;
    if (!this.#ownerLayout) {
      const custom = this.#renderers[item.type];
      if (custom) return custom(item, this.#query, this.#labels, date);

      const template = findTemplate(this, item.type);
      if (template) return renderFromTemplate(template, item, this.#query, this.#labels, date);
    }

    return defaultRendererFor(item.type)(item, this.#query, this.#labels, date);
  }

  #renderEmpty(idle: boolean) {
    this.#resultsEl.innerHTML = '';
    this.#flat = [];
    this.#selectedId = null;
    if (idle) return;
    const slot = document.createElement('slot');
    slot.name = 'empty';
    slot.className = 'sms-empty';
    slot.setAttribute('role', 'status');
    const fallback = document.createElement('p');
    setPart(fallback, 'empty');
    fallback.textContent = this.#labels.noResults;
    slot.appendChild(fallback);
    this.#resultsEl.appendChild(slot);
    syncParts(this.#resultsEl, !this.#ownerLayout);
  }

  #renderError() {
    this.#resultsEl.innerHTML = '';
    this.#flat = [];
    this.#selectedId = null;
    const el = document.createElement('p');
    setPart(el, 'error');
    el.textContent = this.#labels.error;
    this.#resultsEl.appendChild(el);
    syncParts(this.#resultsEl, !this.#ownerLayout);
  }

  async #loadMore(sectionId: string) {
    const response = this.#lastResponse;
    if (!response) return;
    const section = response.sections.find((s) => s.id === sectionId);
    if (!section) return;

    const shown = this.#shown.get(sectionId) ?? 0;
    if (shown < section.items.length) {
      this.#shown.set(sectionId, Math.min(section.items.length, shown + this.pageSize));
      this.#render();
      return;
    }

    if (!section.hasMore) return;
    emit(this, 'load-more', { sectionId });

    const ctx = this.#context(this.#abort?.signal ?? new AbortController().signal);
    if (!this.#adapter?.loadMore) return;
    try {
      const more = await this.#adapter.loadMore(sectionId, this.#query, ctx);
      section.items.push(...more.items);
      section.hasMore = more.hasMore;
      this.#shown.set(sectionId, section.items.length);
      this.#render();
    } catch (err) {
      emit(this, 'error', { error: err });
    }
  }

  // ---- selection / keyboard --------------------------------------------

  #moveSelection(delta: number) {
    if (this.#flat.length === 0) return;
    const idx = this.#flat.findIndex((f) => f.item.id === this.#selectedId);
    const next = Math.min(this.#flat.length - 1, Math.max(0, (idx === -1 ? 0 : idx) + delta));
    this.#selectedId = this.#flat[next].item.id;
    this.#updateSelectionStyles();
    this.#resultsEl.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest' });
  }

  #updateSelectionStyles() {
    this.#resultsEl.querySelectorAll('[data-part~="item"]').forEach((el) => {
      const isSelected = (el as HTMLElement).dataset.itemId === this.#selectedId;
      el.toggleAttribute('data-selected', isSelected);
      const parts = el.getAttribute('data-part')!.split(' ').filter((p) => p !== 'item-selected');
      if (isSelected) parts.push('item-selected');
      replacePart(el, parts.join(' '));
      if (isSelected) el.setAttribute('aria-selected', 'true');
      else el.removeAttribute('aria-selected');
    });
    const selected = this.#flat.find((f) => f.item.id === this.#selectedId);
    this.#input.setAttribute('aria-activedescendant', selected ? `item-${selected.item.id}` : '');
  }

  #activateSelected() {
    const found = this.#flat.find((f) => f.item.id === this.#selectedId);
    if (!found) return;
    this.#select(found.item, found.position);
  }

  #onResultsHover(e: MouseEvent) {
    const el = (e.target as Element | null)?.closest('[data-part~="item"]') as HTMLElement | null;
    const id = el?.dataset.itemId;
    if (!id || id === this.#selectedId) return;
    this.#selectedId = id;
    this.#updateSelectionStyles();
  }

  #onResultsClick(e: MouseEvent) {
    const anchor = (e.target as Element | null)?.closest('[data-part~="item"]') as HTMLElement | null;
    if (!anchor) return;
    const found = this.#flat.find((f) => f.item.id === anchor.dataset.itemId);
    if (!found) return;
    if (found.item.filter && (e.target as Element).closest('[data-part="item-filter"]')) {
      // What was typed led to this line, so it goes with it.
      e.preventDefault();
      this.#filters.add(found.item.filter, '');
      return;
    }
    const prevented = this.#select(found.item, found.position);
    if (prevented) e.preventDefault();
  }

  /** Fires the cancelable `select` event and, unless prevented, navigates. Returns whether it was prevented. */
  #select(item: SearchItem, position: number): boolean {
    const evt = emit(this, 'select', { item, position, query: this.#query }, true);
    this.#adapter?.onSelect?.(item, position, this.#query, this.#context(new AbortController().signal));
    if (evt.defaultPrevented) return true;
    if (item.url) window.location.href = item.url;
    return false;
  }
}

// Icons are @tryghost/sodo-search's own (components/icons.tsx).
function searchIconSvg(): string {
  return `<svg viewBox="0 0 24 24" width="16" height="16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path fill="currentColor" d="M23.38,21.62l-6.53-6.53a9.15,9.15,0,0,0,1.9-5.59,9.27,9.27,0,1,0-3.66,7.36l6.53,6.53a1.26,1.26,0,0,0,1.76,0A1.25,1.25,0,0,0,23.38,21.62ZM2.75,9.5A6.75,6.75,0,1,1,9.5,16.25,6.76,6.76,0,0,1,2.75,9.5Z"/></svg>`;
}

function clearIconSvg(): string {
  return `<svg viewBox="0 0 24 24" width="16" height="16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path fill="currentColor" stroke="currentColor" stroke-width="0.4" stroke-linecap="round" stroke-linejoin="round" d="M.44,21.44a1.49,1.49,0,0,0,0,2.12,1.5,1.5,0,0,0,2.12,0l9.26-9.26a.25.25,0,0,1,.36,0l9.26,9.26a1.5,1.5,0,0,0,2.12,0,1.49,1.49,0,0,0,0-2.12L14.3,12.18a.25.25,0,0,1,0-.36l9.26-9.26A1.5,1.5,0,0,0,21.44.44L12.18,9.7a.25.25,0,0,1-.36,0L2.56.44A1.5,1.5,0,0,0,.44,2.56L9.7,11.82a.25.25,0,0,1,0,.36Z"/></svg>`;
}

const DEFAULT_DEBOUNCE_MS = 200;

/** A non-negative number of ms, or null for a missing / unusable value. */
function parseDebounce(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const ms = Number(value);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

/** A whole number above 0, or null. */
function positive(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** The settings in which the site's owner wins over the page. */
const LOOK_KEYS = ['theme', 'layout', 'dates', 'tokens', 'colors'] as const;

const themeOf = (value: unknown) => (['light', 'dark', 'auto'] as const).find((name) => name === value);
const layoutOf = (value: unknown): SearchLayout | undefined => LAYOUTS.find((name) => name === String(value ?? '').trim());
const datesOf = (value: unknown) => (['show', 'hide'] as const).find((name) => name === String(value ?? '').trim());

const CONFIG_KEYS: readonly (keyof SearchConfig)[] = [...LOOK_KEYS, 'hiddenSections', 'pageSize', 'minQueryLength', 'debounce'];

/** `base` with `value`'s known keys over it; null or undefined removes a key. */
function mergeConfig(base: SearchConfig, value: Partial<Record<keyof SearchConfig, unknown>> | null): SearchConfig {
  const next: Record<string, unknown> = { ...base };
  for (const key of CONFIG_KEYS) {
    if (!value || !(key in value)) continue;
    if (value[key] === null || value[key] === undefined) delete next[key];
    else next[key] = value[key];
  }
  return next as SearchConfig;
}

const TOKEN_NAME = /^[a-z0-9-]+$/;
const UNSAFE_VALUE = /[;{}<>\\]/;

/**
 * CSS for `config`'s tokens, and for its colours while their theme is the one showing.
 * Names and values that could break out of a rule are left out.
 */
function tokenRules(config: SearchConfig, target: string, declaration: (name: string, value: string) => string): string {
  const rule = (host: string, tokens: Record<string, string> = {}) => {
    const body = Object.entries(tokens)
      .filter(([name, value]) => TOKEN_NAME.test(name) && typeof value === 'string' && value && !UNSAFE_VALUE.test(value))
      .map(([name, value]) => declaration(name, value))
      .join(' ');
    return body.trim() && `${host}${target} { ${body} }`;
  };
  const { tokens, colors: { light, dark } = {} } = config;
  return [
    rule(':host', tokens),
    rule(":host(:not([theme='dark'], [theme='auto']))", light),
    `@media not (prefers-color-scheme: dark) { ${rule(":host([theme='auto'])", light)} }`,
    rule(":host([theme='dark'])", dark),
    `@media (prefers-color-scheme: dark) { ${rule(":host([theme='auto'])", dark)} }`,
  ].join('\n');
}

function spinnerSvg(): string {
  return `<svg viewBox="0 0 16 16" width="16" height="16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path class="track" d="M8 16a8 8 0 1 1 8-8 8.009 8.009 0 0 1-8 8zM8 2a6 6 0 1 0 6 6 6.006 6.006 0 0 0-6-6z"/><path class="arc" d="M8 0v2a6.006 6.006 0 0 1 6 6h2a8.009 8.009 0 0 0-8-8z"/></svg>`;
}

export function defineSynapsMediaSearch(tagName = 'sm-search') {
  if (!customElements.get(tagName)) {
    customElements.define(tagName, SynapsMediaSearchElement);
  }
  return customElements.get(tagName) as typeof SynapsMediaSearchElement;
}
