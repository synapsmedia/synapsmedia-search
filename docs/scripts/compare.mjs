// Measures what comparison.md says, and writes it to comparison.json:
//
//   npm run build && npm run compare -- https://your-ghost-site.com
//
// Each search runs in Chromium on the public posts of a Ghost site: the newest 300, and all of them.
// They come from a server of its own for each search, as slow as a slow phone connection: 150 ms until
// an answer starts, and 1.6 Mbit/s for everything together. The time that connecting takes isn't in it.
// Ask the owner first when the site isn't yours.
//
//   TIMED=<words>      what is searched for the times: the first search of a visit and the next one,
//                      as "first/next,first/next". Every search has to find them.
//   COUNTED=<words>    what is searched to count the posts found, as "one,two words,three"
//   LIBRARY=<folder>   another build of the library than ../dist
//   SERVICE=<address>  also a search service with the same posts: it serves its loader at /service/loader.js,
//                      and answers under /.search/. The X-Posts header says how many of the posts it should
//                      know. The time it takes to answer counts: run it as slow as it is for visitors.
//                      Without SERVICE, its numbers stay as they are.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import http2 from 'node:http2';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { updateDirectory } from '@synapsmedia/ghost-pagefind-indexer';
import { chromium } from 'playwright';
import { newest, readSite } from './compare-site.mjs';

const LATENCY = 150;
const BYTES_PER_SECOND = 1_600_000 / 8;
const KEY_DELAY = 150;
const { LIBRARY = join(import.meta.dirname, '../../dist'), SERVICE } = process.env;
const OUT = join(import.meta.dirname, '../comparison.json');

const { TIMED = 'keyboard/startup,podcast/twitter,nintendo/netflix,coffee/iphone,pandemic/chatgpt', COUNTED = 'keyboard,coffee,netflix,remote work,keybord,kyeboard' } = process.env;
const [timed, counted] = [TIMED.split(',').map((pair) => pair.split('/')), COUNTED.split(',')];

const [address] = process.argv.slice(2);
if (!address) throw new Error('Which site? npm run compare -- https://your-ghost-site.com');
const site = await readSite(address, join(import.meta.dirname, '../.compare'));

const folder = await mkdtemp(join(tmpdir(), 'compare-'));
const editions = await Promise.all([...new Set([Math.min(300, site.posts.length), site.posts.length])].map(async (count) => {
  const edition = { count, index: join(folder, String(count)), ...newest(site, count) };
  await updateDirectory(edition.index, { url: site.settings.url, key: '0'.repeat(26), fetch: edition.fetchFromGhost });
  return edition;
}));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=localhost', '-days', '2', '-keyout', join(folder, 'key.pem'), '-out', join(folder, 'cert.pem')], { stdio: 'ignore' });
const tls = { key: await readFile(join(folder, 'key.pem')), cert: await readFile(join(folder, 'cert.pem')) };

const FILES = { '/lib/': LIBRARY, '/sodo/': join(import.meta.dirname, '../node_modules/@tryghost/sodo-search/umd') };
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html' };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const ENGINES = {
  sodo: { script: '/sodo/sodo-search.min.js', styles: '/sodo/main.css' },
  ghost: { script: '/lib/loader-ghost.js' },
  pagefind: { script: '/lib/loader-pagefind.js?index=/index/' },
  ...(SERVICE ? { service: { script: '/service/loader.js' } } : {}),
};

/** `slow`: with the delays. `log`: what was downloaded, compressed. */
async function serve({ script, styles = '' }, edition, slow) {
  const folders = { ...FILES, '/index/': edition.index };
  const log = [];
  let line = Promise.resolve();
  const server = http2.createSecureServer(tls, async (request, response) => {
    try {
      const started = performance.now();
      const { pathname, search } = new URL(request.url, 'https://x');
      const prefix = Object.keys(folders).find((path) => pathname.startsWith(path));
      const index = pathname.match(/content\/search-index\/(\w+)\/$/)?.[1];
      let type = TYPES[extname(pathname)] ?? 'application/octet-stream';
      let body;
      if (pathname === '/') {
        type = 'text/html';
        body = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,">
          <script defer src="${script}" data-key="0" data-styles="${styles}" data-sodo-search="https://${request.authority}/" data-locale="en" crossorigin="anonymous"></script><button data-ghost-search>Search</button>`;
      } else if (prefix) body = await readFile(join(folders[prefix], normalize(pathname.slice(prefix.length))));
      else if (index) { type = 'application/json'; body = JSON.stringify({ [index]: edition.searchIndex[index] }); } else if (SERVICE && /^\/(\.search|service)\//.test(pathname)) {
        const answer = await fetch(`${SERVICE}${pathname}${search}`, { headers: { 'x-forwarded-host': request.authority, 'x-posts': String(edition.count) } });
        type = answer.headers.get('content-type');
        body = Buffer.from(await answer.arrayBuffer());
      } else return response.writeHead(404).end();
      // Pagefind's own files are compressed already.
      const sent = /octet-stream/.test(type) ? body : gzipSync(body, { level: 9 });
      if (pathname !== '/') log.push({ path: pathname, bytes: sent.length });
      // A file is there at once; a service needs its own time on top.
      if (slow) await wait(prefix ? LATENCY - (performance.now() - started) : LATENCY);
      response.writeHead(200, { 'content-type': type, ...(sent === body ? {} : { 'content-encoding': 'gzip' }) });
      for (let at = 0; at < sent.length; at += 4096) {
        const part = sent.subarray(at, at + 4096);
        // One line for all of them: what downloads at the same time shares it.
        if (slow) await (line = line.then(() => wait((part.length / BYTES_PER_SECOND) * 1000)));
        response.write(part);
      }
      response.end();
    } catch { response.destroy(); }
  });
  await new Promise((resolve) => server.listen(0, resolve));
  return { address: `https://localhost:${server.address().port}/`, log, close: () => server.close() };
}

/** In the page: when a visitor can type, and when the results are there. The same for both dialogs. */
const watch = () => {
  const sodo = () => document.querySelector('#sodo-search-root iframe')?.contentDocument;
  const ours = () => document.querySelector('sm-search[open]')?.shadowRoot;
  window.compare = {
    field: () => (sodo()?.querySelector('input') ?? ours()?.querySelector('input')),
    posts: () => [...(sodo()?.querySelectorAll('[aria-labelledby="sodo-search-posts-label"] a') ?? ours()?.querySelectorAll('[data-section-id="posts"] [data-part~="item"]') ?? [])],
    more: () => (sodo() ? [...sodo().querySelectorAll('button')].find((button) => /more/i.test(button.textContent)) : ours()?.querySelector('[data-section-id="posts"] [data-part="show-more"]')),
    answered: null,
  };
  document.addEventListener('sm-search:results', (event) => { window.compare.answered = event.detail.query; });
  window.compare.until = (test) => new Promise((resolve, reject) => {
    const look = () => (test() ? resolve(performance.now()) : requestAnimationFrame(look));
    setTimeout(() => reject(new Error('nothing after 15 seconds')), 15_000);
    look();
  });
  window.compare.canType = () => { const field = window.compare.field(); return !!field && field.getRootNode().activeElement === field; };
  /** Before typing: from the last letter to the results. Ghost's search answers as part of the keypress. */
  window.compare.watch = (query) => {
    const field = window.compare.field();
    let typed;
    field.addEventListener('input', () => { if (field.value === query) typed ??= performance.now(); });
    window.compare.waited = window.compare.until(() => typed && window.compare.posts().length && (sodo() || window.compare.answered === query)).then((shown) => shown - typed);
  };
};

const browser = await chromium.launch();
const newPage = async () => {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 } });
  // Pictures of the posts: no part of this, and on the site itself.
  await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const page = await context.newPage();
  await page.addInitScript(watch);
  return page;
};
const median = (numbers) => numbers.sort((a, b) => a - b)[Math.floor(numbers.length / 2)];
const isCode = ({ path }) => /^\/(lib|sodo|service)\/|\/pagefind(-worker)?\.js$|\/wasm/.test(path);
const sum = (files) => files.reduce((total, { bytes }) => total + bytes, 0);

async function measure(engine, edition) {
  const runs = [];
  for (const [first, next] of timed) {
    const { address, log, close } = await serve(engine, edition, true);
    const page = await newPage();
    await page.goto(address, { waitUntil: 'networkidle' });
    const atLoad = sum(log);
    const ready = await page.evaluate(async () => { const start = performance.now(); document.querySelector('button').click(); return await window.compare.until(window.compare.canType) - start; });
    const search = async (query) => {
      await page.evaluate((text) => window.compare.watch(text), query);
      await page.keyboard.press('Control+a');
      await page.keyboard.type(query, { delay: KEY_DELAY });
      return page.evaluate(() => window.compare.waited);
    };
    const firstResults = await search(first);
    await page.waitForLoadState('networkidle');
    const afterFirst = [...log];
    const nextResults = await search(next);
    await page.waitForLoadState('networkidle');
    runs.push({ ready, firstResults, nextResults, page: atLoad, code: sum(afterFirst.filter(isCode)) - atLoad, data: sum(afterFirst.filter((file) => !isCode(file))), next: sum(log) - sum(afterFirst) });
    await page.context().close();
    close();
  }
  return Object.fromEntries(Object.keys(runs[0]).map((key) => [key, Math.round(median(runs.map((run) => run[key])))]));
}

/** How many posts each query finds, all pages of them. */
async function quality(engine, edition) {
  const { address, close } = await serve(engine, edition, false);
  const found = {};
  for (const query of counted) {
    const page = await newPage();
    await page.goto(address, { waitUntil: 'networkidle' });
    await page.click('button');
    await page.waitForFunction(() => window.compare.canType());
    await page.waitForLoadState('networkidle');
    await page.keyboard.insertText(query);
    await page.waitForTimeout(1200);
    for (let i = 0; i < 40 && await page.evaluate(() => { const button = window.compare.more(); button?.click(); return !!button; }); i += 1) await page.waitForTimeout(150);
    found[query] = await page.evaluate(() => ({ posts: window.compare.posts().length }));
    await page.context().close();
  }
  close();
  return found;
}

const before = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : {};
const names = Object.keys(ENGINES);
/** One edition after the other, so that they don't slow each other down. */
const times = [];
for (const edition of editions) times.push(await Promise.all(names.map((name) => measure(ENGINES[name], edition))));
const found = await Promise.all(names.map((name) => quality(ENGINES[name], editions[0])));
await browser.close();

const medianWords = ({ posts }) => median(posts.map(({ text }) => text.split(' ').length));
const result = {
  site: new URL(address).hostname,
  words: medianWords(editions[0]),
  /** Posts that have these words, or longer ones that start with them, somewhere in the title or the text. */
  contain: Object.fromEntries(counted.map((query) => [query, editions[0].posts.filter(({ title, text }) => query.split(' ').every((word) => new RegExp(`\\b${word}`, 'i').test(`${title} ${text}`))).length])),
  found: { ...before.found, ...Object.fromEntries(names.map((name, i) => [name, found[i]])) },
  editions: editions.map((edition, i) => ({
    posts: edition.count,
    ghostIndex: gzipSync(JSON.stringify({ posts: edition.searchIndex.posts }), { level: 9 }).length,
    engines: { ...before.editions?.[i]?.engines, ...Object.fromEntries(names.map((name, at) => [name, times[i][at]])) },
  })),
};
await writeFile(OUT, `${JSON.stringify(result, null, 2)}\n`);
console.log(`Wrote ${OUT}`);
process.exit(0);
