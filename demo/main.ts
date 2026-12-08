/// <reference types="vite/client" />
import { bindTriggers, defineSynapsMediaSearch, pickLocale, type SearchContext, type SynapsMediaSearchElement } from '../src/core';
import { GhostAdapter } from '../src/adapters/ghost';
import { SynapsMediaAdapter } from '../src/adapters/synapsmedia';

defineSynapsMediaSearch();

// The locale packs, as the loader would fetch them (locales/<lang>.js).
const localePacks = import.meta.glob<{ default: Record<string, string> }>('../src/locales/*.json');
const packName = (file: string) => file.replace(/^.*\/(.+)\.json$/, '$1');

const $ = <T extends Element>(sel: string) => document.querySelector<T>(sel)!;

type Tab = 'ghost' | 'synapsmedia';
const tabs: Record<Tab, HTMLButtonElement> = {
  ghost: $('#tab-ghost'),
  synapsmedia: $('#tab-synapsmedia'),
};
// The Ghost Site URL / Content API key fields stay visible on both tabs. On Synaps
// Media they're the optional fallback, used if the search API doesn't answer.
const ghostFieldText: Record<Tab, { url: string; key: string; hint: string }> = {
  ghost: {
    url: 'Site URL',
    key: 'Content API key',
    hint: "The site's public URL — same value Ghost puts in <code>data-sodo-search</code>.",
  },
  synapsmedia: {
    url: 'Site URL (fallback, optional)',
    key: 'Content API key (fallback, optional)',
    hint: "Only used if the search API doesn't answer.",
  },
};
const panels: Partial<Record<Tab, HTMLElement>> = { synapsmedia: $<HTMLElement>('#panel-synapsmedia') };
const ghostUrlLabel = $('#ghost-url-label') as HTMLElement;
const ghostKeyLabel = $('#ghost-key-label') as HTMLElement;
const ghostUrlHint = $('#ghost-url-hint') as HTMLElement;
let activeTab: Tab = 'ghost';

for (const [key, btn] of Object.entries(tabs) as [Tab, HTMLButtonElement][]) {
  btn.addEventListener('click', () => {
    activeTab = key;
    for (const k of Object.keys(tabs) as Tab[]) {
      tabs[k].setAttribute('aria-pressed', String(k === key));
      if (panels[k]) panels[k]!.hidden = k !== key;
    }
    ghostUrlLabel.textContent = ghostFieldText[key].url;
    ghostKeyLabel.textContent = ghostFieldText[key].key;
    ghostUrlHint.innerHTML = ghostFieldText[key].hint;
  });
}

const statusEl = $('#status') as HTMLElement;
function setStatus(text: string, kind: '' | 'ok' | 'error' = '') {
  statusEl.textContent = text;
  statusEl.className = kind;
}

const logEl = $('#event-log') as HTMLElement;
function log(name: string, detail: unknown) {
  const line = document.createElement('div');
  const time = new Date().toLocaleTimeString();
  const detailStr = safeStringify(detail);
  line.innerHTML = `<span class="evt-name">${time} · ${name}</span>${detailStr ? ' ' + detailStr : ''}`;
  logEl.appendChild(line);
  logEl.scrollTop = logEl.scrollHeight;
}
function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value, (_key, v) => (v instanceof Error ? v.message : v), 0).slice(0, 300);
  } catch {
    return '';
  }
}

const EVENTS = ['open', 'close', 'query', 'results', 'load-more', 'select', 'error'];

let el: SynapsMediaSearchElement | null = null;
bindTriggers({ show: () => el?.show() });

function mountElement(): SynapsMediaSearchElement {
  if (el) el.remove();
  el = document.createElement('sm-search') as SynapsMediaSearchElement;
  el.id = 'demo-search';
  for (const name of EVENTS) {
    el.addEventListener(`sm-search:${name}`, (e) => log(name, (e as CustomEvent).detail));
  }
  document.body.appendChild(el);
  return el;
}

const localeInput = $('#locale') as HTMLInputElement;
const themeSelect = $('#theme') as HTMLSelectElement;
const styleSelect = $('#style-variant') as HTMLSelectElement;

const contextFor = (instance: SynapsMediaSearchElement): SearchContext => ({
  signal: new AbortController().signal,
  locale: instance.locale,
  dir: instance.dir,
  element: instance,
  t: (key, fallback) => instance.t(key, fallback),
});

$('#connect').addEventListener('click', async () => {
  setStatus('Connecting…');
  const instance = mountElement();
  const locale = localeInput.value || 'en';
  instance.setAttribute('locale', locale);
  instance.config = { theme: themeSelect.value as 'light' | 'dark' | 'auto' };
  const pack = pickLocale(locale, Object.keys(localePacks).map(packName));
  const packFile = Object.keys(localePacks).find((file) => packName(file) === pack);
  if (packFile) instance.translations = (await localePacks[packFile]()).default;
  const debounce = (($('#debounce') as HTMLInputElement).value || '').trim();
  if (debounce) instance.setAttribute('debounce', debounce);
  // One class on <html> per style (style-lab, style-grid); "default" has none.
  for (const option of styleSelect.options) {
    document.documentElement.classList.toggle(`style-${option.value}`, option.value !== 'default' && option.selected);
  }

  const adminUrl = (($('#ghost-url') as HTMLInputElement).value || '').trim().replace(/\/+$/, '');
  const apiKey = (($('#ghost-key') as HTMLInputElement).value || '').trim();
  try {
    if (activeTab === 'ghost') {
      if (!adminUrl || !apiKey) {
        setStatus('Enter both the site URL and a Content API key.', 'error');
        return;
      }
      instance.adapter = new GhostAdapter({ adminUrl, apiKey });
      // Prime the index right away so "Connect" surfaces fetch errors immediately,
      // instead of waiting for the visitor's first open.
      await instance.adapter.init?.(contextFor(instance));
      setStatus(`Connected to ${adminUrl} (Ghost Content API).`, 'ok');
    } else {
      const siteKey = (($('#sm-site') as HTMLInputElement).value || '').trim();
      const api = (($('#sm-api') as HTMLInputElement).value || '').trim();
      if (!siteKey || !api) {
        setStatus('Enter the site key and the search API.', 'error');
        return;
      }
      instance.adapter = new SynapsMediaAdapter({
        siteKey,
        api,
        ghostFallback: adminUrl && apiKey ? { adminUrl, apiKey } : undefined,
      });
      await instance.adapter.init?.(contextFor(instance));
      setStatus(`Connected to site ${siteKey} on ${api}.`, 'ok');
    }
  } catch (err) {
    setStatus(`Failed to connect: ${(err as Error)?.message || err}`, 'error');
    return;
  }

  statusEl.textContent += ` Debounce: ${instance.debounce} ms.`;
  instance.show();
});

// ---- remember the form across reloads ----------------------------------

const STORAGE_KEY = 'synapsmedia-search-demo';
const PERSISTED_FIELDS = ['ghost-url', 'ghost-key', 'sm-site', 'sm-api', 'locale', 'debounce', 'theme', 'style-variant'];

interface SavedForm {
  tab?: Tab;
  fields?: Record<string, string>;
}

function saveForm() {
  const fields: Record<string, string> = {};
  for (const id of PERSISTED_FIELDS) fields[id] = ($(`#${id}`) as HTMLInputElement | HTMLSelectElement).value;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ tab: activeTab, fields } satisfies SavedForm));
  } catch {
    // storage full or disabled (private mode): the demo still works, it just forgets
  }
}

function restoreForm() {
  let saved: SavedForm;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return;
  }
  for (const [id, value] of Object.entries(saved.fields ?? {})) {
    const field = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
    if (!field || !PERSISTED_FIELDS.includes(id)) continue;
    // A <select> keeps its current option if the saved one no longer exists.
    if (field instanceof HTMLSelectElement && ![...field.options].some((o) => o.value === value)) continue;
    field.value = value;
  }
  if (saved.tab && saved.tab in tabs) tabs[saved.tab].click();
}

restoreForm();
for (const id of PERSISTED_FIELDS) {
  const field = $(`#${id}`);
  field.addEventListener('input', saveForm);
  field.addEventListener('change', saveForm);
}
for (const btn of Object.values(tabs)) btn.addEventListener('click', saveForm);

const isMac = navigator.platform?.toLowerCase().includes('mac') ?? navigator.userAgent.toLowerCase().includes('mac');
($('#hotkey-label') as HTMLElement).textContent = isMac ? '⌘K' : 'Ctrl+K';
