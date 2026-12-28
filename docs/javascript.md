# JavaScript

The dialog is a web component, `<sm-search>`. The loader puts one on the page the first time it is needed. There are
no global variables: you get to it through its events.

```js
document.addEventListener('sm-search:ready', ({ target }) => {
  target.config = { theme: 'auto' };
});
```

`sm-search:ready` fires once, when everything has loaded and before the dialog opens for the first time.

You can also put `<sm-search>` in your page yourself. What you set on it before the dialog has loaded is kept.

## Properties

| Name | What it is |
|---|---|
| `config` | [Settings](settings.md#all-settings). New values are added, `null` removes one |
| `labels` | [Texts](languages.md#change-a-text) of the page. Works the same way |
| `translations` | The texts of a whole language, as in `locales/<language>.js` |
| `adapter` | The [search engine](adapters.md) |
| `renderers` | Functions that draw a result: see [below](#draw-results-yourself) |
| `locale`, `dir` | The language, and `ltr` or `rtl`. Read only: set them as attributes |

These attributes on the element win over `config`: `theme`, `page-size`, `min-query-length`, `debounce`, `placeholder`
and `locale`.

## Methods

| Name | What it does |
|---|---|
| `show()`, `close()`, `toggle()` | Opens and closes the dialog |
| `search(text)` | Puts the text in the field and searches |
| `refresh()` | Runs the last search again |
| `registerCommand(name, handler)` | Adds a [command](commands.md). Returns a function that removes it |
| `setSiteSettings(settings)` | For adapters: the [settings of the site's owner](adapters.md#the-owners-settings) |

## Events

All start with `sm-search:`, happen on the element, and bubble up to `document`. Those marked with ✓ can be stopped with
`event.preventDefault()`.

| Event | When | `event.detail` | |
|---|---|---|---|
| `ready` | The dialog has loaded | `element`, `adapter` | |
| `open` | It is about to open | | ✓ |
| `close` | It is about to close | | ✓ |
| `query` | A search starts | `query`, `filters`, `newestFirst`, `respondWith()` | |
| `results` | Results are shown | `query`, `response` | |
| `select` | A visitor chose a result | `item`, `position`, `query` | ✓ |
| `load-more` | "Show more" needs more from the search engine | `sectionId` | |
| `error` | Something failed | `error` | |

For example, to open results in an app without loading a new page:

```js
document.addEventListener('sm-search:select', (event) => {
  event.preventDefault();
  event.target.close();
  router.push(event.detail.item.url);
});
```

## Draw results yourself

A [template](theming.md#templates) is enough for most designs. When it isn't, a renderer returns the element for a
result:

```js
target.renderers = {
  post(item, query, labels, date) {
    const link = document.createElement('a');
    link.href = item.url;
    link.setAttribute('part', 'item');
    link.dataset.part = 'item';
    link.dataset.itemId = item.id;
    link.textContent = item.title;
    return link;
  },
};
```

The names are `post`, `page`, `tag` and `author`. The outer element needs `data-part="item"` and `data-item-id`, so that
visitors can click it and reach it with the arrow keys.

## As ES modules

Without the loader, for a site with a build step:

```sh
npm install @synapsmedia/search
```

```js
import { defineSynapsMediaSearch, bindTriggers } from '@synapsmedia/search';
import { GhostAdapter } from '@synapsmedia/search/adapters/ghost';
import tr from '@synapsmedia/search/locales/tr';

defineSynapsMediaSearch();

const search = document.body.appendChild(document.createElement('sm-search'));
search.setAttribute('locale', 'tr');
search.translations = tr;
search.adapter = new GhostAdapter({ adminUrl: 'https://example.com', apiKey: '<content-api-key>' });

bindTriggers(search); // search buttons, Cmd+K and Ctrl+K, #/search
```

Or keep the loading on demand, and start the loader from a module:

```js
const { start } = await import('%CDN%/start.js');
start({ base: '%CDN%/', adapter: 'ghost' });
```

TypeScript types come with the package.
