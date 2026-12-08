// The Synaps Media adapter, started the way our search gateway's per-site loader does:
// a classic script in Ghost's sodoSearch.url that imports start.js and passes the
// site's settings (no window globals). The search API and Ghost are mocked.
//   A. settings given: site colours and labels, results with highlights, query + click
//      events; the Ghost adapter is never downloaded;
//   B. config null (search off for the site): Ghost's own search;
//   C. the search API fails: falls back to Ghost's own search.
//
//   npm run build && node scripts/smoke-test-synapsmedia.mjs
import { chromium } from 'playwright';
import { GHOST, GHOST_KEY, check, mockGhost, readDialog, startServer, trackBundles, type } from './test-server.mjs';

const API = 'https://search.example.test';
const SITE = 'site-key-1';

const CONFIG = {
  theme: 'light',
  labels: { searchPlaceholder: 'Search the archive' },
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

// What the gateway serves at /<siteKey>/loader.js (synaps-media-search-service src/loader.ts).
const gatewayLoader = (url) => {
  const config = url.searchParams.get('config') === 'null' ? null : CONFIG;
  const options = JSON.stringify({ siteKey: SITE, api: API, config });
  return `(function(){var s=document.currentScript;import(new URL("/dist/start.js",s.src).href).then(function(m){m.start({script:s,adapter:"synapsmedia",options:${options}})})})();`;
};

const server = await startServer({
  '/loader.js': gatewayLoader,
  '/': (url) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,">
<script defer src="/loader.js?config=${url.searchParams.get('config')}" data-key="${GHOST_KEY}" data-styles="" data-sodo-search="${GHOST}/" data-locale="en" crossorigin="anonymous"></script>
</head><body><a data-ghost-search href="#">Search</a></body></html>`,
});

const browser = await chromium.launch();
const errors = [];

async function openAndSearch({ query, config = 'on', apiStatus = 200 }) {
  const tab = await browser.newPage({ viewport: { width: 900, height: 800 } });
  tab.on('pageerror', (e) => errors.push(String(e)));
  const bundles = trackBundles(tab);
  const ghost = await mockGhost(tab);
  const events = [];
  const searches = [];
  await tab.route(`${API}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === `/${SITE}/events`) {
      events.push(JSON.parse(route.request().postData() || '{}'));
      return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    if (url.pathname === `/${SITE}/search`) {
      searches.push(url.searchParams.get('q'));
      return route.fulfill({ status: apiStatus, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(RESULT) });
    }
    return route.fulfill({ status: 404 });
  });
  await tab.goto(`${server.base}/?config=${config}`, { waitUntil: 'networkidle' });
  await tab.click('[data-ghost-search]');
  await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
  await type(tab, query);
  await tab.waitForTimeout(1000);
  return { tab, events, searches, bundles, ghost };
}

try {
  console.log('A. settings from the gateway');
  const a = await openAndSearch({ query: 'hostng' });
  const resultA = await readDialog(a.tab);
  check(!resultA.error && resultA.items.length === 1, 'one result from the search API', resultA);
  check(resultA.placeholder === 'Search the archive', "the site's labels", resultA.placeholder);
  check(resultA.colors.includes('--sm-search-bg: #ffffff') && resultA.colors.includes("theme='dark'"), "the site's colours, in the shadow root", resultA.colors);
  check(resultA.theme === 'light', "the site's theme", resultA.theme);
  check(resultA.badges.join() === 'Paid members only', 'badge from the visibility', resultA.badges);
  check(!a.bundles.includes('adapters/ghost.js'), 'the Ghost adapter is not downloaded', a.bundles);
  check(a.ghost.length === 0, 'no Ghost index requests', a.ghost);
  check(await a.tab.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelectorAll('mark').length) > 0, 'highlights');
  await a.tab.waitForTimeout(800); // the query event is debounced
  await a.tab.evaluate(() => {
    const link = document.querySelector('sm-search').shadowRoot.querySelector('[part~="item"]');
    link.addEventListener('click', (e) => e.preventDefault(), { once: true });
    link.click();
  });
  await a.tab.waitForTimeout(500);
  check(a.events.some((e) => e.type === 'query' && e.q === 'hostng' && e.hits === 1), 'a query event', a.events);
  check(a.events.some((e) => e.type === 'click' && e.tagSlug === 'news'), 'a click event', a.events);
  await a.tab.close();

  console.log('B. search off for the site');
  const b = await openAndSearch({ query: 'ghost', config: 'null' });
  const resultB = await readDialog(b.tab);
  check(!resultB.error && resultB.items.length > 0, "Ghost's own search answers", resultB.items);
  check(b.searches.length === 0 && b.events.length === 0, 'the search API is not called', { searches: b.searches, events: b.events });
  check(b.bundles.includes('adapters/ghost.js'), 'the Ghost adapter loads when needed', b.bundles);
  await b.tab.close();

  console.log('C. the search API fails');
  const c = await openAndSearch({ query: 'ghost', apiStatus: 503 });
  const resultC = await readDialog(c.tab);
  check(!resultC.error && resultC.items.length > 0, 'falls back to Ghost', resultC.items);
  await c.tab.close();
} finally {
  await browser.close();
  server.close();
}

if (errors.length) {
  console.error('page errors:', errors);
  throw new Error('uncaught page errors during the run');
}
console.log('\nSYNAPS MEDIA SMOKE TEST PASSED');
