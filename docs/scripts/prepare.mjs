// What the site needs besides its pages: the library as built from this repository (public/sm-search),
// and a sample blog to search in the playground (public/sample).
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as pagefind from 'pagefind';
import { pagefindRecord } from '../../dist/pagefind-record.js';
import { avatar, picture } from '../sample/pictures.mjs';
import { authors, pages, posts, tags } from '../sample/content.mjs';

const target = join(import.meta.dirname, '../public');
const library = join(target, 'sm-search');
const sample = join(target, 'sample');

await rm(library, { recursive: true, force: true });
await rm(sample, { recursive: true, force: true });
await cp(join(import.meta.dirname, '../../dist'), library, { recursive: true, filter: (path) => !path.endsWith('/types') });
await mkdir(join(sample, 'images'), { recursive: true });

const slug = (name) => name.toLowerCase().replace(/[^a-z]+/g, '-');
const image = (name) => `images/${name}.svg`;
for (const [i, post] of posts.entries()) await writeFile(join(sample, image(slug(post.title))), picture(post.tags[0], i));
for (const [i, name] of authors.entries()) await writeFile(join(sample, image(slug(name))), avatar(i));

// Paths are relative to the preview page, which passes the address of its own folder as the site.
const items = {
  posts: posts.map((post, i) => ({ id: String(i), url: `sample/${slug(post.title)}/`, image: `sample/${image(slug(post.title))}`, ...post })),
  pages: pages.map((page) => ({ url: `sample/${slug(page.title)}/`, ...page })),
  tags: tags.map(({ name, about }) => ({ id: slug(name), url: `sample/tag/${slug(name)}/`, title: name, excerpt: about })),
  authors: authors.map((name) => ({ id: slug(name), url: `sample/author/${slug(name)}/`, title: name, image: `sample/${image(slug(name))}` })),
};

const { index } = await pagefind.createIndex({});
for (const [kind, list] of [['post', items.posts], ['page', items.pages], ['tag', items.tags], ['author', items.authors]]) {
  for (const { id, date, ...item } of list) {
    const { errors } = await index.addCustomRecord(pagefindRecord({ kind, language: 'en', ...item, ...(date ? { publishedAt: `${date}T09:00:00.000Z` } : {}) }));
    if (errors.length) throw new Error(errors.join('; '));
  }
}
await index.writeFiles({ outputPath: join(sample, 'index') });
await pagefind.close();
await writeFile(join(sample, 'index/indexes.json'), JSON.stringify({ indexes: ['./'] }));

// What Ghost's own search downloads: titles and excerpts only. The preview page answers with it.
await writeFile(join(sample, 'ghost.json'), JSON.stringify({
  posts: items.posts.map(({ id, title, excerpt, url, image: feature_image, visibility = 'public' }) => ({ id, title, excerpt, url, feature_image, visibility })),
  authors: items.authors.map(({ id, title, url, image: profile_image }) => ({ id, name: title, url, profile_image })),
  tags: items.tags.map(({ id, title, url }) => ({ id, name: title, url })),
}));
console.log(`Sample site: ${items.posts.length} posts`);
