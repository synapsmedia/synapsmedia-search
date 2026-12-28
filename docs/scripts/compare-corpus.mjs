// 300 posts for scripts/compare.mjs: the newest ones of the Rust blog at one commit, as a Ghost site
// would have them. Its posts are open source (MIT or Apache 2.0), and their texts are of ordinary length.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { marked } from 'marked';
import { parse } from 'node-html-parser';

const COMMIT = '6e934174a3c3609d740f6322d60edc3f7db57d64';
export const SITE = 'https://blog.example';
export const COUNT = 300;

const id = (text) => createHash('sha1').update(text).digest('hex').slice(0, 24);
const slugOf = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** TOML has strings in double quotes, with escapes, and in single quotes, without. */
const titleOf = (head) => {
  const [, title] = head.match(/^title = (.*)$/m);
  return title.startsWith("'") ? title.replace(/^'+|'+$/g, '') : JSON.parse(title);
};

/** Ghost's Content API for these posts, as far as search uses it. */
export async function loadCorpus(folder) {
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  const archive = await fetch(`https://codeload.github.com/rust-lang/blog.rust-lang.org/tar.gz/${COMMIT}`);
  if (!archive.ok) throw new Error(`The Rust blog answered ${archive.status}`);
  execFileSync('tar', ['xz', '-C', folder, '--strip-components=1'], { input: Buffer.from(await archive.arrayBuffer()), maxBuffer: 1e9 });

  const content = join(folder, 'content');
  const names = (await readdir(content, { recursive: true })).filter((name) => name.endsWith('.md') && !name.startsWith('inside-rust'));
  const all = await Promise.all(names.map(async (name) => {
    const [, head, markdown] = (await readFile(join(content, name), 'utf8')).match(/^\+\+\+\n([\s\S]*?)\n\+\+\+\n([\s\S]*)$/) ?? [];
    const path = head?.match(/^path = "(\d{4})\/(\d\d)\/(\d\d)\/(.+)"$/m);
    if (!path) return [];
    const list = (key) => [...(head.match(new RegExp(`^${key} = \\[([\\s\\S]*?)\\]`, 'm'))?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    const [, year, month, day, slug] = path;
    return [{ slug: slugOf(slug), title: titleOf(head), html: marked.parse(markdown), published_at: `${year}-${month}-${day}T09:00:00.000+00:00`, tags: list('tags'), authors: list('authors').map((author) => author.replace(/ <.*/, '')) }];
  }));
  const newest = all.flat().sort((a, b) => b.published_at.localeCompare(a.published_at) || a.slug.localeCompare(b.slug)).slice(0, COUNT);

  const named = (kind, names, more) => [...new Set(names)].map((name) => ({ id: id(kind + name), name, slug: slugOf(name), url: `${SITE}/${kind}/${slugOf(name)}/`, visibility: 'public', count: { posts: newest.filter((post) => post[`${kind}s`].includes(name)).length }, ...more }));
  const tags = named('tag', newest.flatMap((post) => post.tags), { description: null, feature_image: null });
  const authors = named('author', newest.flatMap((post) => post.authors), { bio: null, profile_image: null });
  const posts = newest.map((post) => {
    const text = parse(post.html).structuredText.replace(/\s+/g, ' ').trim();
    return {
      ...post, id: id(post.published_at + post.slug), url: `${SITE}/${post.slug}/`, updated_at: post.published_at, visibility: 'public', custom_excerpt: null, feature_image: null,
      text, excerpt: text.slice(0, 500), // as Ghost does for a post without an excerpt of its own
      tags: tags.filter(({ name }) => post.tags.includes(name)), authors: authors.filter(({ name }) => post.authors.includes(name)),
    };
  });

  const pick = (item, fields) => Object.fromEntries(fields.map((field) => [field, item[field]]));
  /** What `/ghost/api/content/search-index/<kind>/` answers. */
  const searchIndex = {
    posts: posts.map((post) => pick(post, ['id', 'slug', 'title', 'excerpt', 'url', 'updated_at', 'visibility'])),
    authors: authors.map((author) => pick(author, ['id', 'slug', 'name', 'url', 'profile_image'])),
    tags: tags.map((tag) => pick(tag, ['id', 'slug', 'name', 'url'])),
  };
  /** The rest of the Content API, for the indexer. */
  const fetchFromGhost = async (address) => {
    const { pathname, searchParams } = new URL(address);
    const resource = pathname.match(/content\/(\w+)\/$/)[1];
    if (resource === 'settings') return Response.json({ settings: { url: `${SITE}/`, locale: 'en' } });
    const ids = searchParams.get('filter')?.match(/^id:\[(.*)\]$/)?.[1].split(',');
    const found = { posts, pages: [], tags, authors }[resource].filter((item) => !ids || ids.includes(item.id));
    const [page, limit] = [Number(searchParams.get('page')), Number(searchParams.get('limit'))];
    return Response.json({ [resource]: found.slice((page - 1) * limit, page * limit), meta: { pagination: { next: page * limit < found.length ? page + 1 : null } } });
  };
  return { posts, tags, authors, searchIndex, fetchFromGhost };
}
