import { defineConfig } from 'vitepress';
import { markdownPlugin, writeMarkdown } from './llms.mts';
import { base, groups, repository, siteUrl, version } from './site.mts';

const description = 'A search dialog for Ghost sites. A drop-in for Ghost\'s own search, with full-text search from static files, layouts, and your own design.';

export default defineConfig({
  title: 'sm-search',
  titleTemplate: ':title · sm-search',
  description,
  lang: 'en',
  base,
  cleanUrls: true,
  lastUpdated: true,
  srcExclude: ['node_modules/**'],
  sitemap: { hostname: siteUrl },
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}icon.svg` }],
    ['meta', { name: 'theme-color', content: '#fbfaf6', media: '(prefers-color-scheme: light)' }],
    ['meta', { name: 'theme-color', content: '#161613', media: '(prefers-color-scheme: dark)' }],
    ['meta', { property: 'og:title', content: 'sm-search: a search dialog for Ghost' }],
    ['meta', { property: 'og:description', content: description }],
    // The search of these docs is the dialog they are about, added as on any other site.
    ['script', { type: 'application/json', 'data-sm-search-config': '' }, JSON.stringify({
      labels: { searchPlaceholder: 'Search the docs', posts: 'Documentation' },
    })],
    ['script', { src: `${base}sm-search/loader-pagefind.js?index=${base}pagefind/` }],
  ],
  vite: { plugins: [markdownPlugin()] },
  themeConfig: {
    logo: '/icon.svg',
    nav: [
      { text: 'Docs', link: '/install', activeMatch: '^/(?!playground|ai|$)' },
      { text: 'Playground', link: '/playground' },
      { text: 'AI assistants', link: '/ai' },
      { text: `v${version}`, link: `${repository}/blob/main/CHANGELOG.md` },
    ],
    sidebar: groups.map(({ text, items }) => ({ text, items: items.map(({ text: name, link }) => ({ text: name, link })) })),
    outline: [2, 3],
    socialLinks: [{ icon: 'github', link: repository }],
    editLink: { pattern: `${repository}/edit/main/docs/:path`, text: 'Edit this page' },
    footer: { message: 'MIT licence', copyright: 'Made by <a href="https://www.synapsmedia.com">Synaps Media</a>' },
  },
  buildEnd: ({ outDir }) => writeMarkdown(outDir),
});
