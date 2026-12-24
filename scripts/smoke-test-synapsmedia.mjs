// The Synaps Media adapter as a site uses it: Ghost's sodoSearch.url points at
// loader-synapsmedia.js, and the search API is the site's own <site URL>/.search/.
// The search API and Ghost are mocked.
//   A. settings from /.search/config, fetched only once a visitor reaches for search:
//      site colours and labels, results with highlights, query + click events; the
//      Ghost adapter is never downloaded;
//   B. config null (search off for the site): Ghost's own search;
//   C. the search API fails: falls back to Ghost's own search;
//   D. the settings can't be had: Ghost's own search;
//   E. settings on the page (a JSON block): no config request;
//   F. search analytics off, the default: no events.
//
//   npm run build && node scripts/smoke-test-synapsmedia.mjs
import { chromium } from 'playwright';
import { GHOST, GHOST_KEY, check, mockGhost, readDialog, startServer, trackBundles, type } from './test-server.mjs';

const API = `${GHOST}/.search`;

const CONFIG = {
  theme: 'light',
  // A key of the old settings (searchPlaceholder) and one of ours (paidMembersOnly).
  labels: { searchPlaceholder: 'Search the archive', paidMembersOnly: 'For subscribers', untitledPost: '' },
  colors: {
    light: { bgPrimary: '#ffffff', bgSecondary: '#f5f5f5', textPrimary: '#111111', textSecondary: '#555555', borderColor: '#dddddd', accentColor: '#ff1a75', overlayBg: 'rgba(0,0,0,0.5)', highlightColor: '#ffe08a' },
    dark: { bgPrimary: '#111111', bgSecondary: '#222222', textPrimary: '#eeeeee', textSecondary: '#aaaaaa', borderColor: '#333333', accentColor: '#ff1a75', overlayBg: 'rgba(0,0,0,0.7)', highlightColor: '#806000' },
  },
};

const RESULT = {
  query: 'hostng',
  page: 1,
  totalHits: 1,
  totalPages: 1,
  posts: [{
    id: `post_${'b'.repeat(24)}`, type: 'post', url: 'https://example.test/g/', title: 'Ghost hosting',
    excerpt: 'Managed ghost hosting explained', visibility: 'paid',
    highlights: { title: [[6, 13]], excerpt: [[14, 21]] }, meta: { primaryTag: { slug: 'news', name: 'News' } },
  }],
  tags: [],
  authors: [],
};

// What Ghost writes for sodoSearch.url, plus (for E) a settings block in code injection.
const server = await startServer({
  '/': (url) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,">
<script defer src="/dist/loader-synapsmedia.js${url.searchParams.has('quiet') ? '' : '?events=true'}" data-key="${GHOST_KEY}" data-styles="" data-sodo-search="${GHOST}/" data-locale="en" crossorigin="anonymous"></script>
${url.searchParams.has('inline') ? `<script type="application/json" data-sm-search-config>${JSON.stringify({ options: { config: { labels: { searchPlaceholder: 'Inline settings' } } } })}</script>` : ''}
</head><body><a data-ghost-search href="#">Search</a></body></html>`,
});

const browser = await chromium.launch();
const errors = [];
const cors = { 'Access-Control-Allow-Origin': '*' }; // the test page isn't on the mocked site's origin

async function openAndSearch({ query, config = CONFIG, configStatus = 200, searchStatus = 200, page = '' }) {
  const tab = await browser.newPage({ viewport: { width: 900, height: 800 } });
  tab.on('pageerror', (e) => errors.push(String(e)));
  const bundles = trackBundles(tab);
  const ghost = await mockGhost(tab);
  const requests = [];
  const events = [];
  // Registered after mockGhost, so it wins for /.search/.
  await tab.route(`${API}/**`, async (route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname);
    if (url.pathname === '/.search/config') {
      return route.fulfill({ status: configStatus, contentType: 'application/json', headers: cors, body: JSON.stringify(config) });
    }
    if (url.pathname === '/.search/events') {
      events.push(JSON.parse(route.request().postData() || '{}'));
      return route.fulfill({ status: 204, headers: cors });
    }
    if (url.pathname === '/.search/search') {
      return route.fulfill({ status: searchStatus, contentType: 'application/json', headers: cors, body: JSON.stringify(RESULT) });
    }
    return route.fulfill({ status: 404, headers: cors });
  });
  await tab.goto(`${server.base}/${page}`, { waitUntil: 'networkidle' });
  const beforeSearch = [...requests];
  await tab.click('[data-ghost-search]');
  await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
  await type(tab, query);
  await tab.waitForTimeout(1000);
  return { tab, requests, beforeSearch, events, bundles, ghost };
}

const searches = (requests) => requests.filter((p) => p === '/.search/search');

try {
  console.log('A. settings from /.search/config');
  const a = await openAndSearch({ query: 'hostng' });
  const resultA = await readDialog(a.tab);
  check(a.beforeSearch.length === 0, 'nothing under /.search/ on page load', a.beforeSearch);
  check(a.requests.filter((p) => p === '/.search/config').length === 1, 'the settings, once', a.requests);
  check(!resultA.error && resultA.items.length === 1, 'one result from the search API', resultA);
  check(resultA.placeholder === 'Search the archive', "the site's labels", resultA.placeholder);
  check(resultA.colors.includes('--sm-search-bg: #ffffff') && resultA.colors.includes("theme='dark'"), "the site's colours, in the shadow root", resultA.colors);
  check(resultA.theme === 'light', "the site's theme", resultA.theme);
  check(resultA.badges.join() === 'For subscribers', "badge from the visibility, in the site's words", resultA.badges);
  check(!a.bundles.includes('adapters/ghost.js'), 'the Ghost adapter is not downloaded', a.bundles);
  check(a.ghost.length === 0, 'no Ghost index requests', a.ghost);
  check(await a.tab.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelectorAll('mark').length) > 0, 'highlights');
  await a.tab.evaluate(() => {
    const link = document.querySelector('sm-search').shadowRoot.querySelector('[part~="item"]');
    link.addEventListener('click', (e) => e.preventDefault(), { once: true });
    link.click();
  });
  await a.tab.waitForTimeout(500);
  check(a.events.length === 2, 'two events', a.events);
  check(a.events[0].type === 'query' && a.events[0].q === 'hostng' && a.events[0].hits === 1 && a.events[0].adapter === 'synapsmedia', 'a query event', a.events);
  check(a.events[1].type === 'click' && a.events[1].tagSlug === 'news' && a.events[1].kind === 'post', 'a click event', a.events);
  await a.tab.close();

  console.log('B. search off for the site');
  const b = await openAndSearch({ query: 'ghost', config: null });
  const resultB = await readDialog(b.tab);
  check(!resultB.error && resultB.items.length > 0, "Ghost's own search answers", resultB.items);
  check(searches(b.requests).length === 0, 'the search API is not called', b.requests);
  check(b.bundles.includes('adapters/ghost.js'), 'the Ghost adapter loads when needed', b.bundles);
  await b.tab.close();

  console.log('C. the search API fails');
  const c = await openAndSearch({ query: 'ghost', searchStatus: 503 });
  const resultC = await readDialog(c.tab);
  check(!resultC.error && resultC.items.length > 0, 'falls back to Ghost', resultC.items);
  check(c.events.length === 1 && c.events[0].adapter === 'ghost' && c.events[0].hits > 0, 'the event names what answered', c.events);
  await c.tab.close();

  console.log("D. the settings can't be had");
  const d = await openAndSearch({ query: 'ghost', configStatus: 503 });
  const resultD = await readDialog(d.tab);
  check(!resultD.error && resultD.items.length > 0, "Ghost's own search answers", resultD.items);
  check(searches(d.requests).length === 0, 'the search API is not called', d.requests);
  await d.tab.close();

  console.log('E. settings on the page');
  const e = await openAndSearch({ query: 'hostng', page: '?inline' });
  const resultE = await readDialog(e.tab);
  check(!e.requests.includes('/.search/config'), 'no config request', e.requests);
  check(resultE.placeholder === 'Inline settings', "the page's settings", resultE.placeholder);
  check(!resultE.error && resultE.items.length === 1, 'results from the search API', resultE);
  await e.tab.close();

  console.log('F. search analytics off');
  const f = await openAndSearch({ query: 'hostng', page: '?quiet' });
  check((await readDialog(f.tab)).items.length === 1 && f.events.length === 0, 'no events', f.events);
  check(!f.bundles.includes('analytics.js'), 'analytics.js is not downloaded', f.bundles);
  await f.tab.close();
} finally {
  await browser.close();
  server.close();
}

if (errors.length) {
  console.error('page errors:', errors);
  throw new Error('uncaught page errors during the run');
}
console.log('\nSYNAPS MEDIA SMOKE TEST PASSED');
