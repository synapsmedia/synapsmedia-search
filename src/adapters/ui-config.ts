import { DEFAULT_LABELS } from '../core/i18n';
import type { SearchConfig, SiteSettings, SynapsMediaSearchLabels } from '../core/types';

/**
 * The search widget settings a Synaps Media site keeps (label overrides, theme,
 * colours), as its search API returns them. The language is the page's: Ghost writes
 * it on the script tag. `language` is only in settings saved before that. Used by the Synaps Media adapter.
 */
export interface SearchUIColors {
  bgPrimary: string;
  bgSecondary: string;
  textPrimary: string;
  textSecondary: string;
  borderColor: string;
  accentColor: string;
  overlayBg: string;
  highlightColor: string;
}

export interface SearchUIConfig {
  labels?: Record<string, string>;
  language?: string;
  theme?: 'light' | 'dark' | 'system';
  colors?: { light: SearchUIColors; dark: SearchUIColors };
  resultsPerPage?: number;
  advancedSearchEnabled?: boolean;
}

// Label keys of settings saved before sites moved off Vellumine, as ours.
const LEGACY_LABEL_MAP: Partial<Record<keyof SynapsMediaSearchLabels, string>> = {
  searchPlaceholder: 'searchPlaceholder',
  tags: 'tagsLabel',
  authors: 'authorsLabel',
  results: 'resultsLabel',
  noResults: 'noResultsMessage',
  loading: 'loadingMessage',
  showMoreResults: 'loadMoreResultsLabel',
  cancel: 'cancelLabel',
  clearSearch: 'ariaClearLabel',
  untitled: 'untitledPost',
};

/**
 * A site's label overrides as ours. Our own keys (see DEFAULT_LABELS) win over the
 * legacy ones; any other key is dropped, and so is an empty value.
 */
export function mapConfigLabels(raw: Record<string, string> | undefined): Partial<SynapsMediaSearchLabels> {
  if (!raw) return {};
  const out: Partial<SynapsMediaSearchLabels> = {};
  for (const [ours, theirs] of Object.entries(LEGACY_LABEL_MAP) as [keyof SynapsMediaSearchLabels, string][]) {
    if (typeof raw[theirs] === 'string' && raw[theirs]) out[ours] = raw[theirs];
  }
  for (const key of Object.keys(DEFAULT_LABELS) as (keyof SynapsMediaSearchLabels)[]) {
    if (typeof raw[key] === 'string' && raw[key]) out[key] = raw[key];
  }
  return out;
}

type Palette = Partial<SearchUIColors>;

/** A color value from remote config, only if it really is one (it ends up inside a stylesheet). */
function cssColor(value: string | undefined): string | undefined {
  return value && CSS.supports('color', value) ? value : undefined;
}

/** Black or white, whichever reads better on `background` (a hex or rgb() color). */
function readableTextOn(background: string): string | undefined {
  let rgb: number[] | null = null;
  const hex = background.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1];
    rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  } else {
    const fn = background.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
    if (fn) rgb = fn.slice(1, 4).map(Number);
  }
  if (!rgb) return undefined;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#000000' : '#ffffff';
}

/** A site's colour palette, as the Synaps Media search API returns it, as our design tokens. */
export function paletteTokens(p: Palette | undefined): Record<string, string> {
  if (!p) return {};
  const tokens: Record<string, string | undefined> = {};
  const bg = cssColor(p.bgPrimary);
  const bgSecondary = cssColor(p.bgSecondary);
  const text = cssColor(p.textPrimary);
  const textSecondary = cssColor(p.textSecondary);
  const border = cssColor(p.borderColor);
  const accent = cssColor(p.accentColor);
  const highlight = cssColor(p.highlightColor);

  tokens.bg = bg;
  tokens.fg = tokens['title-fg'] = tokens['input-fg'] = tokens['button-hover-fg'] = text;
  tokens.muted = tokens.secondary = tokens.placeholder = tokens['badge-fg'] = textSecondary;
  tokens.border = tokens['border-hover'] = tokens['avatar-fallback-bg'] = border;
  tokens['badge-bg'] = tokens['avatar-bg'] = bgSecondary;
  // The selected / hovered result gets a 10% tint of the accent colour.
  if (accent) tokens['selected-bg'] = `color-mix(in srgb, ${accent} 10%, transparent)`;
  if (highlight) {
    tokens['highlight-bg'] = highlight;
    tokens['highlight-fg'] = tokens['title-highlight-fg'] = readableTextOn(highlight);
  }
  if (p.overlayBg && CSS.supports('background', p.overlayBg)) tokens.backdrop = p.overlayBg;

  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(tokens)) if (value !== undefined) out[name] = value;
  return out;
}

/** The site's theme setting as ours ("system" = follow the OS). */
function themeSetting(theme: SearchUIConfig['theme']): SearchConfig['theme'] {
  if (theme === 'light' || theme === 'dark') return theme;
  if (theme === 'system') return 'auto';
  return undefined;
}

/** A site's settings as the element's site layer: below anything the page sets itself. */
export function toSiteSettings(config: SearchUIConfig): SiteSettings {
  const settings: SearchConfig = {};
  const theme = themeSetting(config.theme);
  if (theme) settings.theme = theme;
  if (config.colors) settings.colors = { light: paletteTokens(config.colors.light), dark: paletteTokens(config.colors.dark) };
  return { labels: mapConfigLabels(config.labels), config: settings };
}

/** Applies a site's settings to the element (the element's `setSiteSettings`), and its language unless the page set one. */
export function applyUIConfig(el: HTMLElement, config: SearchUIConfig): void {
  (el as HTMLElement & { setSiteSettings?(s: SiteSettings): void }).setSiteSettings?.(toSiteSettings(config));
  if (config.language && !el.hasAttribute('locale')) el.setAttribute('locale', config.language);
}
