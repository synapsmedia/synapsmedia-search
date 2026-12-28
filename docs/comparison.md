# Comparison

Ghost's own search, and three ways to use sm-search, measured on the same site. None of them is the best for everybody:

| | Good for | The price |
|---|---|---|
| **Ghost's own search** | sites where a search for titles is enough | its script is in every page, and it looks like Ghost |
| **sm-search with Ghost's index** | the same results, with lighter pages and your own design | finds no more than Ghost's |
| **sm-search with [Pagefind](pagefind.md)** | searching whole posts without a server for it | the most to download, and an index to keep up to date |
| **sm-search with a [search service](adapters.md)** | large sites, typos, and visitors on slow connections | a server to run or to pay for |

## What it was measured on

The site has %COMPARED_POSTS% posts, with about %COMPARED_WORDS% words in a typical one: the newest posts of the
[Rust blog](https://github.com/rust-lang/blog.rust-lang.org), which are open source. The connection is that of a slow
phone, 1.6 Mbit/s and 150 ms until an answer starts. Your site will have other numbers, but the kind of differences stays the same.

As the search service we took the one that Synaps Media runs for the sites it hosts, which uses
[Meilisearch](https://www.meilisearch.com). It has an adapter of its own that isn't part of this library. Another service
can be faster or slower, and find other things.

## What visitors download

<ComparisonChart />

%DOWNLOAD_TABLE%

- **Ghost's index** has the title and the excerpt of every post, so it grows with your site: by %PER_POST_LONG% a post
  here, where excerpts are the first 500 characters of the text. With short excerpts of your own it is about
  %PER_POST_SHORT%. After that, searching downloads nothing more.
- **Pagefind** downloads its search engine, and then only what a search needs: a part of the word list, and the texts of
  the posts it shows. On this site that is more than Ghost's whole index. It grows much more slowly, though: on a blog
  with 978 posts and long excerpts we measured less for a first search than with Ghost's own. With short excerpts, it
  takes more posts than that.
- **A service** does the work on its server and only sends the results, however large the site is.

The sm-search numbers are for a script set [in Ghost's config](install.md#in-ghost-s-config). With code injection, Ghost's
own script is in every page as well.

## How fast it is

From the click on the search button until a visitor can type, and from the last letter until the results are there:

%SPEED_TABLE%

- **With Ghost's index** results are there with every letter, because the index arrives while a visitor types the first
  word. The larger the site, the longer that takes.
- **Pagefind** waits until a visitor stops typing for a quarter of a second, and then downloads in two steps. On a fast
  connection (50 Mbit/s, 30 ms) the results are there after 0.4 s.
- **A service** needs one short answer per search.

## What it finds

The number of posts found, next to the number of posts that have the words in their title or text:

%FOUND_TABLE%

- **Ghost's search only knows titles and excerpts.** A word further down in a post isn't found: nothing for `tokio`, which
  is in 13 posts. sm-search with Ghost's index finds the same posts, as it searches the same data.
- **Pagefind searches the whole text.** For a word it doesn't know, it looks for the longest beginning that it does know.
  So it finds "security" for `securty`, but not "survey" for `sruvey`.
- **This service searches the whole text and allows for typos** anywhere in a word. That also brings in similar words, such
  as "linked" for `linker`, so more results aren't always better ones. Exact matches come first.

In these searches, all of them put a post with the words in its title first.

## Other differences

| | Ghost's own search | sm-search, Ghost's index | sm-search, Pagefind | sm-search, a service |
|---|---|---|---|---|
| Shows the text around a match | in the excerpt | in the excerpt | in the whole text | in the whole text |
| [Filters](filters.md) by year, tag and author | no | no | yes | if its adapter has them |
| [Your own design](theming.md), layouts, texts | no | yes | yes | yes |
| Pages, such as "About" | not found | not found | found | depends on the service |
| Members-only posts | found by title and excerpt | found by title and excerpt | found by title, excerpt and public preview | depends on the service |
| A new post is found | right away | right away | after the next run of the indexer | depends on the service |
| You run | nothing | nothing | the indexer, and a place for its files | a server, or somebody does it for you |

## Measure it yourself

The script is in the [repository](https://github.com/synapsmedia/synapsmedia-search/blob/main/docs/scripts/compare.mjs). It
downloads the posts, builds the index and runs every search in a browser:

```sh
npm ci && npm run build
cd docs && npm ci && npx playwright install chromium
npm run build && npm run compare
```

The numbers above are the middle ones of five visits. Connecting to the servers isn't included, and the search service
isn't part of the script: `SERVICE` adds your own.
