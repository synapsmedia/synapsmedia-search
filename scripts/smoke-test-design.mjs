// Who decides how the dialog looks (docs/theming.md), built, in a browser:
//   1. The page: its tokens, ::part() rules and templates; `--sm-search-layout` picks a layout.
//   2. The site's owner (setSiteSettings): each value they chose wins over the page's, the others
//      stay the page's. With their layout, the page's ::part() rules and templates don't apply.
//   3. Light and dark: a colour for one theme stays out of the other.
//   4. Images: loaded only by a layout that shows them, resized by Ghost, else the original.
//   5. The arrow keys keep the selected result in view.
//   6. A long title takes two lines, one in the compact layout.
//   7. docs/theming.md lists every token with its default, and every layout.
//
//   npm run build && node scripts/smoke-test-design.mjs
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { check, startServer, type } from './test-server.mjs';

const page = (css, body = '') => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,">
  <style>${css}</style><script defer src="/dist/loader.js"></script></head><body>
  <button data-sm-search>Search</button><sm-search>${body}</sm-search><script>
  const image = (i) => ['/content/images/2026/01/resized.png', '/content/images/2026/01/original.png', '/content/images/2026/01/missing.png'][i];
  document.addEventListener('sm-search:ready', ({ target }) => {
    target.adapter = {
      search: async (query) => ({ query, sections: [
        { id: 'tags', items: [{ id: 't', type: 'tag', url: '#t', title: 'Gardens' }] },
        { id: 'posts', items: Array.from({ length: 10 }, (_, i) => ({
          id: 'p' + i, type: 'post', url: '#' + i, title: 'A post about gardens ' + i, excerpt: 'Some words about gardens',
          image: image(i), highlights: { title: [[13, 20]] },
        })) },
      ] }),
    };
  });</script></body></html>`;

const THEME = `
  :root { --sm-search-bg: rgb(255, 244, 224); --sm-search-title-fg: rgb(122, 59, 0); --sm-search-radius: 0px; }
  sm-search::part(item-entry) { border-top: 3px dashed rgb(122, 59, 0); }`;
const TEMPLATE = '<template data-for="post"><a part="item"><b part="item-title" data-field="title"></b><i part="mine">mine</i></a></template>';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const server = await startServer({
  '/plain': page(''),
  '/theme': page(THEME),
  '/theme-grid': page(`${THEME} :root { --sm-search-layout: grid; }`),
  '/template': page('sm-search::part(mine) { color: rgb(1, 2, 3); }', TEMPLATE),
  '/content/images/size/w300/2026/01/resized.png': PNG,
  '/content/images/size/w600/2026/01/resized.png': PNG,
  '/content/images/2026/01/original.png': PNG,
});
const browser = await chromium.launch();

/** The page with its dialog open and results in it. `images`: the paths of the images it asked for. */
async function open(path, colorScheme = 'light') {
  const tab = await browser.newPage({ viewport: { width: 1000, height: 700 }, colorScheme });
  const images = [];
  tab.on('request', (request) => request.resourceType() === 'image' && images.push(new URL(request.url()).pathname));
  await tab.goto(server.base + path, { waitUntil: 'networkidle' });
  await tab.click('[data-sm-search]');
  await tab.waitForFunction(() => document.querySelector('sm-search').hasAttribute('open'));
  await type(tab, 'gardens');
  await tab.locator('sm-search [data-part~="item"]').first().waitFor();
  return { tab, images };
}

/** Applies the owner's settings (`site`) and the page's (`config`), and reads how the dialog looks. */
const look = (tab, { site, config, theme } = {}) =>
  tab.evaluate(async ([site, config, theme]) => {
    const el = document.querySelector('sm-search');
    if (site !== undefined) el.setSiteSettings(site && { config: site });
    if (config) el.config = config;
    if (theme) el.setAttribute('theme', theme);
    const root = el.shadowRoot;
    const style = (part, pseudo) => getComputedStyle(root.querySelector(`[data-part~="${part}"]`), pseudo);
    return {
      layout: root.querySelector('dialog').dataset.layout,
      theme: el.getAttribute('theme'),
      bg: style('box').backgroundColor,
      radius: style('box').borderTopLeftRadius,
      font: style('dialog').fontFamily,
      backdrop: style('dialog', '::backdrop').backgroundColor,
      title: style('item-title').color,
      postTitle: getComputedStyle(root.querySelector('[data-part~="section-posts"] [data-part="item-title"]')).color,
      border: getComputedStyle(root.querySelector('[data-part~="section-posts"] [data-part~="item"]')).borderTopStyle,
      display: style('section-posts').display,
      parts: root.querySelectorAll('[part]').length,
      mine: root.querySelectorAll('[data-part="mine"]').length,
      selected: root.querySelectorAll('[data-selected]').length,
    };
  }, [site, config, theme]);

try {
  console.log("1. the page's design");
  {
    const { tab } = await open('/theme');
    const own = await look(tab);
    check(own.bg === 'rgb(255, 244, 224)' && own.radius === '0px' && own.postTitle === 'rgb(122, 59, 0)', 'tokens from :root', own);
    check(own.border === 'dashed' && own.layout === 'list', '::part() rules, on the default layout', own);
    const config = await look(tab, { config: { layout: 'compact', tokens: { radius: '4px' } } });
    check(config.layout === 'compact' && config.radius === '4px' && config.border === 'dashed', 'config.layout and config.tokens', config);
    const wrong = await look(tab, { config: { layout: 'carousel', tokens: { radius: '4px } * { color: red' } } });
    check(wrong.layout === 'list' && wrong.radius === '0px', "a layout that doesn't exist and an unsafe value change nothing", wrong);
    await tab.close();

    const grid = await open('/theme-grid');
    const css = await look(grid.tab);
    check(css.layout === 'grid' && css.display === 'grid' && css.border === 'dashed', '--sm-search-layout, with its ::part() rules', css);
    await grid.tab.close();

    const template = await open('/template');
    const custom = await look(template.tab);
    check(custom.mine === 10 && custom.selected === 1, 'a template, with the selection', custom);
    check((await template.tab.evaluate(() => getComputedStyle(document.querySelector('sm-search').shadowRoot.querySelector('[data-part="mine"]')).color)) === 'rgb(1, 2, 3)', 'and ::part() reaches it');
    const owner = await look(template.tab, { site: { layout: 'list' } });
    check(owner.mine === 0 && owner.parts === 0, "the owner's layout doesn't use it", owner);
    const back = await look(template.tab, { site: null });
    check(back.mine === 10 && back.parts > 10, 'until they take it back', back);
    await template.tab.close();
  }

  console.log("2. the owner's choices");
  {
    const { tab } = await open('/theme-grid');
    const before = await look(tab);
    const color = await look(tab, { site: { colors: { light: { bg: '#eeffee' } } } });
    check(color.bg === 'rgb(238, 255, 238)', 'their background wins over a token on :root', color);
    check(color.postTitle === before.postTitle && color.radius === '0px' && color.border === 'dashed' && color.layout === 'grid', "everything else stays the page's", color);

    const tokens = await look(tab, { site: { tokens: { 'font-family': 'serif', backdrop: 'rgb(9, 9, 9)' } }, config: { tokens: { 'font-family': 'monospace' } } });
    check(tokens.font === 'serif' && tokens.backdrop === 'rgb(9, 9, 9)', "font and backdrop, also over the page's config", tokens);

    const layout = await look(tab, { site: { layout: 'list-images' }, config: { layout: 'compact' } });
    check(layout.layout === 'list-images' && layout.parts === 0 && layout.border === 'none', "their layout, without the page's ::part() rules", layout);
    check(layout.bg === before.bg && layout.postTitle === before.postTitle, "still in the page's colours", layout);
    check(layout.selected === 1, 'with a selected result', layout);

    const theme = await look(tab, { site: { theme: 'dark' }, theme: 'light' });
    check(theme.theme === 'dark', "their theme wins over the page's attribute", theme);
    const none = await look(tab, { site: {}, config: { layout: null } });
    check(none.theme === 'light' && none.layout === 'grid' && none.border === 'dashed' && none.bg === before.bg, "without choices, it is the page's again", none);
    await tab.close();
  }

  console.log('3. light and dark');
  for (const scheme of ['light', 'dark']) {
    const { tab } = await open('/plain', scheme);
    const colors = { light: { bg: '#eeffee' } };
    const DARK = 'rgb(28, 28, 28)';
    const LIGHT = 'rgb(238, 255, 238)';
    for (const from of ['site', 'config']) {
      for (const [theme, expected] of [['light', LIGHT], ['dark', DARK], ['auto', scheme === 'dark' ? DARK : LIGHT]]) {
        const { bg } = await look(tab, { site: null, config: { colors: null, theme: null }, [from]: { colors, theme } });
        check(bg === expected, `${from === 'site' ? "the owner's" : "the page's"} light background, theme ${theme} on a ${scheme} system`, bg);
      }
    }
    await tab.close();
  }

  console.log('4. images');
  {
    const { tab, images } = await open('/plain');
    await tab.waitForTimeout(300);
    check(images.length === 0, 'none for the list', images);
    await look(tab, { site: { layout: 'list-images' } });
    await tab.waitForTimeout(600);
    const shown = await tab.evaluate(() =>
      [...document.querySelector('sm-search').shadowRoot.querySelectorAll('[data-part~="item-image"]')].slice(0, 3).map((slot) => slot.querySelector('img')?.currentSrc.replace(location.origin, '') ?? null));
    check(/size\/w\d+\/2026\/01\/resized/.test(shown[0]) && !images.some((path) => path.endsWith('images/2026/01/resized.png')), "Ghost's smaller version, not the original", images);
    check(shown[1]?.endsWith('images/2026/01/original.png'), 'the original where there is no smaller one', shown);
    check(shown[2] === null, 'the placeholder for a missing image', shown);
    await tab.close();
  }

  console.log('5. the arrow keys');
  {
    const { tab } = await open('/plain');
    await look(tab, { site: { layout: 'grid' } });
    const inView = () => tab.evaluate(() => {
      const root = document.querySelector('sm-search').shadowRoot;
      const [item, list] = [root.querySelector('[data-selected]'), root.querySelector('#results')].map((el) => el.getBoundingClientRect());
      return { id: root.querySelector('[data-selected]').dataset.itemId, visible: item.top >= list.top - 1 && item.bottom <= list.bottom + 1 };
    });
    await tab.waitForTimeout(200); // the dialog focuses its input
    for (let i = 0; i < 10; i++) await tab.keyboard.press('ArrowDown');
    const last = await inView();
    check(last.id === 'p9' && last.visible, 'down to the last result', last);
    for (let i = 0; i < 10; i++) await tab.keyboard.press('ArrowUp');
    const first = await inView();
    check(first.id === 't' && first.visible, 'and back to the first', first);
    await tab.close();
  }

  console.log('6. long titles');
  {
    const { tab } = await open('/plain');
    for (const [layout, lines] of [['list', 2], ['list-images', 2], ['grid', 2], ['compact', 1]]) {
      await look(tab, { site: { layout } });
      const [long, short] = await tab.evaluate(() =>
        [...document.querySelector('sm-search').shadowRoot.querySelectorAll('[data-part~="item-entry"] [data-part="item-title"]')].slice(0, 2).map((title, i) => {
          if (i === 0) title.textContent = 'A title that goes on about gardens '.repeat(8);
          return { lines: Math.round(title.clientHeight / parseFloat(getComputedStyle(title).lineHeight)), cut: title.scrollHeight > title.clientHeight + 1 || title.scrollWidth > title.clientWidth };
        }));
      check(long.lines === lines && long.cut && short.lines === 1 && !short.cut, `${layout}: ${lines === 1 ? 'one line' : 'two lines'}`, [long, short]);
    }
    await tab.close();
  }

  console.log('7. docs/theming.md');
  {
    const docs = await readFile(new URL('../docs/theming.md', import.meta.url), 'utf8');
    const { DESIGN_TOKENS, LAYOUTS } = await browser.newPage().then(async (tab) => {
      await tab.goto(`${server.base}/plain`);
      const exported = await tab.evaluate(async () => {
        const { DESIGN_TOKENS, LAYOUTS } = await import('/dist/search.js');
        return { DESIGN_TOKENS, LAYOUTS };
      });
      await tab.close();
      return exported;
    });
    const readable = (value) => value.replace(/calc\((\S+) \* var\(--_sms-rem\)\)/g, '$1 × rem').replace(/var\(--_sms-([a-z-]+)\)/g, '$1');
    const wrong = DESIGN_TOKENS.filter(([name, light, dark]) => {
      const row = docs.split('\n').find((line) => line.startsWith(`| \`${name}\` |`));
      return !row || ![light, dark].every((value) => value === undefined || row.includes(`\`${readable(value)}\``));
    });
    check(wrong.length === 0, 'every token, with its default', wrong.map(([name, ...values]) => [name, ...values.filter(Boolean).map(readable)]));
    check(LAYOUTS.every((name) => docs.includes(`| \`${name}\``)), 'every layout');
  }
} finally {
  await browser.close();
  server.close();
}
console.log('\nDESIGN SMOKE TEST PASSED');
