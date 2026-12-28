/** What the preview page (public/preview.js) understands. */
export interface PreviewSettings {
  engine?: 'pagefind' | 'ghost';
  config?: { layout?: string; theme?: string; dates?: string; pageSize?: number; hiddenSections?: string[] };
  labels?: Record<string, string>;
  tokens?: Record<string, string>;
  locale?: string;
  query?: string;
  /** The sample blog behind the dialog in its dark colours. */
  dark?: boolean;
}
