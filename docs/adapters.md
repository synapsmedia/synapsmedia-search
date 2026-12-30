# Your own search engine

The dialog doesn't know how to search. It asks an adapter, and shows what comes back. Two adapters come with it, `ghost`
and `pagefind`. For any other search engine, write your own.

## The shortest way

Set an object with a `search` function. With `loader.js`, which has no adapter of its own:

```html
<script src="%CDN%/loader.js"></script>
<script>
document.addEventListener('sm-search:ready', ({ target }) => {
  target.adapter = {
    async search(query, { signal }) {
      const response = await fetch(`/my-search?q=${encodeURIComponent(query)}`, { signal });
      const posts = await response.json();
      return { query, sections: [{ id: 'posts', items: posts }] };
    },
  };
});
</script>
```

Each item needs an `id`, a `type`, a `url` and a `title`:

```json
{ "id": "42", "type": "post", "url": "/hello/", "title": "Hello" }
```

Pass `signal` on to `fetch`: when the visitor types on, the dialog cancels the search that isn't needed any more.

## What to return

A response has the `query` and a list of `sections`. Sections with the ids `posts`, `pages`, `tags` and `authors` get
their names in the visitor's language. A section of your own needs a `label`.

| Section | |
|---|---|
| `id`, `items` | Needed |
| `label` | The name of a section of your own |
| `includesPages` | For `posts`: pages can be among them. Its name is then "Posts & Pages" |
| `hasMore` | There are more results than these. Needs `loadMore` |
| `canSortByDate` | Shows "Newest first" |

| Item | |
|---|---|
| `id`, `type`, `url`, `title` | Needed. `type` is `post`, `page`, `tag` or `author`. Any other type looks like a post |
| `excerpt`, `image` | A line of text, and the address of a picture |
| `highlights` | What to mark: `{ title: [[0, 5]], excerpt: [[12, 17]] }`, as start and end positions |
| `visibility` | Ghost's `public`, `members`, `paid` or `tiers`. Shows the members-only badge |
| `badge` | A badge of your own, instead of that one |
| `publishedAt` | The date, such as `2026-03-12`, for when the dialog shows dates |
| `filter` | On a tag or an author: adds the "+ Filter" button |
| `meta` | Anything your own templates or renderers need |

## The whole interface

```ts
interface SearchAdapter {
  readonly name?: string;     // the search engine that answers, e.g. 'my-engine'
  readonly debounce?: number; // wait after typing in ms: 0 when you search in the browser, leave out for 200
  init?(ctx: SearchContext): void | Promise<void>; // once, when the dialog first opens
  search(query: string, ctx: SearchContext): Promise<SearchResponse>;
  loadMore?(sectionId: string, query: string, ctx: SearchContext): Promise<LoadMoreResult>; // { items, hasMore }
  resolveImages?(items: SearchItem[], ctx: SearchContext): Promise<Record<string, string | null>>;
  onResults?(response: SearchResponse, ctx: SearchContext): void;
  onSelect?(item: SearchItem, position: number, query: string, ctx: SearchContext): void;
}
```

`resolveImages` is for search engines that don't return pictures. It is only called in a layout that shows them, and
only for results on the screen.

Every function gets a context:

| `ctx` | |
|---|---|
| `signal` | Cancels a search that isn't needed any more |
| `locale`, `dir` | The language, and `ltr` or `rtl` |
| `filters`, `newestFirst` | What the visitor chose: see below |
| `hiddenSections` | The site's setting. When it has `pages`, leave pages out of `posts` too. The dialog hides the other sections itself |
| `element` | The `<sm-search>` element |
| `t(key, fallback)` | A text in the visitor's language. Name texts of your own `<adapter>.<key>` |

## Filters

The dialog does all the work in the search field. Your adapter offers filters and applies them:

- **Offer one for what the visitor typed:** return `suggestion` next to `sections`, for example
  `{ id: 'year', value: '2026', count: 12, query: 'garden' }`. `query` is the text without the words that become the
  filter. Only offer a filter that leaves results.
- **Offer one on a tag or an author:** set the item's `filter` to `{ id: 'tag', value: 'news', label: 'News' }`.
- **Apply them:** `ctx.filters` is a list of `{ id, value }`. Values with the same `id` are alternatives, and different
  ids must all be true. With filters, the query can be empty.

If you can't apply a filter after all, throw an error. Results that ignore it would be wrong.

The dialog has words and icons for `year`, `tag` and `author`. Give a filter of your own a `label`, and an `image` if you
like.

## Share it as a module

To let a loader create your adapter, publish an ES module that exports `createAdapter`:

```js
export function createAdapter(options, env) {
  return {
    name: 'my-engine',
    async search(query, { signal }) { /* … */ },
  };
}
```

Then name its address:

```html
<script src="%CDN%/loader.js?adapter=https://example.com/my-adapter.js"></script>
```

`options` come from the page's JSON block. `env` is what the loader knows about the page:

| `env` | |
|---|---|
| `siteUrl` | The site's address, with its folder if it has one |
| `adminUrl`, `contentApiKey` | Where Ghost's Content API answers, and its key. The address can be on another domain than the site |
| `locale` | The language |
| `params` | All other settings in the loader's address |

## The owner's settings

If your search engine has a dashboard, your adapter can bring what the site's owner chose there:

```js
async init({ element }) {
  element.setSiteSettings({
    labels: { searchPlaceholder: 'Search the archive' },
    config: { layout: 'grid', theme: 'dark', colors: { dark: { bg: '#112233' } } },
  });
}
```

- Their choices about the look (`layout`, `theme`, `dates`, `tokens` and `colors`) win over the theme's design, one by
  one. So pass only what they really chose: your own defaults would hide the theme's design.
- Everything else is weaker than what the page sets.

[You and the site's owner](theming.md#you-and-the-site-s-owner) explains this from the theme's side.

## Without an adapter

You can also answer the `sm-search:query` event:

```js
document.addEventListener('sm-search:query', (event) => {
  const { query, filters, newestFirst, respondWith } = event.detail;
  respondWith(mySearch(query, filters, newestFirst));
});
```

Call `respondWith` right away, with a promise of the response.
