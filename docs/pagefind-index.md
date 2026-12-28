# Your own Pagefind index

Most sites don't need this page: [`ghost-pagefind-indexer`](pagefind.md) builds the index for you. It is for you if you
build the index inside your own system, or for a site that isn't made with Ghost.

## One record for each page

Build the index with Pagefind's Node.js API, and `pagefindRecord()` for every post, page, tag and author:

```js
import * as pagefind from 'pagefind';
import { pagefindRecord } from '@synapsmedia/search/pagefind-record';

const { index } = await pagefind.createIndex({});

await index.addCustomRecord(pagefindRecord({
  kind: 'post',
  url: '/my-post/',
  title: 'My post',
  text: 'The post as plain text',
  language: 'en',
  excerpt: 'A summary',
  tags: ['News'],
  authors: ['Ada', 'Ben'],
  publishedAt: '2026-03-12T09:00:00.000+01:00',
}));

await index.writeFiles({ outputPath: 'public/search-index' });
await pagefind.close();
```

::: warning The index is public
Anyone can download it. Leave members-only text out of `text`.
:::

| Field | |
|---|---|
| `kind` | `post`, `page`, `tag` or `author` |
| `url` | A path, with the site's folder if it has one, or a whole address |
| `title` | |
| `text` | Plain text, without HTML |
| `language` | The site's language, the same for every record |
| `excerpt` | A post's own excerpt, or the description of a tag or author. Searched too |
| `tags` | Names of public tags: searching for one finds its posts |
| `authors` | Names. Leave them out if the site has one author, whose name would find every post |
| `filterBy` | Which tags and authors visitors can [filter](filters.md) by, if not all: `{ tags: ['News'], authors: [] }` |
| `image` | The address of a picture |
| `visibility` | Ghost's visibility, for the members-only badge |
| `publishedAt` | In ISO format, with the site's own time zone. For filters by year, sorting and dates |

Only `kind`, `url`, `title` and `language` are needed.

Pagefind has a few surprises that `pagefindRecord()` takes care of. It searches all metadata, so "members" would find
every members-only post. It drops records without text, such as most tags. And it doesn't see ı as an i, which matters
in Turkish.

An index that Pagefind made from a site's HTML works too. All its pages are then listed as posts, without filters.

## Several indexes

Pagefind can't change an index, only build it again. That takes memory: about 850 MB for 3,000 long posts. So you can
divide a large site over several indexes. Put each in its own folder, and name them in `indexes.json` next to those
folders:

```json
{ "indexes": ["2026-c3d4/", "2025-a1b2/"] }
```

Divide posts by date, and put the newest first: "Newest first" follows that order. An edit then rebuilds one small
index. Use as few as you can, because each one costs visitors some extra download, and results are ranked within
their own index.

## Replace an index

`indexes.json` is useful for a single index too:

1. write each new build to a new folder;
2. replace `indexes.json`;
3. delete the old folder a day later, because pages that are already open still ask for its files.

Do you only rebuild when the site changes? Then store `RECORD_FORMAT` with your index. It is exported next to
`pagefindRecord()`. When a new version of this package has a higher number, build everything again.
