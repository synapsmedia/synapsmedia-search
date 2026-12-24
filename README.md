# @synapsmedia/search

`<sm-search>`: a search dialog for Ghost sites. It looks and behaves like Ghost's
own search (`@tryghost/sodo-search`) out of the box, and you can restyle it with
CSS custom properties, `::part()` or `<template>`s. Results come from an adapter,
so the same dialog works with Ghost's own search index, Synaps Media's Complete
Search, a static [Pagefind](https://pagefind.app) index, or your own backend.

It loads in pieces, and only when needed:

| File | What it is |
|---|---|
| `loader-ghost.js` | A small classic script (~2.6 KB gzip). It waits for a visitor to reach for search, then loads the rest. Uses Ghost's own search index. |
| `loader-synapsmedia.js` | The same, for Synaps Media's Complete Search: its search API is the site's own `<site URL>/.search/`. |
| `loader-pagefind.js` | The same, for a Pagefind index: full-text search from static files. |
| `loader.js` | The same, without an adapter: the page brings its own. |
| `search.js` | The dialog, as an ES module. |
| `adapters/<name>.js` | One ES module per adapter: `ghost`, `synapsmedia`, `pagefind`. |
| `locales/<lang>.js` | One ES module per language: 46 so far. |
| `labels.json` | Every language's strings in one JSON file, with the built-in English under `en`: for tools that show a site's defaults. |
| `start.js` | The loader as an ES module. |
| `pagefind-record.js` | For whoever builds a Pagefind index (Node): see [Pagefind](#pagefind). |

On page load only the loader downloads. When a visitor hovers or focuses a
search button, the loader fetches the dialog, the adapter and the locale pack
together. A click, Cmd/Ctrl+K or a `#/search` URL opens the dialog. A first
search with Ghost's index downloads about 28 KB (gzip) in all.

## Use it

Every file is in the package's `dist/` folder. Below, `<CDN>` stands for
`https://cdn.jsdelivr.net/npm/@synapsmedia/search@<version>/dist`, with the
version pinned (for example `0.1.0`): the loader loads everything else from its own version.

### 1. In place of Ghost's search: change `sodoSearch.url`

In Ghost's config (`config.production.json`, or `sodoSearch__url` in the
environment), point `sodoSearch.url` at a loader:

```json
"sodoSearch": { "url": "<CDN>/loader-ghost.js", "styles": "" }
```

Ghost then writes the script tag with its Content API key and the site's
locale, and the loader reads them. Settings that Ghost has no attribute for go
in the URL's query string:

```
<CDN>/loader-ghost.js?theme=auto&debounce=150
```

### 2. With code injection, when you can't change Ghost's config

Add the loader to **Site header** in Settings → Code injection, **without**
`defer`:

```html
<script src="<CDN>/loader-ghost.js"></script>
```

The loader takes over from Ghost's built-in search:
- it handles the search buttons, Cmd/Ctrl+K and `#/search` before Ghost's
  search does, so Ghost's search never opens;
- Ghost's search never downloads its index either: hovering a search button
  no longer triggers it;
- it reads the Content API key and locale from Ghost's own script tag, so
  there's nothing to paste.

Ghost still downloads its own search script, but it stays idle.

### 3. Settings and strings without JavaScript

A JSON block anywhere on the page, for example in code injection:

```html
<script type="application/json" data-sm-search-config>
{
  "locale": "tr",
  "labels": { "searchPlaceholder": "Arşivde ara…" },
  "config": { "theme": "dark", "pageSize": 8 },
  "triggers": { "selector": ".my-search-button", "hotkey": true }
}
</script>
```

It can also choose the adapter (`"adapter": "ghost"`, or the URL of your own
adapter module) and pass its `"options"`.

### 4. Settings, strings and adapters with JavaScript

The `<sm-search>` element is the handle; there are no global variables. The
loader fires `sm-search:ready` once everything has loaded, before the dialog
first opens:

```html
<script>
document.addEventListener('sm-search:ready', ({ target }) => {
  target.labels = { cancel: 'Kapat' };          // merged into the page's labels
  target.config = { theme: 'auto' };            // merged too; null removes a key
  target.renderers = { post: myPostRenderer };  // optional
});
</script>
```

With `loader.js`, which has no adapter, set one there:

```js
target.adapter = {
  async search(query, { signal }) {
    const res = await fetch(`/my-search?q=${encodeURIComponent(query)}`, { signal });
    return { query, sections: [{ id: 'posts', items: await res.json() }] };
  },
};
```

You can also set properties before the dialog has loaded, on an `<sm-search>`
you put in the page yourself. They are kept when it loads.

### 5. As ES modules

```js
import { defineSynapsMediaSearch, bindTriggers } from '@synapsmedia/search';
import { GhostAdapter } from '@synapsmedia/search/adapters/ghost';
import tr from '@synapsmedia/search/locales/tr';

defineSynapsMediaSearch();
const el = document.body.appendChild(document.createElement('sm-search'));
el.translations = tr;
el.adapter = new GhostAdapter({ adminUrl: 'https://example.com', apiKey: '<content-api-key>' });
bindTriggers(el);                 // search buttons, Cmd/Ctrl+K, #/search
```

Or start a loader from a module: `import('<CDN>/start.js').then(({ start }) => start({ adapter: 'ghost' }))`.

## Settings

| Setting | Where | Default |
|---|---|---|
| Adapter | loader file, `?adapter=`, JSON `adapter` | the loader's |
| Locale | Ghost's `data-locale`, `?locale=`, JSON `locale`, `<html lang>` | `en` |
| Theme: `light`, `dark` or `auto` (follows the OS) | `?theme=`, `config.theme`, `theme` attribute | `light` |
| Wait after typing, in ms | `?debounce=`, `config.debounce`, `debounce` attribute | 0 for Ghost, 100 for Pagefind, 200 otherwise |
| Results per section before "Show more" | `?page-size=`, `config.pageSize` | 10 |
| Search button selector | `?trigger-selector=`, JSON `triggers.selector` | `[data-ghost-search], [data-sm-search]` |
| Cmd/Ctrl+K, `#/search` | `?hotkey=false`, `?hash-routing=false` | on |
| Load everything once the page is idle | `?preload=idle` | on intent |
| Synaps Media's search API | `?api=`, JSON `options.api` | the site's `<site URL>/.search/` |
| Search analytics | `?events=true`, or `?events=<URL>`, JSON `events` | off |
| Pagefind's index | `?index=`, JSON `options.index` | the site's `<site URL>/.search/pagefind/` |

Attributes on the element win over `config`, and `config` over what an adapter
brings from the site's own settings.

## Search analytics

Off by default. With `?events=true` the dialog posts what visitors search for to the site's own
`<site URL>/.search/events`; `?events=<URL>` names another address. It works with every adapter.
From a module: `trackSearches(element, url)` from `@synapsmedia/search/analytics`.

Two events are sent, as JSON in a `text/plain` body:

| `type` | When | Fields |
|---|---|---|
| `query` | A visitor stops typing. Once per query and page view. | `q`, `hits`, `adapter` |
| `click` | A visitor opens a result. | `q`, `id`, `kind`, `url`, `title`, `adapter`, and `tagSlug`, `tagName` if known |

- `hits` counts posts and pages. An adapter that doesn't know its total counts the ones it shows, so
  only zero is exact there.
- `adapter` is what answered: `ghost`, `pagefind`, `synapsmedia` or your adapter's `name`. After a
  fallback it is `ghost`, so you can tell that something is wrong with the index.
- No cookies and no visitor id. A visitor can opt out with `localStorage.sm_search_analytics_excluded = 1`.

## Pagefind

[Pagefind](https://pagefind.app) searches the full text of a site from static files, with
no server. Build the index with its Node API, and `pagefindRecord()` for each post, page,
tag and author:

```js
import * as pagefind from 'pagefind';
import { pagefindRecord } from '@synapsmedia/search/pagefind-record';

const { index } = await pagefind.createIndex({});
await index.addCustomRecord(pagefindRecord({
  kind: 'post',            // post, page, tag or author
  url: '/my-post/',        // a path (with the site's subdirectory, if any) or a URL
  title: 'My post',
  text: 'The post as plain text',
  language: 'en',          // the site's, the same for every record
  excerpt: post.custom_excerpt, image: post.feature_image, visibility: post.visibility,
  tags: ['News'],          // names of its public tags: searching for one finds its posts
  authors: ['Ada', 'Ben'], // leave out when the site has a single author
}));
await index.writeFiles({ outputPath: 'public/.search/pagefind' });
```

**The index is public:** anyone can download it. Leave members-only text out of `text`.

Point the loader at another folder with `?index=`. The first search also downloads
Pagefind itself from the index, about 85 KB (gzip). If the index can't be loaded, the
dialog uses Ghost's own search.

Authors and tags have their own sections, above the posts. Among posts, a match in the title
counts most, then one in the excerpt or a tag, then an author, then the text.

What `pagefindRecord()` takes care of, so that you don't have to:
- Turkish typed without Turkish letters: `yurtdisinda` finds "Yurtdışında". Pagefind
  ignores accents, but ı isn't one. For this, Turkish is indexed without Pagefind's
  knowledge of its endings: `kitap` finds "kitaplar", but `kitaplar` doesn't find "kitap".
- Pagefind searches all metadata. Kind and visibility are filters instead.
- Pagefind silently drops a record without text, such as a tag.

An index Pagefind made from a site's HTML works too, with all its pages listed as posts.

### Several indexes, and replacing one

Pagefind can't change an index, only build it again, and that takes memory: about 850 MB
for 3,000 long posts. A large site can be split into several indexes, searched as one. Put
each in its own folder, and name the folders in `indexes.json` next to them:

```json
{ "indexes": ["2025-a1b2/", "2026-c3d4/"] }
```

Then an edited post means one smaller rebuild. Each index costs visitors some extra
download, and results are ranked within their own index, so use as few as you can.

`indexes.json` is useful for one index too: put every build in a new folder, then
replace that one file. Keep the previous folder for a while, because a page that is already
open still asks for its files.

## Translations

Strings are layered, lowest first:
1. built-in English;
2. the locale pack;
3. the site's own labels, from an adapter (Synaps Media sites set them in their dashboard,
   with the keys below; an empty value keeps the default);
4. the page's `labels`.

A locale pack that loads late never undoes the page's labels.

The dialog translates everything about Ghost content itself: section names
(`posts`, `pages`, `tags`, `authors`), members-only badges (from each result's
`visibility`) and "Untitled". Adapters only add strings of their own, named
`<adapter>.<key>` and looked up with `ctx.t(key, fallback)`, and a locale pack can
translate those too.

The packs in `src/locales` started from Ghost's own sodo-search translations
(`@tryghost/i18n`, MIT), via `npm run import-locales -- <Ghost>/packages/i18n/locales`.
Strings Ghost doesn't have show in English until someone translates them. The
keys are in `SynapsMediaSearchLabels` (`src/core/types.ts`).

## Styling

Every design token is a `--sm-search-*` custom property; set them anywhere above
the element, `:root` included:

```css
:root {
  --sm-search-font-family: inherit;   /* the site's font instead of sodo's system stack */
  --sm-search-selected-bg: #eef2ff;
  --sm-search-radius: 16px;
  --sm-search-rem: 11px;              /* every size is a multiple of this (sodo: 10px) */
}
sm-search::part(mark) { background: #fef08a; }
```

The full list with defaults is `DESIGN_TOKENS` in `src/core/dialog-styles.ts`.
Sizes are `n × --sm-search-rem` with sodo's own numbers, so one variable scales
the whole dialog; `--sm-search-rem: 0.625rem` follows the page's root font size.
`config.colors` sets tokens from JavaScript: `{ light: { bg: '#fff' }, dark: { bg: '#111' } }`.
The page's own CSS still wins over it.

### Card / grid layouts

Post and page results (`::part(item-entry)`) carry a hidden image slot,
`::part(item-image)`. Every section also has a `section-<id>` part
(`section-posts`, `section-tags`, `section-authors`). Show the slot and the
element asks the adapter for the feature images of just the results on
screen. The Ghost adapter makes one Content API request for them. While the
slot stays hidden, nothing is fetched. A posts grid:

```css
sm-search::part(section-posts) {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
  column-gap: 12px;
}
sm-search::part(section-title),
sm-search::part(show-more) { grid-column: 1 / -1; }
sm-search::part(item-entry) {
  display: grid;
  grid-row: span 4;
  grid-template-rows: subgrid;
  row-gap: 0;
  align-items: start;
  min-width: 0;
  margin: 0 0 8px;
  padding: 8px;
}
sm-search::part(item-image) { display: block; grid-row: 1; margin-bottom: 10px; }
sm-search::part(item-title) { grid-row: 2; }
sm-search::part(badge) { grid-row: 3; justify-self: start; }
sm-search::part(item-excerpt) {
  grid-row: 4;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  white-space: normal;
}
```

Image tokens: `--sm-search-image-aspect-ratio` (16 / 9), `--sm-search-image-radius`,
`--sm-search-image-bg` (placeholder).

## Writing an adapter

```ts
interface SearchAdapter {
  readonly name?: string;     // for search analytics
  readonly debounce?: number; // suggested wait in ms; 0 for an in-browser index, leave out for 200
  init?(ctx: SearchContext): void | Promise<void>;   // once, on first open
  search(query: string, ctx: SearchContext): Promise<SearchResponse>;
  loadMore?(sectionId: string, query: string, ctx: SearchContext): Promise<LoadMoreResult>;
  resolveImages?(items: SearchItem[], ctx: SearchContext): Promise<Record<string, string | null>>;
  onResults?(response: SearchResponse, ctx: SearchContext): void;
  onSelect?(item: SearchItem, position: number, query: string, ctx: SearchContext): void;
}
```

Return sections with the ids `posts`, `pages`, `tags` or `authors`; the
dialog names them. Give items a `visibility` and the dialog shows the badge.
A section of your own can bring its own `label`. `ctx.t(key, fallback)` gives
a string in the visitor's language.

For a loader to create your adapter, publish it as an ES module that exports
`createAdapter(options, env)`. `env` holds Ghost's site URL and Content API key
(from Ghost's script tag), the locale, and the loader's other settings. Then
name its URL as the adapter: `?adapter=https://example.com/my-adapter.js`.

No adapter at all works too. Answer the `sm-search:query` event:

```js
document.querySelector('sm-search').addEventListener('sm-search:query', (e) => {
  e.detail.respondWith(myOwnSearch(e.detail.query));
});
```

Other events, all on the element and bubbling: `ready`, `open`, `close` (both
cancelable), `results`, `select` (cancelable), `load-more` and `error`, each
prefixed `sm-search:`.

## Develop

```bash
npm install
npm run dev          # the demo, against a real Ghost site or Synaps Media site
npm run typecheck
npm run build        # dist/
npm run size         # gzip sizes and budgets; fails when over one
npx playwright install --only-shell chromium
npm test             # loaders and adapters, built, in a browser; Ghost and APIs mocked
```

`node scripts/smoke-test.mjs` drives the demo (`npm run dev` first; set
`SYNAPSMEDIA_SEARCH_DEMO_URL` if it isn't on port 5183) against Ghost's public
demo site.

```
src/
  core/        the <sm-search> element, rendering, strings, triggers (no dependencies)
  adapters/    ghost (FlexSearch over Ghost's search index, like sodo-search), synapsmedia, pagefind
  loader/      the loader: settings, takeover, lazy loading
  entries/     what dist/ is built from
  locales/     locale packs
demo/          a playground
scripts/       build, size report, smoke tests, locale import
```

## Releasing

Releases are automatic. Every push to `main` runs the tests, then
[semantic-release](https://semantic-release.gitbook.io/) reads the commit
messages since the last version and, if any of them calls for one, publishes
the package to npm, tags the version, updates `CHANGELOG.md` and makes a GitHub
release. Commit messages (or the PR title, when merging with squash) follow
[Conventional Commits](https://www.conventionalcommits.org/):

| Message | Release |
|---|---|
| `fix: …` | patch (0.1.0 → 0.1.1) |
| `feat: …` | minor (0.1.0 → 0.2.0) |
| `feat!: …`, or a `BREAKING CHANGE:` footer | major (0.x → 1.0.0) |
| `docs:`, `chore:`, `test:`, `refactor:`, … | none |

Versions start at 0.1.0: the workflow puts a `v0.0.0` tag on the first commit
when there is no version tag yet. It runs only while the repository is public,
and publishes to npm through trusted publishing (OIDC), with no npm token.

## License

[MIT](LICENSE). The locale packs started from Ghost's sodo-search translations (`@tryghost/i18n`, MIT, Ghost Foundation).
