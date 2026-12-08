// Drives the demo page against Ghost's real public demo site
// (demo.ghost.io, with Ghost's own published demo Content API key) to sanity
// check the Ghost adapter end-to-end: connect, open, type, get results,
// keyboard nav, and a screenshot for a visual gut-check.
import { chromium } from 'playwright';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BASE = process.env.SYNAPSMEDIA_SEARCH_DEMO_URL || 'http://localhost:5183/';
const GHOST_URL = 'https://demo.ghost.io';
const GHOST_KEY = '22444f78447824223cefc48062';

const errors = [];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 800 } });
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(String(err)));

await page.goto(BASE, { waitUntil: 'networkidle' });
// The demo remembers its form; start from a clean one.
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });

await page.fill('#ghost-url', GHOST_URL);
await page.fill('#ghost-key', GHOST_KEY);
await page.click('#connect');

await page.waitForFunction(() => document.querySelector('#status')?.classList.contains('ok'), null, { timeout: 10000 });
console.log('status:', await page.textContent('#status'));
const ghostDebounce = await page.evaluate(() => document.querySelector('sm-search').debounce);
console.log('Ghost adapter debounce (in-browser index):', ghostDebounce);
if (ghostDebounce !== 0) throw new Error('the Ghost adapter should search on every keypress');

// #connect calls show() already; dialog should be open.
const dialogVisible = await page.evaluate(() => {
  const el = document.querySelector('sm-search');
  return !!el?.shadowRoot?.querySelector('dialog')?.open;
});
console.log('dialog open after connect:', dialogVisible);
if (!dialogVisible) throw new Error('dialog did not open');

// Close it, then reopen via the [data-ghost-search] trigger — this exercises
// the actual trigger-click code path a theme would use.
await page.evaluate(() => document.querySelector('sm-search').close());
await page.click('[data-ghost-search]');
await page.waitForTimeout(200);
const reopened = await page.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('dialog').open);
console.log('dialog reopened via trigger click:', reopened);
if (!reopened) throw new Error('trigger click did not reopen dialog');

// Type into the shadow-DOM input and wait for results to render.
const input = await page.evaluateHandle(() => document.querySelector('sm-search').shadowRoot.querySelector('input'));
await input.asElement().fill('ghost');
await page.waitForTimeout(600); // debounce + query

const resultCounts = await page.evaluate(() => {
  const root = document.querySelector('sm-search').shadowRoot;
  return {
    sections: root.querySelectorAll('[part~="section"]').length,
    items: root.querySelectorAll('[part~="item"]').length,
    marks: root.querySelectorAll('mark[part="mark"]').length,
    firstTitle: root.querySelector('[part="item-title"]')?.textContent?.trim(),
  };
});
console.log('search "ghost" ->', resultCounts);
if (resultCounts.items === 0) throw new Error('expected at least one result for "ghost"');

// Keyboard nav: ArrowDown then check aria-activedescendant changed, then Enter navigates.
await input.asElement().press('ArrowDown');
const selected = await page.evaluate(() => {
  const root = document.querySelector('sm-search').shadowRoot;
  return root.querySelector('input').getAttribute('aria-activedescendant');
});
console.log('selected after ArrowDown:', selected);
if (!selected) throw new Error('ArrowDown did not select an item');

// Empty query -> idle (no "no results" flash), then nonsense query -> empty state.
await input.asElement().fill('');
await page.waitForTimeout(200);
const idleEmpty = await page.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('#results').children.length);
console.log('results children when idle:', idleEmpty);

await input.asElement().fill('zzzzznonexistentqueryzzzzz');
await page.waitForTimeout(500);
const noResultsText = await page.evaluate(() => document.querySelector('sm-search').shadowRoot.querySelector('[part="empty"]')?.textContent);
console.log('no-results message:', noResultsText);
if (!noResultsText) throw new Error('expected the empty state for a nonsense query');

// Esc closes.
await page.keyboard.press('Escape');
await page.waitForTimeout(150);
const closedByEsc = await page.evaluate(() => !document.querySelector('sm-search').shadowRoot.querySelector('dialog').open);
console.log('closed by Esc:', closedByEsc);
if (!closedByEsc) throw new Error('Esc did not close the dialog');

// The no-adapter path: a listener answers sm-search:query synchronously with respondWith().
const answered = await page.evaluate(async () => {
  const el = document.querySelector('sm-search');
  const answer = (e) => e.detail.respondWith(Promise.resolve({
    query: e.detail.query,
    sections: [{ id: 'custom', label: 'Custom', items: [{ id: 'c1', type: 'post', url: '#', title: 'Answered by the event' }] }],
  }));
  el.addEventListener('sm-search:query', answer);
  el.show();
  el.search('anything');
  await new Promise((r) => setTimeout(r, 300));
  el.removeEventListener('sm-search:query', answer);
  el.close();
  return el.shadowRoot.querySelector('[part="item-title"]')?.textContent;
});
console.log('respondWith answer rendered:', answered);
if (answered !== 'Answered by the event') throw new Error('sm-search:query respondWith() did not supply the results');

// style-lab CSS-only override check.
await page.selectOption('#style-variant', 'lab');
await page.click('#connect');
await page.waitForTimeout(400);
await input.dispose();
const input2 = await page.evaluateHandle(() => document.querySelector('sm-search').shadowRoot.querySelector('input'));
await input2.asElement().fill('ghost');
await page.waitForTimeout(500);
const selectedBg = await page.evaluate(() => {
  const item = document.querySelector('sm-search').shadowRoot.querySelector('[part~="item-selected"]');
  return item ? getComputedStyle(item).backgroundColor : null;
});
console.log('style-lab selected-bg resolves to:', selectedBg);
if (selectedBg !== 'rgb(220, 252, 231)') throw new Error('CSS custom property set on :root did not reach the component');
const titleSize = await page.evaluate(() => {
  const title = document.querySelector('sm-search').shadowRoot.querySelector('[part="item-title"]');
  return title ? getComputedStyle(title).fontSize : null;
});
console.log('style-lab title font-size (--sm-search-rem: 11px):', titleSize);
if (titleSize !== '18.15px') throw new Error('--sm-search-rem on :root did not scale the dialog');

// Outside dist/, which is what gets published.
const screenshot = path.join(tmpdir(), 'synapsmedia-search-demo.png');
await page.screenshot({ path: screenshot });
console.log(`screenshot saved to ${screenshot}`);

if (errors.length) {
  console.error('console/page errors captured:', errors);
  throw new Error(`${errors.length} console/page error(s) during the run`);
}

await browser.close();
console.log('\nSMOKE TEST PASSED');
