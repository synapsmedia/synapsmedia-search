# Full-text search

Ghost's own search knows the titles and excerpts of your posts. With [Pagefind](https://pagefind.app), readers can
search the whole text. There is no search server: Pagefind makes an index, a folder of small static files, and the
visitor's browser downloads just the few it needs.

It also adds [filters](filters.md) by year, tag and author, and dates in the results.

<Demo layout="list" query="garden 2026" dates />

You need three things:

1. an index of your site;
2. a place to serve it from;
3. a different loader on your site.

## 1. Build the index

[`ghost-pagefind-indexer`](https://github.com/synapsmedia/ghost-pagefind-indexer) reads your site through Ghost's
Content API and writes the index to a folder. It runs on any computer with Node.js 22.12 or newer.

In Ghost Admin, go to **Settings → Integrations**, add a custom integration, and copy its **Content API key** and
**API URL**. Then:

```sh
npx @synapsmedia/ghost-pagefind-indexer --url https://example.com --key <key> --out /var/www/search-index
```

Give it a folder of its own. Members-only text never gets into the index: such posts are found by their title,
excerpt and public preview.

::: warning Not for private sites
The index is public: anyone can download it. Don't make one for a site that asks its visitors for a password.
:::

## 2. Serve the folder

Ghost can't serve it, so use the web server in front of Ghost, a CDN or any static host. With nginx:

```nginx
location /search-index/ {
  alias /var/www/search-index/;
}
location = /search-index/indexes.json {
  alias /var/www/search-index/indexes.json;
  add_header Cache-Control "no-cache";
}
```

`indexes.json` is the only file that changes. All others can be cached for as long as you like.

If the folder is on another domain than your site, that server has to send an `Access-Control-Allow-Origin` header.

## 3. Change the loader

Use `loader-pagefind.js`, and tell it where the index is. With code injection:

```html
<script src="%CDN%/loader-pagefind.js?index=/search-index/"></script>
```

Or in Ghost's config:

```json
"sodoSearch": {
  "url": "%CDN%/loader-pagefind.js?index=/search-index/",
  "styles": ""
}
```

| `?index=` | The index is |
|---|---|
| `/search-index/` | at the root of your site's domain |
| `search-index/` | in your site's own folder: `https://example.com/blog/search-index/` for a site at `/blog/` |
| `https://cdn.example.com/my-blog/` | anywhere else |

When the index can't be loaded, the dialog uses Ghost's own search instead.

## Keep it up to date

Run the same command again whenever you like. It only builds what changed. For example every hour, with cron:

```sh
0 * * * * GHOST_CONTENT_API_KEY=<key> npx --yes @synapsmedia/ghost-pagefind-indexer --url https://example.com --out /var/www/search-index
```

Add `--full` once in a while, for example every week: a renamed tag changes your posts' search results, but Ghost
doesn't mark those posts as changed.

## Leave posts out

Give them an internal tag, such as `#no-search`, and leave that tag out in both places. For the index:

```sh
--filter "tag:-hash-no-search"
```

And for the times the dialog falls back to Ghost's own search, on the loader:

```text
loader-pagefind.js?index=/search-index/&exclude=tag:hash-no-search
```

The posts stay public. They only don't show up in search.

## Ignore common words

Pagefind only finds posts that have every word of a search. So "is there a free trial" misses a post called "Free trial"
that never says "is there". Name the language of your site, and such words don't count:

```text
loader-pagefind.js?index=/search-index/&stop-words=en
```

| `stop-words=` | |
|---|---|
| `de` | German |
| `en` | English |
| `es` | Spanish |
| `fr` | French |
| `it` | Italian |
| `nl` | Dutch |
| `pt` | Portuguese |
| `tr` | Turkish |

- A search of nothing but common words, such as "how to", still looks for those words.
- Exact titles can rank a little lower, because only the words that are left count: "What is Ghost?" becomes a search
  for "Ghost". In quotes, all the words count, and the post is found by its title again.
- The index stays the same, so you can turn this on and off without building it again.

To choose the words yourself, list them in a [JSON block](settings.md#in-a-json-block). They take the place of the
built-in list, and upper case and accents don't matter:

```html
<script type="application/json" data-sm-search-config>
{ "options": { "stopWords": ["the", "a", "recipe"] } }
</script>
```

With the loader as an ES module, `stopWords` can also be a function that returns the words, or a promise of them.

The lists are short on purpose, and leave out words that also mean something else, such as "it" and "will". They are in
[`src/stop-words`](https://github.com/synapsmedia/synapsmedia-search/tree/main/src/stop-words): a better one, or one for
another language, is welcome. All of them in one file, for tools that want to show them: `%CDN%/stop-words.json`.

Do you search on a server of your own? `withoutStopWords(query, words)` from `@synapsmedia/search/stop-words` leaves out
the same words there.

## What visitors find

- Tags and authors have their own sections, above the posts.
- Posts and pages are in one list, the best match first. A page whose title starts with what they typed, such as "About",
  comes before the posts. Next to a filter, and with "Newest first", there are only posts.
- In that list, a match in the title counts most, then one in the excerpt or a tag, then an author, then the text.
- Searching for a tag or an author also finds their posts. On a site with one author, the name finds only the author.
- Accents don't matter: `cafe` finds "café". Turkish works with and without Turkish letters.

Building the index in another way, for example as part of your own system? See
[Your own Pagefind index](pagefind-index.md).
