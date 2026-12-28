// The posts of a Ghost site for scripts/compare.mjs, from its public Content API.
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'node-html-parser';

const DAY = 24 * 60 * 60 * 1000;

/** All public posts, pages, tags and authors. Kept for a day, so that measuring again doesn't read the site again. */
export async function readSite(address, folder) {
  const file = join(folder, `${new URL(address).hostname}.json`);
  if (await stat(file).then(({ mtimeMs }) => Date.now() - mtimeMs < DAY, () => false)) return JSON.parse(await readFile(file, 'utf8'));

  const home = await (await fetch(address)).text();
  const key = home.match(/data-key="([0-9a-f]{26})"/)?.[1];
  if (!key) throw new Error(`${address} has no Content API key in its pages: is it a Ghost site?`);
  const api = `${(home.match(/data-sodo-search="([^"]*)"/)?.[1] ?? address).replace(/\/+$/, '')}/ghost/api/content`;
  const get = async (resource, params) => {
    const response = await fetch(`${api}/${resource}/?${new URLSearchParams({ ...params, key })}`);
    if (!response.ok) throw new Error(`The site answered ${response.status} for its ${resource}`);
    return response.json();
  };
  const all = async (resource, params) => {
    const items = [];
    for (let page = 1; page;) {
      const answer = await get(resource, { limit: '100', page: String(page), ...params });
      items.push(...answer[resource]);
      page = answer.meta?.pagination?.next;
    }
    return items;
  };
  const site = {
    settings: (await get('settings')).settings,
    posts: await all('posts', { include: 'tags,authors', order: 'published_at desc' }),
    pages: await all('pages', { include: 'tags,authors' }),
    tags: await all('tags', { filter: 'visibility:public' }),
    authors: await all('authors'),
  };
  await mkdir(folder, { recursive: true });
  await writeFile(file, JSON.stringify(site));
  return site;
}

/** The site as if it had only its newest `count` posts: what Ghost would answer for it. */
export function newest({ settings, pages, ...site }, count) {
  const posts = site.posts.slice(0, count);
  const used = (kind) => site[kind]
    .map((item) => ({ ...item, count: { posts: posts.filter((post) => post[kind].some(({ id }) => id === item.id)).length } }))
    .filter((item) => item.count.posts);
  const [tags, authors] = [used('tags'), used('authors')];

  const pick = (items, fields) => items.map((item) => Object.fromEntries(fields.map((field) => [field, item[field]])));
  return {
    posts: posts.map((post) => ({ ...post, text: parse(post.html ?? '').structuredText.replace(/\s+/g, ' ').trim() })),
    /** What `/ghost/api/content/search-index/<kind>/` answers. It has no pages. */
    searchIndex: {
      posts: pick([...posts].sort((a, b) => b.updated_at.localeCompare(a.updated_at)), ['id', 'slug', 'title', 'excerpt', 'url', 'updated_at', 'visibility']),
      authors: pick(authors, ['id', 'slug', 'name', 'url', 'profile_image']),
      tags: pick(tags, ['id', 'slug', 'name', 'url']),
    },
    /** The rest of the Content API, for the indexer. */
    fetchFromGhost: async (address) => {
      const { pathname, searchParams } = new URL(address);
      const resource = pathname.match(/content\/(\w+)\/$/)[1];
      if (resource === 'settings') return Response.json({ settings });
      const ids = searchParams.get('filter')?.match(/^id:\[(.*)\]$/)?.[1].split(',');
      const found = { posts, pages, tags, authors }[resource].filter((item) => !ids || ids.includes(item.id));
      const [page, limit] = [Number(searchParams.get('page')), Number(searchParams.get('limit'))];
      return Response.json({ [resource]: found.slice((page - 1) * limit, page * limit), meta: { pagination: { next: page * limit < found.length ? page + 1 : null } } });
    },
  };
}
