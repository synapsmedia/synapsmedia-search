// The Pagefind adapter against real indexes, built here with the pagefind package and
// pagefindRecord(). The site is this test's own server; Ghost's search index is a fixture.
//   A. sections, badges, highlights, "Show more"; nothing loads before a visitor reaches
//      for search, the Ghost adapter is never downloaded, and no text for a word half typed;
//   B. Turkish typed without Turkish letters finds the word, shown in its own spelling;
//   C. metadata that isn't text (visibility, kind, image URLs) is not searched;
//   D. no index, or a broken one: Ghost's own search;
//   E. an index Pagefind made from HTML;
//   F. a site split into several indexes, named by indexes.json;
//   G. matches in the title, excerpt, tags and authors, and their order;
//   H. a site in a subdirectory, whose Ghost Admin is on another domain;
//   I. filters by year, tag and author, their suggestions, and newest first, in one index and several;
//   J. pages among the posts, and dates;
//   K. stop words: left out of a search that has other words, from a list or a function.
//
//   npm run build && node scripts/smoke-test-pagefind.mjs
import * as pagefind from 'pagefind';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { pagefindRecord, RECORD_FORMAT } from '../dist/pagefind-record.js';
import { withoutStopWords } from '../dist/stop-words.js';
import { GHOST_INDEX, GHOST_KEY, check, readDialog, startServer, trackBundles, type } from './test-server.mjs';

const INDEX = '/files/search-index/'; // any folder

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

// F: the same site in three indexes, each in a folder of its own. A word only one of them has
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

// G: "deniz" in the title, the excerpt, a tag, an author's name, and a few times in a text.
const WEIGHTED = [
  { kind: 'post', url: '/text/', title: 'Yaz', text: `Sabah deniz sakindi. ${'Kumsalda uzun uzun yürüdük. '.repeat(15)}Akşam deniz kabardı.` },
  { kind: 'post', url: '/author/', title: 'Kış', text: 'Kar yağdı.', authors: ['Deniz Kaya', 'Ada'] },
  { kind: 'post', url: '/tag/', title: 'Bahar', text: 'Çiçekler açtı.', tags: ['Deniz', 'Zeytinyağlılar'] },
  { kind: 'post', url: '/excerpt/', title: 'Güz', excerpt: 'Deniz üzerine', text: 'Yapraklar düştü ve günler kısaldı.' },
  { kind: 'post', url: '/title/', title: 'Uzun bir deniz yolculuğu üzerine notlar', text: 'Limandan çıktık. '.repeat(60) },
  ...Array.from({ length: 12 }, (_, i) => ({ kind: 'post', url: `/other-${i}/`, title: `Not ${i}`, text: `Başka bir konu, sayı ${i}.`, authors: ['Ada'], tags: ['Altın', 'A takımı'] })),
].map((source) => pagefindRecord({ language: 'tr', ...source }));
const weightedFiles = await buildIndex((index) => Promise.all(WEIGHTED.map((record) => index.addCustomRecord(record))));

// I: 30 posts about gardens, newest first, as one index and as three divided by date.
const FACE = '/content/images/jonas.png';
const DATED = [
  ...Array.from({ length: 30 }, (_, i) => ({
    kind: 'post', url: `/garden-${i}/`, title: `Garden ${i}`, text: `Notes about gardens, number ${i}, from the lab.`, image: '/content/images/2019/01/photo.png',
    // The first of January on the site's clock is still December elsewhere.
    publishedAt: i === 0 ? '2026-01-01T00:30:00.000+03:00' : `${2025 - Math.floor(i / 10)}-${String(10 - (i % 10)).padStart(2, '0')}-15T10:00:00.000+03:00`,
    tags: i % 2 ? ['Self-hosting'] : ['Themes', 'İpuçları'], authors: [i % 3 ? 'Jonas Weber' : 'Ada Işık'],
  })),
  { kind: 'post', url: '/lake/', title: 'A lake', text: 'About water.', publishedAt: '2022-05-05T10:00:00.000+03:00', tags: ['Water'], authors: ['Ada Işık'] },
  ...['Self-hosting', 'Themes', 'İpuçları', 'Water', 'Empty'].map((title) => ({ kind: 'tag', url: `/tag/${title}/`, title })),
  { kind: 'author', url: '/author/jonas/', title: 'Jonas Weber', image: FACE },
  { kind: 'author', url: '/author/ada/', title: 'Ada Işık' },
].map((source) => pagefindRecord({ language: 'en', ...source }));
const byYear = (year) => DATED.filter(({ filters }) => (year === '2026' ? !filters.year || filters.year[0] >= '2026' : filters.year?.[0] === year));
const datedFiles = await buildIndex((index) => Promise.all(DATED.map((record) => index.addCustomRecord(record))));
const YEARS = ['2026', '2025', '2024', '2023', '2022'];
const datedParts = { [`${INDEX}indexes.json`]: JSON.stringify({ indexes: YEARS.map((year) => `${year}/`) }) };
for (const year of YEARS) {
  const files = await buildIndex((index) => Promise.all(byYear(year).map((record) => index.addCustomRecord(record))));
  for (const [file, body] of Object.entries(files)) datedParts[file.replace(INDEX, `${INDEX}${year}/`)] = body;
}

// J: five pages and two posts with the same word. One page is as old as a post, and has a tag of its own.
// Then a page that is named after what others only mention, or have in their titles more than once.
const PAGED = [
  ...Array.from({ length: 5 }, (_, i) => ({ kind: 'page', url: `/page-${i}/`, title: `Page ${i}`, text: 'Our terrace.', publishedAt: '2025-03-01T10:00:00.000+03:00', tags: ['House'] })),
  { kind: 'post', url: '/new/', title: 'New', text: 'A terrace.', publishedAt: '2026-01-01T00:30:00.000+03:00' },
  { kind: 'post', url: '/old/', title: 'Old', text: 'A terrace too.', publishedAt: '2025-03-01T10:00:00.000+03:00', tags: ['Garden'] },
  { kind: 'page', url: '/privacy/', title: 'Privacy policy', text: `We keep an api and, somewhere else, a key. ${'Nothing to see here. '.repeat(20)}` },
  { kind: 'post', url: '/keys/', title: 'Protected api keys', text: 'An api key for each app.' },
  { kind: 'page', url: '/about/', title: 'About the people of the house', text: 'Who we are. '.repeat(30) },
  { kind: 'post', url: '/about-us/', title: 'All about us, about you', text: 'About, about, about.' },
].map((source) => pagefindRecord({ language: 'en', ...source }));
const pagedFiles = await buildIndex((index) => Promise.all(PAGED.map((record) => index.addCustomRecord(record))));

// K: the post a question is about doesn't have the question's words. The others have only those.
const ASKED = [
  { kind: 'post', url: '/trial/', title: 'Free trial', text: 'Try everything for 14 days.', publishedAt: '2025-03-01T10:00:00.000+03:00' },
  { kind: 'post', url: '/another/', title: 'Another trial', text: 'It is free, and there is a catch: trial by jury.', publishedAt: '2024-03-01T10:00:00.000+03:00' },
  ...Array.from({ length: 3 }, (_, i) => ({ kind: 'post', url: `/how-${i}/`, title: `How ${i}`, text: 'Is there a way to do this?' })),
].map((source) => pagefindRecord({ language: 'en', ...source }));
const askedFiles = await buildIndex((index) => Promise.all(ASKED.map((record) => index.addCustomRecord(record))));

const htmlFiles = await buildIndex((index) =>
  Promise.all([index.addHTMLFile({ url: '/plain/', content: '<html lang="en"><body><h1>Plain page</h1><p>Written by hand about gardens.</p></body></html>' })]));
await pagefind.close();

const page = (base, ghostUrl = `${base}/`, params = `?index=${INDEX}`, head = '') => `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><link rel="icon" href="data:,">
<script defer src="/dist/loader-pagefind.js${params}" data-key="${GHOST_KEY}" data-styles="" data-sodo-search="${ghostUrl}" data-locale="tr" crossorigin="anonymous"></script>${head}
</head><body><a data-ghost-search href="#">Ara</a></body></html>`;
const ghostFiles = Object.fromEntries(Object.entries(GHOST_INDEX).map(([kind, items]) =>
  [`/ghost/api/content/search-index/${kind}/`, JSON.stringify({ [kind]: items })]));

const browser = await chromium.launch();
const errors = [];

/** Opens the search of a site with these files. */
async function openSite(files, params, head) {
  const pages = { ...ghostFiles, ...files };
  const server = await startServer(pages);
  pages['/'] = page(server.base, undefined, params, head);
  const tab = await browser.newPage({ viewport: { width: 900, height: 800 } });
  tab.on('pageerror', (e) => errors.push(String(e)));
  const bundles = trackBundles(tab);
  const requests = [];
  tab.on('request', (request) => requests.push(new URL(request.url()).pathname));
  await tab.goto(`${server.base}/`, { waitUntil: 'networkidle' });
  const beforeSearch = requests.filter((p) => p.startsWith(INDEX) || p.startsWith('/ghost/'));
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
    links: [...root.querySelectorAll('[data-part~="item"]')].map((n) => n.getAttribute('href') ?? n.querySelector('a')?.getAttribute('href')),
    more: !!root.querySelector('[data-part="show-more"]'),
  };
});

try {
  console.log('0. records');
  const source = { kind: 'post', url: '/a/', title: 'A', language: 'en', tags: ['News', 'Old'], authors: ['Ada', 'Ben'] };
  const filtersFor = (filterBy) => { const { kind, visibility, ...rest } = pagefindRecord({ ...source, filterBy }).filters; return JSON.stringify(rest); };
  check(filtersFor() === '{"tag":["News","Old"],"author":["Ada","Ben"]}', 'filters: every tag and author', filtersFor());
  check(filtersFor({ tags: ['News'], authors: [] }) === '{"tag":["News"]}', 'only those in filterBy', filtersFor({ tags: ['News'], authors: [] }));
  check(filtersFor({ authors: ['Ben'] }) === '{"tag":["News","Old"],"author":["Ben"]}', 'filterBy with authors only leaves the tags', filtersFor({ authors: ['Ben'] }));
  const { meta } = pagefindRecord({ ...source, filterBy: { tags: [], authors: [] } });
  check(meta.tags === 'News, Old' && meta.authors === 'Ada, Ben', 'the others still find the post', meta);
  check(Number.isInteger(RECORD_FORMAT), 'RECORD_FORMAT is exported', RECORD_FORMAT);

  console.log('A. an index made with pagefindRecord()');
  const a = await openSite(siteFiles);
  check(a.beforeSearch.length === 0, 'nothing from the index or Ghost on page load', a.beforeSearch);
  const yasam = await a.search('yaşam');
  check(yasam.sections.length === 2 && yasam.items.length === 2, 'a tag and a post, each in its section', yasam);
  check(yasam.links.includes(`${a.base}/tag/yurtdisi/`) && yasam.links.includes(`${a.base}/gurbet/`), "paths resolved against the site's URL", yasam.links);
  check(yasam.badges.length === 1, 'the members-only badge', yasam.badges);
  check(yasam.items.some((t) => t.includes('<b>çalışmak</b>')), 'markup in the text is shown, not run', yasam.items);
  const author = await a.search('ayşe');
  check(author.links.join() === `${a.base}/author/ayse/`, 'an author', author);
  const aboutPage = await a.search('sahibini');
  check(aboutPage.links.join() === `${a.base}/hakkinda/`, 'a page', aboutPage);
  check(aboutPage.sections.join() === 'Yazılar ve Sayfalar', 'under a name for posts and pages', aboutPage.sections);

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
    await a.tab.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('[data-part="show-more"]').click());
    await a.tab.waitForTimeout(400);
    const { items } = await readDialog(a.tab);
    check(items.length === expected && new Set(items).size === expected, `"Show more": ${expected}`, items);
  }
  check(!(await details(a.tab)).more, 'no button after the last');
  check((await a.search('zzzqqq')).items.length === 0, 'no matches');

  // Letter by letter, as people type: "ka" finds other posts than "kahve".
  const typed = await openSite(siteFiles);
  await typed.tab.evaluate(() => {
    window.searches = [];
    document.addEventListener('sm-search:results', (event) => window.searches.push(event.detail.query));
  });
  await typed.tab.keyboard.type('kahve', { delay: 120 });
  await typed.tab.waitForFunction(() => window.searches.includes('kahve'));
  const searches = await typed.tab.evaluate(() => window.searches);
  const texts = typed.requests.filter((p) => p.endsWith('.pf_fragment')).length;
  check(searches.join() === 'kahve' && texts === 1, 'typed letter by letter: one search, and only the text it shows', { searches, texts });
  await typed.close();

  for (const query of ['aple', 'olmayan']) {
    const none = await a.search(query);
    check(none.items.length === 0, `${query}: not every page with an "${query[0]}"`, none.items);
  }
  check((await a.search('a')).items.length > 0, 'a, when typed, is a search');
  check(!a.bundles.includes('adapters/ghost.js'), 'the Ghost adapter is not downloaded', a.bundles);
  check(await a.tab.evaluate(() => document.querySelector('sm-search').adapter.name) === 'pagefind', "the adapter's name");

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

  console.log('D. no usable index');
  const missing = await openSite({});
  const fallback = await missing.search('ghost');
  check(!fallback.error && fallback.items.length > 0, "no index: Ghost's own search", fallback);
  check(await missing.tab.evaluate(() => document.querySelector('sm-search').adapter.name) === 'ghost', 'the name of the adapter that answered');
  await missing.close();
  const broken = await openSite(Object.fromEntries(Object.entries(siteFiles).filter(([p]) => !p.endsWith('.pf_fragment'))));
  const ghostTr = await broken.search('fil');
  check(!ghostTr.error && broken.bundles.includes('adapters/ghost.js'), "results that can't be loaded: Ghost's own search", ghostTr);
  check((await broken.search('ghost')).items.length > 0, 'for the rest of the visit');
  await broken.close();

  console.log("E. an index of a site's HTML");
  const f = await openSite(htmlFiles);
  const plain = await f.search('gardens');
  check(plain.links.join() === `${f.base}/plain/` && plain.items[0].startsWith('Plain page') && plain.marks.join() === 'gardens', 'listed as a post', plain);
  await f.close();

  console.log('F. several indexes');
  const g = await openSite(splitFiles);
  const everywhere = await g.search('elma');
  check(everywhere.items.length === 10 && everywhere.more, 'the first 10, from all of them', everywhere.items);
  for (let i = 0; i < 2; i += 1) {
    await g.tab.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('[data-part="show-more"]').click());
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

  console.log('G. title, excerpt, tags and authors');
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

  for (const [name, files] of [['one index', datedFiles], ['five, by date', datedParts]]) {
    console.log(`I. filters: ${name}`);
    const s = await openSite(files);
    const field = () => s.tab.evaluate(() => {
      const root = document.querySelector('sm-search').shadowRoot;
      const offer = root.querySelector('[data-part="filter-offer"]');
      return {
        offer: offer.hidden ? null : offer.querySelector('span').textContent,
        chips: [...root.querySelectorAll('[data-part~="filter"]')].map((chip) => chip.innerText.replace(/^#?\s+/, '')),
        faces: [...root.querySelectorAll('img[data-part~="filter-icon"]')].map((img) => new URL(img.src).pathname),
        value: root.querySelector('input').value,
        buttons: root.querySelectorAll('[data-part="item-filter"]').length,
        sort: root.querySelector('[data-part="sort"]')?.getAttribute('aria-pressed'),
      };
    });
    const answered = async (action) => {
      await s.tab.evaluate(() => { window.answered = new Promise((resolve) => document.addEventListener('sm-search:results', resolve, { once: true })); });
      await action();
      await s.tab.evaluate(() => window.answered);
      return { ...(await readDialog(s.tab)), ...(await details(s.tab)), ...(await field()) };
    };
    const press = (key) => answered(() => s.tab.keyboard.press(key));
    const clear = () => s.tab.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('[data-part="clear"]').click());
    const typed = async (query) => { await s.search(query); return { ...(await details(s.tab)), ...(await field()) }; };
    const numbers = (result) => result.links.map((link) => Number(link.match(/garden-(\d+)/)?.[1]));
    const inOrder = (list) => list.every((n, i) => !i || DATED[list[i - 1]].sort.date >= DATED[n].sort.date);

    check((await typed('gardens 2025')).offer === '2025 yılında yayımlananlar (9)', 'a year that has posts, with their number', await field());
    const year = await press('Tab');
    check(year.value === 'gardens' && year.chips.length === 1 && !year.more && numbers(year).length === 9 && numbers(year).every((n) => n > 0 && n < 10), 'accepted: only its posts', year);
    check((await typed('gardens 2026')).offer === '2026 (1)', "another: the year on the site's own clock", await field());
    const both = await press('Tab');
    check(both.chips.join() === '2025,2026' && both.links.length === 10, 'posts of either', both);
    check((await typed('gardens 2026')).offer === null, 'one that is chosen is not offered again');
    check((await typed('gardens web')).offer === 'Jonas Weber (6)', 'an author by the last name, counted within the years', await field());
    const author = await press('Tab');
    check(author.links.length === 6 && author.chips.length === 3 && author.faces.join() === FACE, 'and of the author, with the picture', author);
    await clear();
    check((await field()).chips.length === 0, 'the clear button removes the filters');

    for (const query of ['gardens 2019', 'gardens 2030', 'gardens empty', 'jonas', 'zzzqqq 2025', 'gardens lake']) check((await typed(query)).offer === null, `${query}: nothing to offer`, await field());
    check((await typed('gardens jonas weber')).offer === 'Jonas Weber (20)', "all the words of a name", await field());
    check((await press('Tab')).value === 'gardens', 'which leave the text');
    await clear();
    check((await typed('gardens ipuc')).offer === '#İpuçları (15)', 'a tag typed without Turkish letters', await field());
    check((await typed('gardens isik')).offer === 'Ada Işık (10)', 'and an author', await field());

    check((await typed('water')).buttons === 1 && (await typed('empty')).buttons === 0, 'the button on a tag with posts, not on one without');
    await s.search('self');
    const tag = await answered(() => s.tab.locator('sm-search [data-part="item-filter"]').click());
    check(tag.chips.join() === 'Self-hosting' && tag.value === '' && tag.links.length === 10 && tag.more, 'a filter without a query', tag);
    check(inOrder(numbers(tag)) && numbers(tag)[0] === 1, 'lists the newest first', numbers(tag));
    await s.tab.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('[data-part="show-more"]').click());
    await s.tab.waitForTimeout(400);
    const rest = numbers(await details(s.tab));
    check(rest.length === 15 && new Set(rest).size === 15 && inOrder(rest), '"Show more" goes on', rest);
    await clear();

    check((await typed('gardens')).sort === 'false', '"Newest first" at the posts');
    const newest = await answered(() => s.tab.locator('sm-search [data-part="sort"]').click());
    check(newest.sort === 'true' && numbers(newest)[0] === 0 && inOrder(numbers(newest)), 'sorts them by date', numbers(newest));
    check((await typed('photo')).links.length === 0, "still without matches in an image's address");
    check((await typed('lake')).links.join() === `${s.base}/lake/`, 'and without the nearest words of other indexes', await details(s.tab));
    await s.close();
  }
  console.log('J. pages, and dates');
  {
    const s = await openSite(pagedFiles);
    const parts = () => s.tab.evaluate(() => {
      const root = document.querySelector('sm-search').shadowRoot;
      return Object.fromEntries([...root.querySelectorAll('[data-section-id]')].map((section) => [section.dataset.sectionId, {
        links: [...section.querySelectorAll('[data-part~="item"]')].map((n) => new URL(n.href).pathname),
        name: section.querySelector('[data-part~="section-title"]').firstChild.textContent,
        dates: [...section.querySelectorAll('[data-part="item-date"]')].map((n) => `${n.dateTime} ${n.textContent}`),
        more: !!section.querySelector('[data-part="show-more"]'),
      }]));
    });
    await s.search('terrace');
    const both = await parts();
    check(Object.keys(both).join() === 'posts' && both.posts.links.length === 7 && new Set(both.posts.links).size === 7, 'posts and pages in one list', both);
    check(both.posts.name === 'Yazılar ve Sayfalar', 'its name says so', both.posts);
    check(both.posts.dates.length === 0, 'no dates, unless asked for', both.posts);
    await s.tab.evaluate(() => { document.querySelector('sm-search').config = { dates: 'show' }; });
    const dated = await parts();
    check(dated.posts.dates.includes("2026-01-01 1 Oca 2026") && dated.posts.dates.length === 2, "a post's date on the site's clock, none for pages", dated);

    await s.search('api key');
    check((await parts()).posts.links.join() === '/keys/,/privacy/', 'a page that matches less well comes after the post', await parts());
    for (const query of ['about', 'About the p', '"about"']) {
      await s.search(query);
      check((await parts()).posts.links.join() === '/about/,/about-us/' || (query === 'About the p' && (await parts()).posts.links[0] === '/about/'), `${query}: first the page whose title starts with it`, await parts());
    }
    await s.search('people');
    check((await parts()).posts.links[0] === '/about/', 'a page is found by another word of its title', await parts());

    const set = async (config, labels = {}) => {
      await s.tab.evaluate(([config, labels]) => { const el = document.querySelector('sm-search'); el.config = config; el.labels = labels; }, [config, labels]);
      await s.search('terrace');
      return (await parts()).posts;
    };
    const without = await set({ hiddenSections: ['pages'] });
    check(without.links.length === 2 && without.links.every((link) => !link.startsWith('/page-')) && without.name === 'Yazılar', 'without pages, when those are hidden', without);
    const own = await set({ hiddenSections: null }, { posts: 'Makaleler' });
    check(own.links.length === 7 && own.name === 'Makaleler', "the page's own name for posts stays", own);
    const both2 = await set({}, { postsAndPages: 'Her şey' });
    check(both2.name === 'Her şey', 'or its name for both', both2);
    await set({}, { posts: null, postsAndPages: null });

    await s.tab.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('[data-part="sort"]').click());
    await s.tab.waitForTimeout(400);
    check((await parts()).posts.links.join() === '/new/,/old/' && (await parts()).posts.name === 'Yazılar', 'newest first: posts only', await parts());

    for (const query of ['terrace 2025', 'terrace 2026', 'terrace 01']) {
      await s.search(query);
      check(!(await parts()).posts, `${query}: a date is not searched`, await parts());
    }
    await s.search('terrace 2025');
    await s.tab.keyboard.press('Tab');
    await s.tab.waitForTimeout(400);
    check(JSON.stringify(Object.keys(await parts())) === '["posts"]', 'next to a filter, posts only', await parts());
    await s.close();
  }
  {
    const s = await openSite({ ...datedFiles });
    await s.search('gardens 2025');
    await s.tab.keyboard.press('Tab');
    await s.tab.waitForTimeout(300);
    // Another adapter that can't filter, as after falling back to Ghost's search.
    const failed = await s.tab.evaluate(async () => {
      const { GhostAdapter } = await import('/dist/adapters/ghost.js');
      const el = document.querySelector('sm-search');
      const error = new Promise((resolve) => el.addEventListener('sm-search:error', (e) => resolve(String(e.detail.error)), { once: true }));
      el.adapter = new GhostAdapter({ adminUrl: location.origin, apiKey: 'x' });
      el.refresh();
      return error;
    });
    check(failed.includes('no filters') && (await readDialog(s.tab)).error, "Ghost's own search: an error, not results that ignore the filters", failed);
    await s.close();
  }

  console.log('K. stop words');
  const lists = JSON.parse(await readFile(new URL('../dist/stop-words.json', import.meta.url), 'utf8'));
  for (const [language, query, expected] of [
    ['en', 'how to import members', 'import members'], ['en', 'What is a newsletter credit?', 'newsletter credit?'], ['en', "What\u2019s new", 'new'],
    ['en', 'how do i', 'how do i'], ['en', 'the', 'the'], ['en', 'the &', 'the &'], ['en', '"the state of" the ghost', '"the state of" ghost'],
    ['en', 'rock & roll', 'rock & roll'], ['en', '  two  spaces ', '  two  spaces '], ['en', '', ''],
    ['tr', 'İÇİN savaş', 'savaş'], ['tr', 'NASIL mevlevî oluruz', 'mevlevî oluruz'], ['tr', 'nasil yapilir', 'yapilir'], ['tr', 'su faturası', 'su faturası'],
    ['de', 'Fu\u0308r Kinder', 'Kinder'], ['pt', 'São Paulo', 'São Paulo'],
  ]) check(withoutStopWords(query, lists[language]) === expected, `${language}: ${query} → ${expected}`, withoutStopWords(query, lists[language]));
  check(withoutStopWords('the garden', []) === 'the garden' && withoutStopWords('the garden', ['', ' ']) === 'the garden', 'no words: the query as it is');

  // Search ignores accents, so a word is only on a list when it means nothing without them either.
  const WORDS_WITH_A_MEANING = { en: 'us it who will not no', tr: 'su on kim', de: 'uber', fr: 'ete son vers car sur-mesure', it: 'sei stato', pt: 'sao nada' };
  for (const [language, words] of Object.entries(lists)) {
    const taken = (WORDS_WITH_A_MEANING[language] ?? '').split(' ').filter((word) => word && withoutStopWords(`${word} x`, words) !== `${word} x`);
    check(!taken.length && words.every((word) => word === word.normalize('NFC').toLowerCase()) && new Set(words).size === words.length, `${language}: ${words.length} words`, taken);
  }

  const titles = (result) => result.items.map((text) => text.slice(0, 7)).sort().join();
  {
    const plain = await openSite(askedFiles);
    check(titles(await plain.search('is there a free trial')) === 'Another', 'without a list, every word has to be in the post', await details(plain.tab));
    check(!plain.requests.some((p) => p.includes('/stop-words/')), 'and no list is downloaded');
    await plain.close();

    const s = await openSite(askedFiles, `?index=${INDEX}&stop-words=en-GB`);
    check(s.requests.filter((p) => p.includes('/stop-words/')).join() === '/dist/stop-words/en.js', '?stop-words=en-GB: the English list, and no other', s.requests);
    const asked = await s.search('Is there a FREE trial');
    check(titles(asked) === 'Another,Free tr' && asked.marks.every((mark) => /free|trial/i.test(mark)), 'finds the post without them, and only marks the other words', asked);
    check((await s.search('how is there')).items.length === 3, 'a search of nothing else is one for those words');
    await s.search('is there a trial 2025');
    const offer = await s.tab.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('[data-part="filter-offer"] span').textContent);
    check(offer.endsWith('(1)'), 'a filter is counted without them', offer);
    await s.tab.keyboard.press('Tab');
    await s.tab.waitForTimeout(400);
    const value = await s.tab.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('input').value);
    check(value === 'is there a trial' && titles(await readDialog(s.tab)) === 'Free tr', 'and the text stays as typed', { value, ...(await readDialog(s.tab)) });
    await s.close();
  }
  {
    const block = '<script type="application/json" data-sm-search-config>{ "options": { "stopWords": ["Is", "there", "a"] } }</script>';
    const s = await openSite(askedFiles, undefined, block);
    check(titles(await s.search('is there a free trial')) === 'Another,Free tr' && !s.requests.some((p) => p.includes('/stop-words/')), "the page's own words, in a JSON block", await details(s.tab));
    await s.close();
  }
  for (const [name, stopWords, expected] of [
    ['a function, waited for', "() => new Promise((resolve) => setTimeout(resolve, 600, ['is', 'there', 'a']))", 'Another,Free tr'],
    ['one that fails: a search without', "() => Promise.reject(new Error('offline'))", 'Another'],
    ['one that has none', '() => undefined', 'Another'],
    ['a language without a list', "'xx'", 'Another'],
  ]) {
    const s = await openSite(askedFiles);
    const found = await s.tab.evaluate(async ([index, code]) => {
      const { createAdapter } = await import('/dist/adapters/pagefind.js');
      const element = document.querySelector('sm-search');
      element.adapter = createAdapter({ index, stopWords: (0, eval)(`(${code})`) }, { siteUrl: location.origin, params: {} });
      return element.adapter.name;
    }, [INDEX, stopWords]);
    const result = await s.search('is there a free trial');
    check(found === 'pagefind' && !result.error && titles(result) === expected, name, result);
    await s.close();
  }

  // Ghost writes Ghost Admin's address on its tag: another origin, without CORS headers here.
  console.log('H. Ghost Admin on another domain');
  const h2 = await startServer(Object.fromEntries(Object.entries(siteFiles).map(([p, file]) => [`/blog${p}`, file])));
  const elsewhere = await startServer(ghostFiles);
  const warnings = [];
  const openBlog = async (server, html) => {
    const tab = await browser.newPage();
    tab.on('pageerror', (e) => errors.push(String(e)));
    tab.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
    await tab.route(`${server.base}/page/`, (route) => route.fulfill({ contentType: 'text/html', body: html }));
    await tab.goto(`${server.base}/page/`);
    await tab.click('[data-ghost-search]');
    await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
    await type(tab, 'fil');
    await tab.waitForTimeout(800);
    const result = { name: await tab.evaluate(() => document.querySelector('sm-search').adapter?.name), ...(await details(tab)) };
    await tab.close();
    return result;
  };
  const blog = await openBlog(h2, page(h2.base, `${elsewhere.base}/blog/`, `?index=${INDEX.slice(1)}`));
  check(blog.name === 'pagefind', "the index is read from the visitor's domain, in the subdirectory", blog);
  check(blog.links.length > 0 && blog.links.every((link) => link.startsWith(`${h2.base}/`)), 'results open there too', blog.links);

  const named = await openBlog(h2, page(h2.base, undefined, `?index=${h2.base}/blog${INDEX}&site-url=${elsewhere.base}/`));
  check(named.name === 'pagefind' && named.links[0]?.startsWith(`${elsewhere.base}/`), 'or on the site that ?site-url= names', named);
  const unnamed = await openBlog(h2, page(h2.base, undefined, ''));
  check(!unnamed.name && unnamed.links.length === 0 && warnings.some((text) => text.includes('?index=')), 'without ?index=, the console says what is missing', { unnamed, warnings });
  h2.close();
  elsewhere.close();
} finally {
  await browser.close();
}

if (errors.length) {
  console.error('page errors:', errors);
  throw new Error('uncaught page errors during the run');
}
console.log('\nPAGEFIND SMOKE TEST PASSED');
