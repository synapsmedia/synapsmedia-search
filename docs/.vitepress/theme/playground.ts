/** The playground's state: what differs from the dialog's defaults, in the address and as code. */
export interface PlaygroundState {
  engine: 'ghost' | 'pagefind';
  layout: 'list' | 'list-images' | 'grid' | 'compact';
  theme: 'light' | 'dark' | 'auto';
  dates: boolean;
  hidden: string[];
  pageSize: number;
  locale: string;
  placeholder: string;
  tokens: Record<string, string>;
}

export const defaults = (): PlaygroundState => ({ engine: 'pagefind', layout: 'list', theme: 'light', dates: false, hidden: [], pageSize: 10, locale: 'en', placeholder: '', tokens: {} });

export const presets: { name: string; state: Partial<PlaygroundState> }[] = [
  { name: 'Like Ghost', state: {} },
  { name: 'Magazine', state: { layout: 'grid', dates: true, tokens: { bg: '#fffaf0', 'title-fg': '#33261a', fg: '#33261a', 'selected-bg': '#f6ead3', border: '#eadfc8', 'highlight-bg': '#ffe08a', 'font-family': 'Georgia, serif', radius: '2px', width: '760px' } } },
  { name: 'Night', state: { layout: 'list-images', theme: 'dark', tokens: { bg: '#101426', 'selected-bg': '#1e2645', border: '#252d50', 'title-fg': '#e8ecff', fg: '#aeb9f5', 'highlight-bg': '#4756c4', radius: '18px' } } },
  { name: 'Terminal', state: { layout: 'compact', theme: 'dark', dates: true, tokens: { bg: '#0b0f0b', 'title-fg': '#9dff9d', fg: '#9dff9d', 'input-fg': '#c9ffc9', muted: '#4f8a4f', 'selected-bg': '#173317', border: '#1e3a1e', 'highlight-bg': '#2f6b2f', 'font-family': 'ui-monospace, monospace', radius: '0px' } } },
  { name: 'Bold', state: { layout: 'list', tokens: { bg: '#ffdd4a', 'title-fg': '#111111', fg: '#111111', muted: '#6b5a12', placeholder: '#8a7414', border: '#111111', 'selected-bg': '#ffffff', 'highlight-bg': '#ff8fb8', radius: '0px', rem: '11px' } } },
];

/** What differs from the defaults, as #… for a link. */
export function toHash(state: Partial<PlaygroundState>): string {
  const standard = defaults() as unknown as Record<string, unknown>;
  const changed = Object.entries(state).filter(([key, value]) => value !== undefined && JSON.stringify(value) !== JSON.stringify(standard[key]));
  return changed.length ? `#${encodeURIComponent(JSON.stringify(Object.fromEntries(changed)))}` : '';
}

/** Only what the playground knows, with the right type: the address can hold anything. */
export function fromHash(hash: string): PlaygroundState {
  const state = defaults();
  try {
    const given = JSON.parse(decodeURIComponent(hash.slice(1))) as Record<string, unknown>;
    for (const [key, value] of Object.entries(state)) {
      if (key in given && typeof given[key] === typeof value && Array.isArray(given[key]) === Array.isArray(value)) (state as unknown as Record<string, unknown>)[key] = given[key];
    }
    // They become CSS.
    state.tokens = Object.fromEntries(Object.entries(state.tokens ?? {}).filter(([name, value]) => /^[a-z-]+$/.test(name) && typeof value === 'string' && !/[;{}<>]/.test(value)));
  } catch {
    // No settings in it.
  }
  return state;
}

/** The dialog's own settings: only those that differ from its defaults. */
export function configOf({ layout, theme, dates, hidden, pageSize, engine }: PlaygroundState) {
  return {
    ...(layout !== 'list' ? { layout } : {}),
    ...(theme !== 'light' ? { theme } : {}),
    ...(dates && engine === 'pagefind' ? { dates: 'show' } : {}),
    ...(hidden.length ? { hiddenSections: hidden } : {}),
    ...(pageSize !== 10 ? { pageSize } : {}),
  };
}

/** What to paste into Ghost's code injection. */
export function codeFor(state: PlaygroundState, cdn: string): string {
  const config = configOf(state);
  const settings = {
    ...(state.locale !== 'en' ? { locale: state.locale } : {}),
    ...(state.placeholder ? { labels: { searchPlaceholder: state.placeholder } } : {}),
    ...(Object.keys(config).length ? { config } : {}),
  };
  const loader = state.engine === 'ghost' ? `<script src="${cdn}/loader-ghost.js"></script>` : `<script src="${cdn}/loader-pagefind.js?index=/search-index/"></script>`;
  const parts: string[] = [];
  // Before the loader, which reads it as soon as it runs.
  if (Object.keys(settings).length) parts.push(`<script type="application/json" data-sm-search-config>\n${JSON.stringify(settings, null, 2).replaceAll('<', '\\u003c')}\n</script>`);
  parts.push(loader);
  const tokens = Object.entries(state.tokens);
  if (tokens.length) parts.push(`<style>\n:root {\n${tokens.map(([name, value]) => `  --sm-search-${name}: ${value};`).join('\n')}\n}\n</style>`);
  return parts.join('\n');
}
