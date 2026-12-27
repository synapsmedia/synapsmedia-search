# @synapsmedia/search

`<sm-search>`: a search dialog for Ghost sites. It looks and behaves like Ghost's
own search (`@tryghost/sodo-search`) out of the box, and you can restyle it with
CSS custom properties, built-in layouts, `::part()` or `<template>`s. Results come from an adapter,
so the same dialog works with Ghost's own search index, a
static [Pagefind](https://pagefind.app) index, or your own backend.

It loads in pieces, and only when needed:

| File | What it is |
|---|---|
| `loader-ghost.js` | A small classic script (~2.6 KB gzip). It waits for a visitor to reach for search, then loads the rest. Uses Ghost's own search index. |
| `loader-pagefind.js` | The same, for a Pagefind index: full-text search from static files. |
| `loader.js` | The same, without an adapter: the page brings its own. |
| `search.js` | The dialog, as an ES module. |
| `adapters/<name>.js` | One ES module per adapter: `ghost`, `pagefind`. |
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
| Layout: `list`, `list-images`, `grid` or `compact` | `?layout=`, `config.layout`, `--sm-search-layout` in CSS | `list` |
| Theme: `light`, `dark` or `auto` (follows the OS) | `?theme=`, `config.theme`, `theme` attribute | `light` |
| The date of each post: `show` or `hide` | `config.dates`, `--sm-search-dates` in CSS | `hide` |
| Sections that never show, of `posts`, `pages`, `tags` and `authors` | `config.hiddenSections`, e.g. `["pages"]` | none |
| Wait after typing, in ms | `?debounce=`, `config.debounce`, `debounce` attribute | 0 for Ghost, 100 for Pagefind, 200 otherwise |
| Results per section before "Show more" | `?page-size=`, `config.pageSize` | 10 |
| Posts to leave out of Ghost's own search, as a [Ghost filter](https://docs.ghost.org/content-api/filtering), e.g. `tag:hash-no-search` for the internal tag `#no-search`. They stay public | `?exclude=`, JSON `options.exclude` | none |
| Search button selector | `?trigger-selector=`, JSON `triggers.selector` | `[data-ghost-search], [data-sm-search]` |
| Cmd/Ctrl+K, `#/search` | `?hotkey=false`, `?hash-routing=false` | on |
| Load everything once the page is idle | `?preload=idle` | on intent |
| Where Pagefind's index is (required for it) | `?index=`, JSON `options.index` | |
| The site that index is of, for a page on another domain | `?site-url=`, JSON `options.siteUrl` | the page's own domain, with Ghost's subdirectory |

Attributes on the element win over `config`, and `config` over what an adapter
brings from the site's own settings, except for the look: see [Writing an adapter](#writing-an-adapter).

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
  publishedAt: post.published_at, // visitors can filter by year, sort by date, and see it
  tags: ['News'],          // names of its public tags: searching for one finds its posts
  authors: ['Ada', 'Ben'], // leave out when the site has a single author
}));
await index.writeFiles({ outputPath: 'public/pagefind' });
```

**The index is public:** anyone can download it. Leave members-only text out of `text`.

Put the folder on any server, and tell the loader where it is:

| `loader-pagefind.js` | The index |
|---|---|
| `?index=pagefind/` | in the site's own folder, a subdirectory included: `https://example.com/blog/pagefind/` |
| `?index=/pagefind/` | at the root of the site's domain |
| `?index=https://cdn.example.com/my-blog/` | anywhere else. That server has to allow it with an `Access-Control-Allow-Origin` header. |

The first search also downloads Pagefind itself from the index, about 85 KB (gzip). If the index can't be loaded, the
dialog uses Ghost's own search. If your index leaves posts out, name them in `?exclude=` as well, for that case.

Authors, tags and pages have their own sections, above the posts: of the pages, the best three until "Show more". Next to a
filter only posts show. Among posts, a match in the title
counts most, then one in the excerpt or a tag, then an author, then the text.

What `pagefindRecord()` takes care of, so that you don't have to:
- Turkish typed without Turkish letters: `yurtdisinda` finds "Yurtdışında". Pagefind
  ignores accents, but ı isn't one. For this, Turkish is indexed without Pagefind's
  knowledge of its endings: `kitap` finds "kitaplar", but `kitaplar` doesn't find "kitap".
- Pagefind searches all metadata. Kind and visibility are filters instead.
- Pagefind silently drops a record without text, such as a tag.
- A post's year, tags and authors become filters (see [Filters](#filters)). An index made before that keeps
  working, without them. Dates of posts need an index made with version 0.10 or later.

To offer only some tags and authors as filters, name those: `filterBy: { tags: ['News'], authors: [] }`. Searching for the
others still finds the post.

If you only rebuild the index when the site changes, store `RECORD_FORMAT` (exported next to `pagefindRecord()`) with it:
when a new version of this package has a higher one, build everything again.

An index Pagefind made from a site's HTML works too, with all its pages listed as posts.

### Several indexes, and replacing one

Pagefind can't change an index, only build it again, and that takes memory: about 850 MB
for 3,000 long posts. A large site can be split into several indexes, searched as one. Put
each in its own folder, and name the folders in `indexes.json` next to them:

```json
{ "indexes": ["2025-a1b2/", "2026-c3d4/"] }
```

Divide the posts by date and name the newest index first: the dialog lists "Newest first" in that
order. Then an edited post means one smaller rebuild. Each index costs visitors some extra
download, and results are ranked within their own index, so use as few as you can.

`indexes.json` is useful for one index too: put every build in a new folder, then
replace that one file. Keep the previous folder for a while, because a page that is already
open still asks for its files.

## Translations

Strings are layered, lowest first:
1. built-in English;
2. the locale pack;
3. the site's own labels, from an adapter (see [Writing an adapter](#writing-an-adapter);
   an empty value keeps the default);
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

Colours, font and sizes are `--sm-search-*` custom properties, and one more picks a layout: `list`, `list-images`,
`grid` or `compact`. Set them anywhere above the element, `:root` included:

```css
:root {
  --sm-search-layout: grid;
  --sm-search-font-family: Georgia, serif;
  --sm-search-selected-bg: #eef2ff;
  --sm-search-radius: 16px;
  --sm-search-rem: 11px;              /* every size is a multiple of this (default 10px) */
}
sm-search::part(mark) { background: #fef08a; }
```

**[Styling the search dialog](docs/theming.md)** has every token, layout, part and template, and what happens when
the site's owner chooses a design too.

From JavaScript: `config.layout`, `config.tokens` (`{ radius: '0' }`), and `config.colors` for tokens of one theme only
(`{ light: { bg: '#fff' }, dark: { bg: '#111' } }`).

A layout that shows images asks the adapter for those of just the results on screen
([`resolveImages`](#writing-an-adapter)), when they didn't come with the results.

## Filters

Visitors can narrow the results without leaving the search field. What they type may be offered as a filter: after
`ghost 2026` comes a grey "Published in 2026 (12)". Tab or a tap accepts it, and it becomes a pill before the text.
Backspace at the start of the text selects the last pill, and once more removes it. Tags and authors in the results
have a "+ Filter" button, and posts a "Newest first". Two values of the same kind mean either of them, different kinds
all apply.

Nothing shows until a filter would leave results, so there is nothing to turn on. It takes an adapter that supports it:
`pagefind` does, with an index that has dates, tags and authors; `ghost` doesn't, since Ghost's own search index has
none of those.

## Commands

An adapter, or any script on the page, can let visitors run something from the search field: `/theme dark` and Enter.

```js
document.addEventListener('sm-search:ready', ({ target }) => {
  target.registerCommand('theme', async ([theme]) => {
    if (theme !== 'dark' && theme !== 'light') return { message: 'Type /theme dark or /theme light', error: true };
    target.config = { theme };
    return { message: `The ${theme} theme is on` };
  });
});
```

The function gets the words after the name, and `{ locale, dir, element, t }`. Its `message` shows under the search field until
the visitor goes on. The field is emptied, or with `error` keeps the text to correct it. When the function throws,
the dialog shows its own error message. In an adapter, call `element.registerCommand` in `init`. It returns a function that
takes the command away.

The dialog comes without commands, and then `/theme` is a search like any other. With one, only its own name isn't
searched for, nor the start of it (`/the`), so results don't flash by on the way. A name has letters, digits and `-`;
capitals don't matter.

## Writing an adapter

```ts
interface SearchAdapter {
  readonly name?: string;     // the search engine that answers, e.g. 'ghost'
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
A post's `publishedAt` is its date, when the dialog shows dates. A section of your own can bring its own `label`. `ctx.t(key, fallback)` gives
a string in the visitor's language.

To support [filters](#filters), return any of these; the dialog does the rest:

| In the answer | |
|---|---|
| `suggestion` | The filter to offer for the end of what is typed: `{ id: 'year', value: '2026', count: 12, query: 'ghost' }`, where `query` is the text that stays. Leave it out when it wouldn't leave results |
| `filter` on a tag or an author | Adds the "+ Filter" button: `{ id: 'tag', value: 'news', label: 'News' }` |
| `canSortByDate` on a section | Adds "Newest first" |

`ctx.filters` has what the visitor chose, as `{ id, value }`: values with the same `id` are alternatives, different ids
all apply. With filters, the query can be empty. `ctx.newestFirst` asks for results by date. The dialog has words and
icons for `year`, `tag` and `author`; a filter of your own needs a `label`, and can have an `image`. An adapter is only
asked for filters it offered. If it can't apply one after all, it should throw, not leave it out.

For a loader to create your adapter, publish it as an ES module that exports
`createAdapter(options, env)`. `env` holds the site's URL (`siteUrl`), the URL and
key of Ghost's Content API (`adminUrl`, `contentApiKey`, from Ghost's script tag),
the locale, and the loader's other settings. `adminUrl` can be on another domain
than the site, when Ghost Admin is. Then name its URL as the adapter:
`?adapter=https://example.com/my-adapter.js`.

An adapter can bring the site's own settings too, for example ones its owner made in a
dashboard:

```js
async init({ element }) {
  element.setSiteSettings({
    labels: { searchPlaceholder: 'Search the archive' },
    config: { layout: 'grid', theme: 'dark', colors: { dark: { bg: '#112233' } } },
  });
}
```

- **How the dialog looks** (`layout`, `theme`, `tokens`, `colors`) **wins over the page's own design**, value by value:
  see [You and the site's owner](docs/theming.md#you-and-the-sites-owner). So pass only what the owner really chose,
  not your defaults: those would hide the theme's design.
- Everything else, `labels` included, goes below what the page itself sets.

No adapter at all works too. Answer the `sm-search:query` event:

```js
document.querySelector('sm-search').addEventListener('sm-search:query', (e) => {
  const { query, filters, newestFirst } = e.detail;
  e.detail.respondWith(myOwnSearch(query, filters, newestFirst));
});
```

Other events, all on the element and bubbling: `ready`, `open`, `close` (both
cancelable), `results`, `select` (cancelable), `load-more` and `error`, each
prefixed `sm-search:`.

## Develop

```bash
npm install
npm run dev          # the demo, against a real Ghost site
npm run typecheck
npm run build        # dist/
npm run size         # gzip sizes and budgets; fails when over one
npx playwright install --only-shell chromium
npm test             # loaders and adapters, built, in a browser; Ghost mocked
```

`node scripts/smoke-test.mjs` drives the demo (`npm run dev` first; set
`SYNAPSMEDIA_SEARCH_DEMO_URL` if it isn't on port 5183) against Ghost's public
demo site.

```
src/
  core/        the <sm-search> element, rendering, strings, triggers (no dependencies)
  adapters/    ghost (FlexSearch over Ghost's search index, like sodo-search), pagefind
  loader/      the loader: settings, takeover, lazy loading
  entries/     what dist/ is built from
  locales/     locale packs
docs/          for theme developers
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
