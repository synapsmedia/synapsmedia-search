// A static server for the smoke tests: dist/ under /dist/, and test pages by path.
// Ghost's Content API at https://ghost.test is mocked per tab (mockGhost).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

export const GHOST = 'https://ghost.test';
export const GHOST_KEY = '22444f78447824223cefc48062';

export const GHOST_INDEX = {
  posts: [
    { id: 'p1', title: 'Ghost hosting explained', excerpt: 'Managed ghost hosting for publishers', url: `${GHOST}/hosting/`, visibility: 'public' },
    { id: 'p2', title: 'Members ghost stories', excerpt: 'Only for members', url: `${GHOST}/members/`, visibility: 'members' },
  ],
  authors: [{ id: 'a1', name: 'Ghost Writer', url: `${GHOST}/author/writer/`, profile_image: null }],
  tags: [{ id: 't1', name: 'Ghost', url: `${GHOST}/tag/ghost/` }],
};

/** pages: path → HTML or a file's bytes (or a function of the URL). Everything else under /dist/ is served from dist/. */
export async function startServer(pages) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/dist/')) {
      try {
        const body = await readFile(path.join(dist, path.normalize(url.pathname.slice('/dist/'.length))));
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
        res.end(body);
      } catch {
        res.writeHead(404).end();
      }
      return;
    }
    const page = pages[url.pathname];
    if (!page) return res.writeHead(404).end();
    const body = typeof page === 'function' ? page(url) : page;
    const type = { '.js': 'text/javascript', '.json': 'application/json' }[path.extname(url.pathname)] ?? 'text/html; charset=utf-8';
    res.writeHead(200, { 'Content-Type': type });
    res.end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

/**
 * Answers Ghost's search-index endpoints on GHOST; returns the URLs asked for. `filters` has the
 * ids of the posts a Content API filter finds, one per page.
 */
export async function mockGhost(tab, filters = {}) {
  const requests = [];
  await tab.route(`${GHOST}/**`, (route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname + url.search);
    const answer = (body) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(body),
    });
    const kind = url.pathname.match(/search-index\/(posts|authors|tags)\//)?.[1];
    if (kind) return answer({ [kind]: GHOST_INDEX[kind] });
    const ids = url.pathname.endsWith('/content/posts/') ? filters[url.searchParams.get('filter')] : undefined;
    if (ids) {
      const page = Number(url.searchParams.get('page'));
      return answer({ posts: [{ id: ids[page - 1] }], meta: { pagination: { next: page < ids.length ? page + 1 : null } } });
    }
    return route.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  return requests;
}

/** dist/ files the tab has loaded, without the /dist/ prefix. */
export function trackBundles(tab) {
  const loaded = [];
  tab.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/dist/')) loaded.push(pathname.slice('/dist/'.length));
  });
  return loaded;
}

/** What the dialog shows now. */
export const readDialog = (tab) =>
  tab.evaluate(() => {
    const el = document.querySelector('sm-search');
    const root = el?.shadowRoot;
    return {
      defined: !!customElements.get('sm-search'),
      open: !!el?.hasAttribute('open'),
      theme: el?.getAttribute('theme') ?? null,
      placeholder: root?.querySelector('input')?.getAttribute('placeholder') ?? null,
      cancel: root?.querySelector('[data-part="cancel"]')?.textContent ?? null,
      sections: [...(root?.querySelectorAll('[data-part~="section-title"]') ?? [])].map((n) => n.textContent),
      items: [...(root?.querySelectorAll('[data-part~="item"]') ?? [])].map((n) => n.textContent.replace(/\s+/g, ' ').trim()),
      badges: [...(root?.querySelectorAll('[data-part="badge"]') ?? [])].map((n) => n.textContent),
      error: !!root?.querySelector('[data-part="error"]'),
      colors: root?.querySelectorAll('style')[1]?.textContent ?? '',
    };
  });

/** Types into the open dialog's input. */
export async function type(tab, query) {
  const input = await tab.evaluateHandle(() => document.querySelector('sm-search').shadowRoot.querySelector('input'));
  await input.asElement().fill(query);
}

export function check(condition, message, detail) {
  if (!condition) {
    console.error('FAILED:', message, detail ?? '');
    throw new Error(message);
  }
  console.log('  ok -', message);
}
