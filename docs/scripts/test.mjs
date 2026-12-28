// Tests the built site in a browser, and the reference tables against the library's code:
//   npm run build && npm test
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { serve } from 'vitepress';
import { base, groups, siteUrl, version } from '../.vitepress/site.mts';
import { files, PAGEFIND_FILES } from '../.vitepress/sizes.mts';

const docs = join(import.meta.dirname, '..');
const dist = join(docs, '.vitepress/dist');
const pages = groups.flatMap((group) => group.items.map((item) => item.link));
let failed = 0;
const check = (ok, what, detail) => {
  console.log(`  ${ok ? 'ok' : 'NOT OK'} - ${what}`);
  if (!ok) { failed += 1; if (detail !== undefined) console.log('      ', typeof detail === 'string' ? detail : JSON.stringify(detail)); }
};

console.log('1. The reference has everything the library has');
{
  const read = (path) => readFile(join(docs, path), 'utf8');
  const types = await read('../src/core/types.ts');
  const members = (name) => [...types.match(new RegExp(`export interface ${name}[^{]*{([\\s\\S]*?)\\n}`))[1].matchAll(/^ {2}(?:readonly )?(\w+)\??[:(]/gm)].map((match) => match[1]);
  const missing = (text, names) => names.filter((name) => !new RegExp(`\`${name}\`|\\b${name}\\??[:(]`).test(text));
  const [settings, languages, adapters, javascript, element] = await Promise.all([read('settings.md'), read('languages.md'), read('adapters.md'), read('javascript.md'), read('../src/core/element.ts')]);
  for (const [text, name, page] of [[settings, 'SearchConfig', 'settings.md'], [languages, 'SynapsMediaSearchLabels', 'languages.md'], [adapters, 'SearchAdapter', 'adapters.md'], [adapters, 'SearchContext', 'adapters.md'], [adapters, 'AdapterEnv', 'adapters.md']]) {
    const names = members(name);
    check(names.length > 3 && !missing(text, names).length, `${page}: all of ${name}`, missing(text, names));
  }
  const { en } = JSON.parse(await read('../dist/labels.json'));
  const wrong = Object.entries(en).filter(([key, text]) => !languages.includes(`| \`${key}\` | ${text} |`));
  check(!wrong.length, 'languages.md: the English texts as they are', wrong);
  const events = [...new Set([...element.matchAll(/emit\(this, '([a-z-]+)'/g)].map((match) => match[1])), 'ready'];
  check(events.length > 6 && !events.some((name) => !javascript.includes(`| \`${name}\` |`)), 'javascript.md: every event', events);
}

console.log('2. Markdown for AI assistants');
{
  const files = (await readdir(dist)).filter((name) => /\.(md|txt)$/.test(name));
  check(pages.every((page) => files.includes(`${page.slice(1)}.md`)) && files.includes('llms.txt') && files.includes('llms-full.txt'), 'a file for each page, llms.txt and llms-full.txt', files);
  const texts = Object.fromEntries(await Promise.all(files.map(async (name) => [name, await readFile(join(dist, name), 'utf8')])));
  const leftovers = Object.entries(texts).filter(([, text]) => /%[A-Z_]{3,}%|^:::|^<(Demo|Playground|SizeChart|ComparisonChart)|^---\n(title|layout)/m.test(text)).map(([name]) => name);
  check(!leftovers.length, 'no components, containers or placeholders left', leftovers);
  const links = [...new Set(Object.values(texts).flatMap((text) => [...text.matchAll(new RegExp(`${siteUrl.replaceAll('.', '\\.')}([\\w-]+\\.(?:md|txt))`, 'g'))].map((match) => match[1])))];
  check(links.length > 10 && links.every((name) => files.includes(name)), 'their links lead somewhere', links.filter((name) => !files.includes(name)));
  check(texts['install.md'].includes(`@synapsmedia/search@${version}/dist/loader-ghost.js`), 'examples with the current version');
}

console.log('3. Links to headings');
{
  const html = Object.fromEntries(await Promise.all(pages.map(async (page) => [page, await readFile(join(dist, `${page}.html`), 'utf8')])));
  const ids = Object.fromEntries(Object.entries(html).map(([page, text]) => [page, new Set([...text.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]))]));
  const readme = await readFile(join(docs, '../README.md'), 'utf8');
  const links = [
    ...Object.entries(html).flatMap(([page, text]) => [...text.matchAll(/href="([^"]*)#([^"]+)"/g)].map(([, path, id]) => [path.startsWith(base) ? `/${path.slice(base.length)}` : path || page, id])),
    ...[...readme.matchAll(/github\.io\/synapsmedia-search\/([a-z-]+)(?:#([a-z-]+))?\)/g)].map(([, page, id]) => [`/${page}`, id ?? 'VPContent']),
  ].filter(([page]) => page.startsWith('/') && page !== '/playground');
  const broken = links.filter(([page, id]) => !ids[page]?.has(decodeURIComponent(id)));
  check(links.length > 50 && !broken.length, `${links.length} of them, the README's too`, broken);
}

const server = await serve({ root: docs, base, port: 4173 }).then((app) => app ?? null, (error) => { throw error; });
const home = `http://localhost:4173${base}`;
const browser = await chromium.launch();
/** A page that reports what goes wrong in it. */
async function open(path, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', (error) => page.problems.push(error.message));
  page.on('console', (message) => ['error', 'warning'].includes(message.type()) && page.problems.push(message.text()));
  page.on('response', (response) => response.status() >= 400 && page.problems.push(`${response.status()} ${response.url()}`));
  await page.goto(home + path, { waitUntil: 'networkidle' });
  return page;
}
const preview = (page) => page.frameLocator('iframe').first();
const items = (scope) => scope.locator('sm-search [part~="item-title"]');

try {
  console.log('4. Every page, on a desktop and a phone');
  const paths = ['', ...pages.map((page) => page.slice(1))];
  const phone = { viewport: { width: 375, height: 750 }, colorScheme: 'dark' };
  // Two at a time for each of them.
  await Promise.all([[{}, 0], [{}, 1], [phone, 0], [phone, 1]].map(async ([options, half]) => {
    for (const path of paths.filter((_, i) => i % 2 === half)) {
      const page = await open(path, options);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(!page.problems.length && wide <= 0, `/${path}${options.viewport ? ' (phone, dark)' : ''}: no errors, not too wide`, { problems: page.problems, wide });
      await page.context().close();
    }
  }));

  console.log('5. The search of the docs');
  {
    const page = await open('install');
    await page.keyboard.press('Control+k');
    await page.locator('sm-search[open]').waitFor({ state: 'attached' });
    await page.keyboard.type('sodoSearch');
    await items(page).first().waitFor();
    check(await page.locator('sm-search [part~="section-title"]').first().textContent() === 'Documentation', 'with the texts from its JSON block');
    check((await items(page).allTextContents()).some((title) => title === "Install: In Ghost's config"), 'finds a word that is only in an example', await items(page).allTextContents());
    await page.keyboard.press('Control+a');
    await page.keyboard.type('leave posts out');
    const result = items(page).filter({ hasText: 'Full-text search: Leave posts out' });
    await result.waitFor();
    await page.evaluate(() => { window.stayed = true; });
    await result.click();
    await page.waitForURL(/pagefind#leave-posts-out$/);
    const { top, stayed, open: isOpen } = await page.waitForTimeout(700).then(() => page.evaluate(() => ({ top: document.getElementById('leave-posts-out').getBoundingClientRect().top, stayed: window.stayed, open: document.querySelector('sm-search').hasAttribute('open') })));
    check(stayed && !isOpen && top >= 0 && top < 250, 'a result leads to its heading, without loading the page again', { top, stayed, isOpen });
    check(!page.problems.length, 'no errors', page.problems);
    await page.context().close();
  }

  console.log('6. Live examples leave the page alone');
  {
    const page = await open('');
    await items(preview(page)).first().waitFor();
    const { scroll, focused } = await page.evaluate(() => ({ scroll: scrollY, focused: document.activeElement.tagName }));
    check(scroll === 0 && focused !== 'IFRAME', 'neither scrolled nor focused', { scroll, focused });
    await page.locator('.tabs button', { hasText: 'Compact' }).click();
    await page.waitForTimeout(400);
    check(await preview(page).locator('sm-search [part~="item-image"]').evaluateAll((images) => images.every((image) => !image.checkVisibility())), 'another layout');
    await preview(page).locator('sm-search input').click();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('coffee');
    await items(preview(page)).filter({ hasText: 'A water recipe for coffee' }).waitFor();
    check(true, 'and a visitor can type in them');
    await page.context().close();
  }

  console.log('7. Playground');
  {
    const page = await open('playground');
    const code = page.locator('.code pre');
    await items(preview(page)).first().waitFor();
    check(!(await code.textContent()).includes('<style>') && !page.url().includes('#'), 'the shortest code while nothing is changed', await code.textContent());
    await page.locator('.chips button', { hasText: 'Night' }).click();
    await page.locator('label', { hasText: 'Dates' }).click();
    await page.waitForTimeout(500);
    const text = await code.textContent();
    check(['"layout": "list-images"', '"theme": "dark"', '"dates": "show"', '--sm-search-bg: #101426;'].every((part) => text.includes(part)) && text.indexOf('application/json') < text.indexOf('loader-pagefind.js'), 'code for what was chosen, the settings before the loader', text);
    const colour = () => preview(page).locator('sm-search [part~="box"]').evaluate((box) => getComputedStyle(box).backgroundColor);
    check(await colour() === 'rgb(16, 20, 38)', 'the preview has its colours', await colour());
    check(await preview(page).locator('sm-search [part~="item-date"]').count() > 3, 'and its dates');
    const shared = await browser.newPage();
    await shared.goto(page.url(), { waitUntil: 'networkidle' });
    check(await shared.locator('.code pre').textContent() === text, 'a link brings it all back');
    await shared.goto(`${home}playground#${encodeURIComponent(JSON.stringify({ layout: 5, tokens: { bg: 'red;} body{display:none' } }))}`);
    await shared.reload({ waitUntil: 'networkidle' });
    check(!(await shared.locator('.code pre').textContent()).includes('<style>'), 'and nothing else gets in through it');
    await shared.close();

    await page.locator('.segments label', { hasText: 'Ghost’s own' }).click();
    await page.locator('.chips button', { hasText: 'coffee' }).click();
    await items(preview(page)).filter({ hasText: 'A water recipe for coffee' }).waitFor();
    check(await preview(page).locator('sm-search [part~="item-date"]:not(:empty)').count() === 0 && (await code.textContent()).includes('loader-ghost.js'), "Ghost's own search: other results, other code");
    await page.locator('select').last().selectOption('tr');
    await page.waitForTimeout(500);
    check(await preview(page).locator('sm-search input').getAttribute('placeholder').then((value) => /ara/i.test(value)), 'another language');
    check(!page.problems.length, 'no errors', page.problems);
    await page.context().close();
  }

  console.log('8. The sizes in Install count what a visitor downloads');
  await Promise.all(Object.entries(files).map(async ([adapter, expected]) => {
    const page = await browser.newPage();
    const loaded = [];
    page.on('request', (request) => loaded.push(new URL(request.url()).pathname.slice(base.length)));
    await page.route('https://ghost.test/**', (route) => route.abort());
    await page.route(`${home}sizes-test`, (route) => route.fulfill({ contentType: 'text/html', body: `<link rel="icon" href="data:,"><button data-ghost-search>Search</button>
      <script src="${base}sm-search/loader-${adapter}.js?index=${base}sample/index/" data-sodo-search="https://ghost.test/" data-key="1" data-locale="tr"></script>` }));
    await page.goto(`${home}sizes-test`, { waitUntil: 'networkidle' });
    const scripts = () => loaded.filter((path) => path.startsWith('sm-search/')).map((path) => path.slice('sm-search/'.length));
    check(scripts().join() === `loader-${adapter}.js`, `${adapter}: the page loads the loader only`, scripts());
    await page.click('button');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);
    const opened = scripts().slice(1);
    check([...opened].sort().join() === [...expected].sort().join(), `${adapter}: opening search loads the files counted`, { opened, expected });
    if (adapter === 'pagefind') {
      const engine = loaded.filter((path) => /^sample\/index\/(pagefind[\w-]*\.js|wasm.*)$/.test(path)).map((path) => path.split('/').pop());
      check([...engine].sort().join() === [...PAGEFIND_FILES].sort().join(), 'and those of Pagefind itself', engine);
    }
    await page.close();
  }));
} finally {
  await browser.close();
  server?.server?.close?.();
}
console.log(failed ? `\n${failed} CHECKS FAILED` : '\nDOCS TEST PASSED');
process.exit(failed ? 1 : 0);
