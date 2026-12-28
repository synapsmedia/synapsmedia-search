// The loaders, built (dist/), in a browser, with Ghost's Content API mocked:
//   1. Ghost's sodoSearch.url → loader-ghost.js: nothing but the loader until a visitor
//      shows intent; Turkish strings from the locale pack; settings in the query string.
//   2. Code injection on a page that still runs sodo-search: ours opens on a click,
//      Cmd/Ctrl+K and #/search; sodo never opens and never downloads its index.
//   3. loader.js without an adapter: the page sets one in `sm-search:ready`; its JSON
//      block and its own labels win over the locale pack; a property set before the
//      bundle loaded is kept.
//   4. An adapter of the site's own, named by its URL: its options and what it knows of the
//      page, its highlights, and the settings it brings, below the page's own.
//   5. Ghost's search without the posts a filter finds (?exclude=).
//   6. The JSON block above and below a loader that isn't deferred: the same result, also for
//      a click while the page still loads, and for `#/search`, which can stay sodo's.
//
//   npm run build && node scripts/smoke-test-loader.mjs
import { chromium } from 'playwright';
import { GHOST, GHOST_KEY, check, mockGhost, readDialog, startServer, trackBundles, type } from './test-server.mjs';

const head = (lang = 'en') => `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><link rel="icon" href="data:,">`;

// What Ghost writes for sodoSearch.url (ghost_head.js), here pointing at our loader.
const ghostTag = (src) =>
  `<script defer src="${src}" data-key="${GHOST_KEY}" data-styles="" data-sodo-search="${GHOST}/" data-locale="tr" crossorigin="anonymous"></script>`;

// Behaves like @tryghost/sodo-search's listeners (apps/sodo-search/src/app.tsx), counting what it does.
const FAKE_SODO = `(function () {
  var tag = document.currentScript;
  window.__sodo = { opens: 0, index: 0 };
  var trigger = function (e) { return e.target instanceof Element && e.target.closest('[data-ghost-search]'); };
  var open = function () { window.__sodo.opens++; };
  var isSearch = function () { var p = location.hash.slice(1).split('?')[0]; return p === '/search' || p === '/search/'; };
  var intent = function (e) {
    if (!trigger(e)) return;
    window.__sodo.index++;
    fetch(tag.dataset.sodoSearch + 'ghost/api/content/search-index/posts/?key=' + tag.dataset.key + '&sodo=1').catch(function () {});
  };
  if (isSearch()) open();
  document.addEventListener('click', function (e) { if (trigger(e)) { e.preventDefault(); open(); } }, true);
  document.addEventListener('pointerover', intent, true);
  document.addEventListener('focusin', intent, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'k' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); open(); } });
  window.addEventListener('hashchange', function () { if (isSearch()) open(); });
})();`;

// Code injection with a JSON block, above or below our loader.
const withBlock = (order, settings) => {
  const loader = '<script src="/dist/loader-ghost.js"></script>';
  const block = `<script type="application/json" data-sm-search-config>${settings}</script>`;
  return `${head()}${ghostTag('/fake-sodo.js')}</head><body>
    <button data-ghost-search>Search</button><button class="find">Find</button>
    ${order === 'above' ? block + loader : `${loader}<script src="/slow.js"></script>${block}`}</body></html>`;
};
const BLOCK = JSON.stringify({ locale: 'de', labels: { cancel: 'Weg' }, config: { theme: 'dark' }, triggers: { selector: '.find', hotkey: false } });

const server = await startServer({
  '/block-above': withBlock('above', BLOCK),
  '/block-below': withBlock('below', BLOCK),
  '/hash-above': withBlock('above', '{ "triggers": { "hashRouting": false } }'),
  '/hash-below': withBlock('below', '{ "triggers": { "hashRouting": false } }'),
  '/hash-ours': withBlock('below', '{}'),
  '/broken-block': withBlock('below', '{ "locale": '),
  '/early-click': withBlock('below', '{ "labels": { "cancel": "Weg" } }'),
  '/sodo-url': `${head()}${ghostTag('/dist/loader-ghost.js?theme=auto')}</head><body>
    <button data-ghost-search>Search</button></body></html>`,
  '/exclude': `${head()}${ghostTag('/dist/loader-ghost.js?exclude=tag:hash-no-search')}</head><body>
    <button data-ghost-search>Search</button></body></html>`,
  '/fake-sodo.js': FAKE_SODO,
  // Ghost writes the search tag, then code injection; sodo's tag is deferred, ours isn't.
  '/takeover': `${head()}${ghostTag('/fake-sodo.js')}
    <script src="/dist/loader-ghost.js"></script></head><body>
    <a href="#" data-ghost-search>Search</a><p style="height:2000px">page</p></body></html>`,
  '/no-adapter': `${head()}<script defer src="/dist/loader.js"></script>
    <script type="application/json" data-sm-search-config>{ "locale": "tr", "labels": { "searchPlaceholder": "Arşivde ara" } }</script>
    </head><body><button data-sm-search>Search</button><sm-search></sm-search>
    <script>
      document.querySelector('sm-search').config = { theme: 'dark' };
      document.addEventListener('sm-search:ready', function (e) {
        e.target.labels = { cancel: 'Kapat' };
        e.target.adapter = {
          search: function (q) {
            return Promise.resolve({ query: q, sections: [{ id: 'posts', items: [{ id: 'x1', type: 'post', url: '#x', title: 'Custom ' + q, visibility: 'paid' }] }] });
          },
        };
      });
    </script></body></html>`,
  '/own-adapter': `${head()}${ghostTag('/dist/loader.js?adapter=/own-adapter.js&page-size=3')}
    <script type="application/json" data-sm-search-config>{ "options": { "greeting": "Hi" }, "labels": { "cancel": "Kapat" } }</script>
    </head><body><button data-ghost-search>Search</button></body></html>`,
  '/own-adapter.js': `export const createAdapter = (options, env) => ({
    name: 'own',
    async init({ element }) {
      element.setSiteSettings({
        labels: { searchPlaceholder: 'Search the archive', paidMembersOnly: 'For subscribers', cancel: 'Close', untitled: '' },
        config: { theme: 'light', colors: { light: { bg: '#ffffff' }, dark: { bg: '#112233' } } },
      });
    },
    async search(query) {
      const title = [options.greeting, env.adminUrl, env.siteUrl, env.contentApiKey, env.locale, env.params.pageSize].join(' ');
      return { query, sections: [{ id: 'posts', items: [
        { id: 'x1', type: 'post', url: '#x', title, visibility: 'paid', highlights: { title: [[0, 2]] } },
        { id: 'x2', type: 'post', url: '#y', title: '' },
      ] }] };
    },
  });`,
});

const browser = await chromium.launch();
const errors = [];
const newTab = async () => {
  const tab = await browser.newPage({ viewport: { width: 900, height: 800 } });
  tab.on('pageerror', (e) => errors.push(String(e)));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return tab;
};

try {
  console.log('1. sodoSearch.url → loader-ghost.js');
  {
    const tab = await newTab();
    const ghost = await mockGhost(tab);
    const bundles = trackBundles(tab);
    await tab.goto(`${server.base}/sodo-url`, { waitUntil: 'networkidle' });
    check(bundles.join() === 'loader-ghost.js', 'only the loader loads with the page', bundles);

    await tab.hover('[data-ghost-search]');
    await tab.waitForFunction(() => !!customElements.get('sm-search'));
    await tab.waitForLoadState('networkidle');
    for (const file of ['search.js', 'adapters/ghost.js', 'locales/tr.js']) check(bundles.includes(file), `hovering loads ${file}`, bundles);
    check(!bundles.some((f) => f.startsWith('adapters/pagefind')), 'no other adapter loads', bundles);
    check(ghost.length === 0, "Ghost's index waits for the dialog to open", ghost);

    await tab.click('[data-ghost-search]');
    await type(tab, 'ghost');
    await tab.waitForTimeout(400);
    const dialog = await readDialog(tab);
    check(dialog.open, 'a click opens the dialog');
    check(dialog.placeholder === 'Yazıları, etiketleri ve yazarları ara', 'Turkish placeholder', dialog.placeholder);
    check(dialog.sections.join() === 'Yazarlar,Etiketler,Yazılar', 'Turkish section names', dialog.sections);
    check(dialog.items.length === 4, 'author, tag and two posts', dialog.items);
    check(dialog.badges.join() === 'Yalnızca üyelere', 'Turkish members-only badge', dialog.badges);
    check(dialog.theme === 'auto', 'theme from the loader URL (?theme=auto)', dialog.theme);
    await tab.close();
  }

  console.log('2. code injection takes over from sodo-search');
  {
    const tab = await newTab();
    const ghost = await mockGhost(tab);
    await tab.goto(`${server.base}/takeover#/search`, { waitUntil: 'networkidle' });
    await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
    let sodo = await tab.evaluate(() => window.__sodo);
    check(sodo.opens === 0, '#/search opens ours, not sodo', sodo);
    check(!(await tab.evaluate(() => location.hash)), 'the #/search hash is cleared');

    await tab.keyboard.press('Escape');
    await tab.hover('[data-ghost-search]');
    await tab.click('[data-ghost-search]');
    await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
    await tab.keyboard.press('Escape');
    await tab.keyboard.press('Control+k');
    await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
    await type(tab, 'hosting');
    await tab.waitForTimeout(400);
    const dialog = await readDialog(tab);
    sodo = await tab.evaluate(() => window.__sodo);
    check(sodo.opens === 0 && sodo.index === 0, 'sodo never opens or loads its index', sodo);
    check(!ghost.some((r) => r.includes('sodo=1')), 'no index request from sodo', ghost);
    check(ghost.some((r) => r.includes(`key=${GHOST_KEY}`)), "ours uses the key from Ghost's tag", ghost);
    check(dialog.items.some((i) => i.includes('Ghost hosting explained')), 'results from Ghost', dialog.items);
    check(dialog.sections.includes('Yazılar'), "locale from Ghost's tag (tr)", dialog.sections);
    await tab.close();
  }

  console.log('3. loader.js without an adapter');
  {
    const tab = await newTab();
    const bundles = trackBundles(tab);
    await tab.goto(`${server.base}/no-adapter`, { waitUntil: 'networkidle' });
    await tab.click('[data-sm-search]');
    await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
    await type(tab, 'foo');
    await tab.waitForTimeout(500);
    const dialog = await readDialog(tab);
    check(!bundles.some((f) => f.startsWith('adapters/')), 'no adapter bundle loads', bundles);
    check(dialog.items.length === 1 && dialog.items[0].startsWith('Custom foo'), "the page's adapter answers", dialog.items);
    check(dialog.badges.join() === 'Yalnızca ücretli üyelere', 'badge from the visibility, in Turkish', dialog.badges);
    check(dialog.placeholder === 'Arşivde ara', 'label from the JSON block beats the locale pack', dialog.placeholder);
    check(dialog.cancel === 'Kapat', 'label set in sm-search:ready', dialog.cancel);
    check(dialog.sections.join() === 'Yazılar', 'other strings from the locale pack', dialog.sections);
    check(dialog.theme === 'dark', 'config set before the bundle loaded is kept', dialog.theme);
    await tab.close();
  }

  console.log("4. an adapter of the site's own, by URL");
  {
    const tab = await newTab();
    const bundles = trackBundles(tab);
    await tab.goto(`${server.base}/own-adapter`, { waitUntil: 'networkidle' });
    await tab.click('[data-ghost-search]');
    await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
    await type(tab, 'foo');
    await tab.waitForTimeout(500);
    const dialog = await readDialog(tab);
    check(!bundles.some((f) => f.startsWith('adapters/')), 'no adapter bundle loads', bundles);
    check(await tab.evaluate(() => document.querySelector('sm-search').adapter.name) === 'own', "the adapter's name");
    check(dialog.items[0]?.startsWith(`Hi ${GHOST} ${server.base} ${GHOST_KEY} tr 3`), "its options, Ghost's tag, and the site's own address", dialog.items);
    check((await tab.evaluate(() => [...document.querySelector('sm-search').shadowRoot.querySelectorAll('mark')].map((n) => n.textContent))).join() === 'Hi', 'its highlights');
    check(dialog.placeholder === 'Search the archive', "the site's labels beat the locale pack", dialog.placeholder);
    check(dialog.cancel === 'Kapat', "the page's labels beat the site's", dialog.cancel);
    check(dialog.badges.join() === 'For subscribers', "badge from the visibility, in the site's words", dialog.badges);
    check(!!dialog.items[1]?.trim(), 'an empty label keeps the default (untitled)', dialog.items);
    check(dialog.theme === 'light', "the site's theme", dialog.theme);
    check(dialog.colors.includes('--_sms-bg: #ffffff') && dialog.colors.includes('#112233'), "the site's colours, in the shadow root", dialog.colors);
    await tab.close();
  }

  console.log('5. posts left out of Ghost\'s search');
  for (const [ids, titles, message] of [
    [['p1'], ['Members ghost stories'], 'the post the filter finds is not a result'],
    [['x9', 'p2'], ['Ghost hosting explained'], 'nor one on the second page of what it finds'],
    [undefined, ['Ghost hosting explained', 'Members ghost stories'], 'without an answer, every post is'],
  ]) {
    const tab = await newTab();
    if (!ids) errors.expected = /404/;
    const ghost = await mockGhost(tab, { 'tag:hash-no-search': ids });
    await tab.goto(`${server.base}/exclude`, { waitUntil: 'networkidle' });
    await tab.click('[data-ghost-search]');
    await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
    await type(tab, 'ghost');
    await tab.waitForTimeout(400);
    const { items } = await readDialog(tab);
    const posts = items.slice(2); // after the author and the tag
    check(posts.length === titles.length && titles.every((title, i) => posts[i].startsWith(title)), message, items);
    check(ghost.filter((url) => url.includes('/content/posts/')).length === (ids?.length ?? 1), 'one request per 100 of them', ghost);
    await tab.close();
  }

  console.log("6. the JSON block above and below a loader that isn't deferred");
  // slow.js, between the loader and the block, holds the parser: long enough to click meanwhile.
  const slowTab = async (delay = 100) => {
    const tab = await newTab();
    await mockGhost(tab);
    await tab.route('**/slow.js', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, delay));
      await route.fulfill({ contentType: 'text/javascript', body: '' });
    });
    return tab;
  };
  const isOpen = (tab) => tab.evaluate(() => !!document.querySelector('sm-search')?.hasAttribute('open'));
  for (const order of ['above', 'below']) {
    const tab = await slowTab();
    const bundles = trackBundles(tab);
    await tab.goto(`${server.base}/block-${order}`, { waitUntil: 'networkidle' });
    check(!bundles.includes('search.js'), `${order}: nothing but the loader loads with the page`, bundles);
    await tab.keyboard.press('Control+k');
    await tab.waitForTimeout(200);
    check(!(await isOpen(tab)), `${order}: "hotkey": false`);
    await tab.click('.find');
    await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
    await type(tab, 'ghost');
    await tab.waitForTimeout(400);
    const dialog = await readDialog(tab);
    check(bundles.includes('locales/de.js'), `${order}: the locale`, bundles);
    check(dialog.cancel === 'Weg' && dialog.theme === 'dark', `${order}: labels and config`, dialog);
    await tab.close();
  }
  for (const [page, ours, sodo] of [['hash-above', false, 1], ['hash-below', false, 1], ['hash-ours', true, 0]]) {
    const tab = await slowTab();
    await tab.goto(`${server.base}/${page}#/search`, { waitUntil: 'networkidle' });
    await tab.waitForTimeout(200);
    const opens = await tab.evaluate(() => window.__sodo.opens);
    check((await isOpen(tab)) === ours && opens === sodo, `${page}: #/search opens ${ours ? 'ours' : "sodo's"} only`, opens);
    await tab.close();
  }
  {
    const tab = await slowTab(1500);
    await tab.goto(`${server.base}/early-click`, { waitUntil: 'commit' });
    // From inside the page: Playwright's own click may wait for the page to finish loading.
    const state = await tab.waitForFunction(() => {
      if (!document.documentElement.hasAttribute('data-sm-search-loader')) return null;
      document.querySelector('[data-ghost-search]').click();
      return document.readyState;
    });
    check(await state.jsonValue() === 'loading', 'a click while the page still loads', await state.jsonValue());
    await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
    check((await readDialog(tab)).cancel === 'Weg', '… opens the dialog, with the settings that came later');
    check(await tab.evaluate(() => window.__sodo.opens) === 0, '… and not sodo');
    await tab.close();
  }
  {
    const tab = await slowTab();
    const warnings = [];
    tab.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
    await tab.goto(`${server.base}/broken-block`, { waitUntil: 'networkidle' });
    await tab.click('[data-ghost-search]');
    await tab.waitForFunction(() => document.querySelector('sm-search')?.hasAttribute('open'));
    check(warnings.filter((text) => text.includes('not valid JSON')).length === 1, 'a broken block: one warning, and search works', warnings);
    await tab.close();
  }
} finally {
  await browser.close();
  server.close();
}

const unexpected = errors.filter((error) => !errors.expected?.test(error));
if (unexpected.length) {
  console.error('page errors:', unexpected);
  throw new Error('errors on the page during the run');
}
console.log('\nLOADER SMOKE TEST PASSED');
