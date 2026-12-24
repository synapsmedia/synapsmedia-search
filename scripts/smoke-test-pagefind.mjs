// The Pagefind adapter against real indexes, built here with the pagefind package and
// pagefindRecord(). The site is this test's own server; Ghost's search index is a fixture.
//   A. sections, badges, highlights, "Show more"; nothing loads before a visitor reaches
//      for search, and the Ghost adapter is never downloaded;
//   B. Turkish typed without Turkish letters finds the word, shown in its own spelling;
//   C. metadata that isn't text (visibility, kind, image URLs) is not searched;
//   D. the site's settings apply; the index is used without them; `null` is Ghost's search;
//   E. no index, or a broken one: Ghost's own search;
//   F. an index Pagefind made from HTML;
//   G. a site split into several indexes, named by indexes.json;
//   H. matches in the title, excerpt, tags and authors, and their order;
//   I. search analytics, sent to an address of the page's choice.
//
//   npm run build && node scripts/smoke-test-pagefind.mjs
import * as pagefind from 'pagefind';
import { chromium } from 'playwright';
import { pagefindRecord } from '../dist/pagefind-record.js';
import { GHOST_INDEX, GHOST_KEY, check, readDialog, startServer, trackBundles, type } from './test-server.mjs';

const INDEX = '/.search/pagefind/';

async function buildIndex(add) {
  const { index, errors } = await pagefind.createIndex({});
  if (!index) throw new Error(errors.join('; '));
  const added = await add(index);
  const failed = added.flatMap((result) => result.errors);
  if (failed.length) throw new Error(failed.join('; '));
  const { files } = await index.getFiles();
  return Object.fromEntries(files.map((file) => [INDEX + file.path, Buffer.from(file.content)]));
}

const SITE = [
  {
    kind: 'post', url: '/gurbet/', title: 'Gurbet Yazısı', visibility: 'members', image: '/content/images/imgword.png',
    text: "Yurtdışında Yaşam. Almanya'da bir göçmen olarak <b>çalışmak</b>. Bugün hava ılık. İstanbul ve Iğdır arasında uzun bir yol.",
  },
  {
    kind: 'post', url: '/uzun/', title: 'Uzun', excerpt: 'Karpuzlu özet',
    text: `${'Kahve içmek üzerine bir deneme. '.repeat(20)}Sonunda bir fil geldi. ${'Yazı bitti artık. '.repeat(20)}`,
  },
  {
    kind: 'post', url: '/patlican/', title: 'Evde en kolay yoldan patlıcan nasıl közlenir',
    // The second match is over 30 words after the title's: Pagefind's excerpt, 30 words long, starts inside the title.
    text: `Önce közü\nhazırlayın. ${'Sabırla bekleyin. '.repeat(11)}Sonra patlıcan soyulur. ${'Yemek pişirmek üzerine notlar. '.repeat(20)}`,
  },
  { kind: 'page', url: '/hakkinda/', title: 'Hakkında', text: 'Bu sayfa sitenin sahibini anlatır. A harfi ve o kadınlar burada.' },
  { kind: 'tag', url: '/tag/yurtdisi/', title: 'Yurtdışında Yaşam' },
  { kind: 'author', url: '/author/ayse/', title: 'Ayşe Yılmaz', excerpt: 'Yazar' },
  ...Array.from({ length: 23 }, (_, i) => ({ kind: 'post', url: `/elma-${i}/`, title: `Elma ${i}`, text: `Bahçedeki elma ağacı, sayı ${i}.` })),
].map((source) => pagefindRecord({ language: 'tr', ...source }));

const siteFiles = await buildIndex((index) => Promise.all(SITE.map((record) => index.addCustomRecord(record))));

// G: the same site in three indexes, each in a folder of its own. A word only one of them has
// ("aplomb") must not bring in the others' nearest words ("AP" in "APIs").
const PARTS = ['b1', 'b2', 'b3'];
const splitFiles = { [`${INDEX}indexes.json`]: JSON.stringify({ indexes: PARTS.map((part) => `${part}/`) }) };
const EXTRA = [
  { kind: 'post', url: '/aplomb/', title: 'Aplomb', text: 'Elma ve aplomb üzerine.' },
  ...Array.from({ length: 14 }, (_, i) => ({ kind: 'post', url: `/api-${i}/`, title: `Not ${i}`, text: 'APIs ve başka şeyler.' })),
].map((source) => pagefindRecord({ language: 'tr', ...source }));
for (const [n, part] of PARTS.entries()) {
  const files = await buildIndex((index) =>
    Promise.all([...SITE, ...EXTRA].filter((_, i) => i % PARTS.length === n).map((record) => index.addCustomRecord(record))));
  for (const [file, body] of Object.entries(files)) splitFiles[file.replace(INDEX, `${INDEX}${part}/`)] = body;
}

// H: "deniz" in the title, the excerpt, a tag, an author's name, and a few times in a text.
const WEIGHTED = [
  { kind: 'post', url: '/text/', title: 'Yaz', text: `Sabah deniz sakindi. ${'Kumsalda uzun uzun yürüdük. '.repeat(15)}Akşam deniz kabardı.` },
  { kind: 'post', url: '/author/', title: 'Kış', text: 'Kar yağdı.', authors: ['Deniz Kaya', 'Ada'] },
  { kind: 'post', url: '/tag/', title: 'Bahar', text: 'Çiçekler açtı.', tags: ['Deniz', 'Zeytinyağlılar'] },
  { kind: 'post', url: '/excerpt/', title: 'Güz', excerpt: 'Deniz üzerine', text: 'Yapraklar düştü ve günler kısaldı.' },
  { kind: 'post', url: '/title/', title: 'Uzun bir deniz yolculuğu üzerine notlar', text: 'Limandan çıktık. '.repeat(60) },
  ...Array.from({ length: 12 }, (_, i) => ({ kind: 'post', url: `/other-${i}/`, title: `Not ${i}`, text: `Başka bir konu, sayı ${i}.`, authors: ['Ada'], tags: ['Altın', 'A takımı'] })),
].map((source) => pagefindRecord({ language: 'tr', ...source }));
const weightedFiles = await buildIndex((index) => Promise.all(WEIGHTED.map((record) => index.addCustomRecord(record))));

const htmlFiles = await buildIndex((index) =>
  Promise.all([index.addHTMLFile({ url: '/plain/', content: '<html lang="en"><body><h1>Plain page</h1><p>Written by hand about gardens.</p></body></html>' })]));
await pagefind.close();

const page = (base, params = '') => `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><link rel="icon" href="data:,">
<script defer src="/dist/loader-pagefind.js${params}" data-key="${GHOST_KEY}" data-styles="" data-sodo-search="${base}/" data-locale="tr" crossorigin="anonymous"></script>
</head><body><a data-ghost-search href="#">Ara</a></body></html>`;
const ghostFiles = Object.fromEntries(Object.entries(GHOST_INDEX).map(([kind, items]) =>
  [`/ghost/api/content/search-index/${kind}/`, JSON.stringify({ [kind]: items })]));

const browser = await chromium.launch();
const errors = [];

/** Opens the search of a site with these files. */
async function openSite(files, config, params) {
  const pages = { ...ghostFiles, ...files };
  if (config !== undefined) pages['/.search/config'] = JSON.stringify(config);
  const server = await startServer(pages);
  pages['/'] = page(server.base, params);
  const tab = await browser.newPage({ viewport: { width: 900, height: 800 } });
  tab.on('pageerror', (e) => errors.push(String(e)));
  const bundles = trackBundles(tab);
  const requests = [];
  tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
  await tab.goto(`${server.base}/`, { waitUntil: 'networkidle' });
  const beforeSearch = requests.filter((p) => p.startsWith('/.search/') || p.startsWith('/ghost/'));
  await tab.click('[data-ghost-search]');
  await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));

  const search = async (query) => {
    await tab.evaluate(() => {
      window.answered = new Promise((resolve) => {
        for (const event of ['results', 'error']) document.addEventListener(`sm-search:${event}`, () => resolve(event), { once: true });
      });
    });
    await type(tab, query);
    await tab.evaluate(() => window.answered);
    return { ...(await readDialog(tab)), ...(await details(tab)) };
  };
  return { tab, base: server.base, bundles, requests, beforeSearch, search, close: async () => { await tab.close(); server.close(); } };
}

const details = (tab) => tab.evaluate(() => {
  const root = document.querySelector('sm-search').shadowRoot;
  return {
    marks: [...root.querySelectorAll('mark')].map((n) => n.textContent),
    links: [...root.querySelectorAll('[part~="item"]')].map((n) => n.getAttribute('href') ?? n.querySelector('a')?.getAttribute('href')),
    more: !!root.querySelector('[part="show-more"]'),
  };
});

try {
  console.log('A. an index made with pagefindRecord()');
  const a = await openSite(siteFiles);
  check(a.beforeSearch.length === 0, 'nothing under /.search/ or from Ghost on page load', a.beforeSearch);
  const yasam = await a.search('yaşam');
  check(yasam.sections.length === 2 && yasam.items.length === 2, 'a tag and a post, each in its section', yasam);
  check(yasam.links.includes(`${a.base}/tag/yurtdisi/`) && yasam.links.includes(`${a.base}/gurbet/`), "paths resolved against the site's URL", yasam.links);
  check(yasam.badges.length === 1, 'the members-only badge', yasam.badges);
  check(yasam.items.some((t) => t.includes('<b>çalışmak</b>')), 'markup in the text is shown, not run', yasam.items);
  const author = await a.search('ayşe');
  check(author.links.join() === `${a.base}/author/ayse/`, 'an author', author);
  const aboutPage = await a.search('sahibini');
  check(aboutPage.links.join() === `${a.base}/hakkinda/`, 'a page, among the posts', aboutPage);

  const deep = await a.search('fil');
  check(deep.items.length === 1 && deep.marks.join() === 'fil', 'a word deep in the text, its punctuation unmarked', deep);
  check(/^Uzun\s*\.\.\..{0,40}fil/.test(deep.items[0]), 'the excerpt starts near the match', deep.items);
  const summary = await a.search('karpuzlu');
  check(summary.items[0]?.startsWith('UzunKarpuzlu özet.') && summary.marks.join() === 'Karpuzlu', "a match in the page's own excerpt shows it", summary);
  const byTitle = await a.search('uzun');
  check(byTitle.items.some((t) => /^UzunKarpuzlu özet\. Kahve/.test(t)), "a match in the title: the excerpt doesn't repeat it", byTitle.items);

  const partTitle = await a.search('patlıcan');
  check(partTitle.items.length === 1 && partTitle.items[0].includes('közlenirÖnce közü hazırlayın.'), 'nor the end of it', partTitle.items);

  const fragments = () => a.requests.filter((p) => p.endsWith('.pf_fragment')).length;
  const before = fragments();
  const apples = await a.search('elma');
  check(apples.items.length === 10 && apples.more, 'the first 10 of 23', apples.items.length);
  check(fragments() - before === 10, 'only their text is downloaded', fragments() - before);
  for (const expected of [20, 23]) {
    await a.tab.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('[part="show-more"]').click());
    await a.tab.waitForTimeout(400);
    const { items } = await readDialog(a.tab);
    check(items.length === expected && new Set(items).size === expected, `"Show more": ${expected}`, items);
  }
  check(!(await details(a.tab)).more, 'no button after the last');
  check((await a.search('zzzqqq')).items.length === 0, 'no matches');
  for (const query of ['aple', 'olmayan']) {
    const none = await a.search(query);
    check(none.items.length === 0, `${query}: not every page with an "${query[0]}"`, none.items);
  }
  check((await a.search('a')).items.length > 0, 'a, when typed, is a search');
  check(!a.bundles.includes('adapters/ghost.js'), 'the Ghost adapter is not downloaded', a.bundles);

  console.log('B. Turkish without Turkish letters');
  for (const [query, ...marks] of [
    ['yurtdisinda', 'Yurtdışında'], ['yurtdis', 'Yurtdışında'], ['yurtdışında', 'Yurtdışında'], ['YURTDIŞINDA', 'Yurtdışında'],
    ['yasam', 'Yaşam'], ['gocmen', 'göçmen'], ['ilik', 'ılık'], ['kadın', 'kadınlar'], ['kadin', 'kadınlar'], ['istanbul igdir', 'İstanbul', 'Iğdır'],
  ]) {
    const result = await a.search(query);
    const found = result.links.includes(`${a.base}/${query.startsWith('kad') ? 'hakkinda' : 'gurbet'}/`);
    // Title marks cover the typed prefix; the excerpt marks whole words.
    check(found && marks.every((mark) => result.marks.includes(mark)), `${query} → ${marks.join(', ')}`, result);
    if (result.items.some((text) => text.includes('\u033c'))) check(false, "the index's mark is not shown", result.items);
  }
  check((await a.search('yazisi')).items[0]?.startsWith('Gurbet Yazısı'), 'yazisi → a title');

  console.log('C. metadata is not searched');
  for (const query of ['members', 'post', 'imgword', 'images', 'png']) {
    const result = await a.search(query);
    check(!result.error && result.items.length === 0, `${query} finds nothing`, result.items);
  }
  await a.close();

  console.log("D. the site's settings");
  check(a.requests.filter((p) => p === '/.search/config').length === 1, 'asked for once; without them search works (A)', a.requests);
  const d = await openSite(siteFiles, { theme: 'dark', labels: { searchPlaceholder: 'Arşivde ara' } });
  const settings = await d.search('fil');
  check(settings.placeholder === 'Arşivde ara' && settings.theme === 'dark' && settings.items.length === 1, 'applied', settings);
  await d.close();
  const off = await openSite(siteFiles, null);
  check((await off.search('ghost')).items.length > 0 && off.bundles.includes('adapters/ghost.js'), "null: Ghost's own search");
  await off.close();

  console.log('E. no usable index');
  const missing = await openSite({});
  const fallback = await missing.search('ghost');
  check(!fallback.error && fallback.items.length > 0, "no index: Ghost's own search", fallback);
  await missing.close();
  const broken = await openSite(Object.fromEntries(Object.entries(siteFiles).filter(([p]) => !p.endsWith('.pf_fragment'))));
  const ghostTr = await broken.search('fil');
  check(!ghostTr.error && broken.bundles.includes('adapters/ghost.js'), "results that can't be loaded: Ghost's own search", ghostTr);
  check((await broken.search('ghost')).items.length > 0, 'for the rest of the visit');
  await broken.close();

  console.log("F. an index of a site's HTML");
  const f = await openSite(htmlFiles);
  const plain = await f.search('gardens');
  check(plain.links.join() === `${f.base}/plain/` && plain.items[0].startsWith('Plain page') && plain.marks.join() === 'gardens', 'listed as a post', plain);
  await f.close();

  console.log('G. several indexes');
  const g = await openSite(splitFiles);
  const everywhere = await g.search('elma');
  check(everywhere.items.length === 10 && everywhere.more, 'the first 10, from all of them', everywhere.items);
  for (let i = 0; i < 2; i += 1) {
    await g.tab.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('[part="show-more"]').click());
    await g.tab.waitForTimeout(400);
  }
  const all = await details(g.tab);
  check(new Set(all.links).size === 24 && !all.more, '24 pages in all, each once', all.links);
  const one = await g.search('aplomb');
  check(one.links.join() === `${g.base}/aplomb/` && !one.more, "a word in one index: not the others' nearest words", one.links);
  const turkish = await g.search('yurtdisinda');
  check(turkish.sections.length === 2 && turkish.links.includes(`${g.base}/gurbet/`), 'sections across indexes', turkish);
  check(g.requests.filter((p) => p.includes('/wasm.')).length === 1, 'Pagefind itself is downloaded once', g.requests.filter((p) => p.includes('/wasm.')));
  check(!g.bundles.includes('adapters/ghost.js'), 'the Ghost adapter is not downloaded', g.bundles);
  await g.close();
  const partial = await openSite(Object.fromEntries(Object.entries(splitFiles).filter(([p]) => !p.startsWith(`${INDEX}b2/`))));
  check((await partial.search('ghost')).items.length > 0 && partial.bundles.includes('adapters/ghost.js'), "one of them missing: Ghost's own search");
  await partial.close();

  console.log('H. title, excerpt, tags and authors');
  const h = await openSite(weightedFiles);
  const paths = (result) => result.links.map((link) => link.slice(h.base.length));
  const ranked = await h.search('deniz');
  check(ranked.links.length === 5 && paths(ranked)[0] === '/title/', 'a title match first, even in a long post', paths(ranked));
  check(['/excerpt/', '/tag/'].every((path) => paths(ranked).indexOf(path) < paths(ranked).indexOf('/text/')), 'the excerpt and tags before a mention in the text', paths(ranked));
  const tagged = await h.search('zeytinyaglilar');
  check(paths(tagged).join() === '/tag/' && !/zeytin/i.test(tagged.items[0]), "a tag finds its post, and doesn't show up in the excerpt", tagged);
  check(paths(await h.search('deniz kaya')).join() === '/author/', 'an author finds their post');
  check((await h.search('altinlar')).items.length === 10, 'a tag with another ending');
  check((await h.search('aple')).items.length === 0, "aple: not every post with a tag that starts with an \"A\"");
  await h.close();

  console.log('I. search analytics');
  const opened = async (files) => {
    const site = await openSite(files, undefined, '?events=/collect');
    const events = [];
    await site.tab.route('**/collect', (route) => {
      events.push(route.request().postDataJSON());
      return route.fulfill({ status: 204 });
    });
    return { ...site, events };
  };
  const i = await opened(siteFiles);
  await i.search('ghost');
  await i.search('gurbet');
  await i.tab.waitForTimeout(800);
  check(i.events.length === 1 && i.events[0].q === 'gurbet' && i.events[0].hits === 1 && i.events[0].adapter === 'pagefind', 'one query, the one the visitor settled on', i.events);
  await i.tab.evaluate(() => {
    document.querySelector('sm-search').addEventListener('sm-search:select', (e) => e.preventDefault());
    document.querySelector('sm-search').shadowRoot.querySelector('[part~="item"]').click();
  });
  await i.tab.waitForTimeout(300);
  check(i.events.length === 2 && i.events[1].type === 'click' && i.events[1].url === `${i.base}/gurbet/`, 'the result that was opened', i.events);
  await i.close();
  const j = await opened({});
  await j.search('zzz');
  await j.tab.waitForTimeout(800);
  check(j.events.length === 1 && j.events[0].adapter === 'ghost' && j.events[0].hits === 0, "no index: the event says Ghost's search answered", j.events);
  await j.close();
} finally {
  await browser.close();
}

if (errors.length) {
  console.error('page errors:', errors);
  throw new Error('uncaught page errors during the run');
}
console.log('\nPAGEFIND SMOKE TEST PASSED');
