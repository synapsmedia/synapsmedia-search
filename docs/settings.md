# Settings

You can set things in three places. If the same setting is in more than one, the lower one in this list wins:

1. in the loader's address: short, and the only way in Ghost's config;
2. in a JSON block on the page: for everything, without JavaScript;
3. in JavaScript.

## In the loader's address

```text
%CDN%/loader-ghost.js?layout=grid&theme=auto
```

On a script tag of your own, `data-*` attributes do the same: `data-layout="grid"`.

## In a JSON block

Anywhere on the page, for example in code injection:

```html
<script type="application/json" data-sm-search-config>
{
  "locale": "tr",
  "labels": { "searchPlaceholder": "Arşivde ara…" },
  "config": { "layout": "grid", "theme": "dark", "pageSize": 8 },
  "triggers": { "selector": ".my-search-button", "hotkey": true }
}
</script>
<script src="%CDN%/loader-ghost.js"></script>
```

If the block changes the search button or the shortcut, put it above the loader. Below it, those two only apply once
the browser has read the whole page.

## All settings

### Look

| Setting | In the address | In `config` | Default |
|---|---|---|---|
| Layout: `list`, `list-images`, `grid` or `compact` | `layout` | `layout` | `list` |
| Theme: `light`, `dark`, or `auto` to follow the visitor's device | `theme` | `theme` | `light` |
| Dates of posts: `show` or `hide` | | `dates` | `hide` |
| Design tokens, for example `{ "radius": "0" }` | | `tokens` | |
| Tokens for one theme only: `{ "light": { "bg": "#fff" }, "dark": { "bg": "#111" } }` | | `colors` | |

Layout, dates and tokens can also be set in CSS, which suits a theme better: see [Styling](theming.md).

### Results

| Setting | In the address | In `config` | Default |
|---|---|---|---|
| Sections that never show, of `posts`, `pages`, `tags` and `authors` | | `hiddenSections` | none |
| Results per section before "Show more" | `page-size` | `pageSize` | 10 |
| Characters to type before it searches | `min-query-length` | `minQueryLength` | 1 |
| Wait after typing, in milliseconds | `debounce` | `debounce` | 0 with Ghost's search, 250 with Pagefind, otherwise 200 |

### Opening

| Setting | In the address | In `triggers` | Default |
|---|---|---|---|
| What opens search when clicked, as a CSS selector | `trigger-selector` | `selector` | `[data-ghost-search], [data-sm-search]` |
| Cmd+K and Ctrl+K | `hotkey=false` | `hotkey` | on |
| `#/search` in the address | `hash-routing=false` | `hashRouting` | on |
| Load everything as soon as the page is idle, not at the first sign of a search | `preload=idle` | next to `triggers`: `"preload": "idle"` | off |

### Search engine and language

| Setting | In the address | In the JSON block | Default |
|---|---|---|---|
| Search engine: `ghost`, `pagefind`, or the address of [your own adapter](adapters.md) | `adapter` | `adapter` | the loader's |
| Where the Pagefind index is | `index` | `options.index` | needed for Pagefind |
| The site the index is of, for a page on another domain | `site-url` | `options.siteUrl` | the page's own site |
| Common words that don't count in a Pagefind search: [a language, or your own list](pagefind.md#ignore-common-words) | `stop-words` (a language) | `options.stopWords` | none |
| Posts to leave out of Ghost's own search, as a [Ghost filter](https://docs.ghost.org/content-api/filtering) | `exclude` | `options.exclude` | none |
| Language | `locale` | `locale` | the site's language |
| Texts | | `labels` | [see the list](languages.md#change-a-text) |

## In JavaScript

The dialog is an element, `<sm-search>`. Wait until it is ready, then set what you like:

```html
<script>
document.addEventListener('sm-search:ready', ({ target }) => {
  target.config = { layout: 'compact' };
  target.labels = { cancel: 'Close' };
});
</script>
```

New values are added to what is there. `null` takes one away. More on the [JavaScript](javascript.md) page.
