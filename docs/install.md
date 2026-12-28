# Install

Add one script to your Ghost site, and its search buttons open the new dialog. There are two ways:

| | Code injection | Ghost's config |
|---|---|---|
| For | every Ghost site where you can use code injection | sites you host yourself |
| You need | Ghost Admin | access to the server |
| Ghost's own search script | still downloads, but does nothing | isn't loaded |

Both use Ghost's own search index at first: titles and excerpts of your posts, tags and authors. To search whole
posts, continue with [Full-text search](pagefind.md) afterwards.

## With code injection

In Ghost Admin, open **Settings → Code injection** and add this to **Site header**:

```html
<script src="%CDN%/loader-ghost.js"></script>
```

Save, open your site and click its search button. That's all: the script takes the Content API key and the language
from the tag Ghost already puts in your pages.

::: warning Without `defer` or `async`
The script has to run before Ghost's own search does. With `defer` or `async`, Ghost's dialog may open instead.
:::

## In Ghost's config

If you host Ghost yourself, replace its search script. In `config.production.json`:

```json
"sodoSearch": {
  "url": "%CDN%/loader-ghost.js",
  "styles": ""
}
```

Or as environment variables, for example in Docker Compose:

```yaml
environment:
  sodoSearch__url: "%CDN%/loader-ghost.js"
  sodoSearch__styles: ""
```

Restart Ghost. It now writes the new script into every page, with the Content API key and the site's language.

## What opens the dialog

- a click on any element with `data-ghost-search`, which is what Ghost themes use, or with `data-sm-search`;
- Cmd+K on a Mac, Ctrl+K elsewhere, on pages that have such a button;
- an address that ends in `#/search`.

No search button in your theme? Add one anywhere:

```html
<button data-sm-search>Search</button>
```

## Host the files yourself

The examples load the files from jsDelivr, a public CDN. You can serve them from your own server instead: they are
the `dist/` folder of the [npm package](https://www.npmjs.com/package/@synapsmedia/search). Keep the folder as it is,
because the loader loads everything else from next to itself.

## Updating

The address has the version in it, so your site never changes by itself. To update, change the number in the
address. What's new is in the [changelog](https://github.com/synapsmedia/synapsmedia-search/blob/main/CHANGELOG.md).

## What your visitors download

A page only loads a small script. The dialog comes when somebody points at a search button or opens search. Ghost's own
search comes complete with every page, also when nobody searches.

<SizeChart />

| | Every page | When search opens | Together |
|---|---|---|---|
| sm-search, with Ghost's index | %OURS_PAGE% | %OURS_OPEN% | %OURS_TOTAL% |
| Ghost's own search (sodo-search %GHOST_VERSION%) | %GHOST_PAGE% | %GHOST_OPEN% | %GHOST_TOTAL% |
| sm-search, with a [Pagefind index](pagefind.md) | %OURS_PAGE% | %PAGEFIND_OPEN%, of which %PAGEFIND_ENGINE% is Pagefind itself | %PAGEFIND_TOTAL% |

The search index comes on top, and its size depends on your site. With Ghost's index, both searches download the titles
and excerpts of all posts once search opens. Pagefind only downloads the parts that a search needs.

::: warning With code injection
Ghost's own script still downloads on every page, and the %OURS_PAGE% come on top of its %GHOST_PAGE%. To save that
download, set the script [in Ghost's config](#in-ghost-s-config).
:::

## If it doesn't work

| You see | Likely reason |
|---|---|
| Ghost's own dialog | The script isn't in the page, or it has `defer` or `async` |
| Nothing at all | The theme's button has no `data-ghost-search`. Add `data-sm-search` to it |
| "Something went wrong" | The browser's console says what couldn't be loaded, on a line that starts with `[synapsmedia-search]` |
| Nothing found, ever | The site is private, or its Content API is blocked |
