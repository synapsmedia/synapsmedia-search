import { readFileSync } from 'node:fs';

/** Where the site is published. The workflow sets it, a domain of our own included. */
export const siteUrl = `${(process.env.DOCS_URL || 'https://synapsmedia.github.io/synapsmedia-search').replace(/\/+$/, '')}/`;
export const base = new URL(siteUrl).pathname;
export const repository = 'https://github.com/synapsmedia/synapsmedia-search';
export const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

/** What the pages write as %NAME%, so that no example has an old version or a wrong address in it. */
const PLACEHOLDERS: Record<string, string> = {
  VERSION: version,
  CDN: `https://cdn.jsdelivr.net/npm/@synapsmedia/search@${version}/dist`,
  SITE: siteUrl.replace(/\/$/, ''),
};
export const fillIn = (markdown: string) => markdown.replace(/%(VERSION|CDN|SITE)%/g, (_, name: string) => PLACEHOLDERS[name]);

export interface Group { text: string; items: { text: string; link: string; about: string }[] }

/** The sidebar, and the table of contents in llms.txt. */
export const groups: Group[] = [
  {
    text: 'Start',
    items: [
      { text: 'Install', link: '/install', about: 'Add the search dialog to a Ghost site, with code injection or in Ghost\'s config' },
      { text: 'Full-text search', link: '/pagefind', about: 'Search whole posts with a static Pagefind index: build it, serve it, keep it up to date' },
      { text: 'AI assistants', link: '/ai', about: 'Prompts for common tasks, and these docs as Markdown' },
    ],
  },
  {
    text: 'Customise',
    items: [
      { text: 'Settings', link: '/settings', about: 'Every setting, and the ways to set it' },
      { text: 'Styling', link: '/theming', about: 'Layouts, design tokens, parts, templates and slots' },
      { text: 'Texts and languages', link: '/languages', about: 'Languages, and changing the texts in the dialog' },
      { text: 'Filters', link: '/filters', about: 'How visitors narrow results by year, tag and author' },
      { text: 'Playground', link: '/playground', about: 'Try the settings on a sample site and copy the code' },
    ],
  },
  {
    text: 'Extend',
    items: [
      { text: 'JavaScript', link: '/javascript', about: 'The <sm-search> element: properties, methods, events, and use as ES modules' },
      { text: 'Commands', link: '/commands', about: 'Let visitors run something from the search field, such as /theme dark' },
      { text: 'Your own search engine', link: '/adapters', about: 'Write an adapter for any search backend' },
      { text: 'Your own Pagefind index', link: '/pagefind-index', about: 'The format of the index, for whoever builds one without ghost-pagefind-indexer' },
    ],
  },
];
