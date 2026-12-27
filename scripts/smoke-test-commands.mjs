// Commands (`/name arg arg` in the search field), built, in a browser:
//   1. Without commands, text with a slash is a search.
//   2. With one: it runs on Enter, and neither it nor the start of its name is searched for.
//   3. Its message, and an error's, which keeps the text; what goes away when the visitor goes on.
//   4. A command that throws, one that takes a while, one that's taken away, a wrong name.
//   5. Chosen filters stay. With the owner's layout, the page's ::part() rules don't apply.
//
//   npm run build && node scripts/smoke-test-commands.mjs     (BROWSER=webkit or firefox for another one)
import * as playwright from 'playwright';
import { check, startServer, type } from './test-server.mjs';

const server = await startServer({
  '/': `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,">
    <style>sm-search::part(message) { color: rgb(1, 2, 3); }</style><script defer src="/dist/loader.js"></script></head><body>
    <button data-sm-search>Search</button><script>
    window.searched = [];
    window.ran = [];
    window.failures = 0;
    document.addEventListener('sm-search:error', () => window.failures++);
    document.addEventListener('sm-search:ready', ({ target }) => {
      target.adapter = {
        debounce: 0,
        search: async (query, { filters }) => {
          window.searched.push(query);
          return { query, sections: [
            { id: 'tags', items: [{ id: 't', type: 'tag', url: '#t', title: 'Gardens', filter: { id: 'tag', value: 'gardens', label: 'Gardens' } }] },
            { id: 'posts', items: [{ id: 'p', type: 'post', url: '#opened', title: 'About ' + query + filters.length }] },
          ] };
        },
      };
    });</script></body></html>`,
});
const browser = await playwright[process.env.BROWSER ?? 'chromium'].launch();
const tab = await browser.newPage({ viewport: { width: 900, height: 700 } });
const errors = [];
tab.on('pageerror', (e) => errors.push(String(e)));

const read = () => tab.evaluate(() => {
  const root = document.querySelector('sm-search').shadowRoot;
  const message = root.querySelector('[data-part~="message"]');
  return {
    text: root.querySelector('input').value,
    message: message?.textContent ?? null,
    announced: message?.parentElement.getAttribute('role') === 'status',
    isError: !!message?.matches('[data-part~="message-error"]'),
    color: message && getComputedStyle(message).color,
    items: root.querySelectorAll('[data-part~="item"]').length,
    filters: root.querySelectorAll('[data-part~="filter"]').length,
    spinning: !root.querySelector('[data-part="spinner"]').hidden,
    searched: window.searched.splice(0),
    ran: window.ran.splice(0),
    hash: location.hash,
  };
});
const settle = () => tab.waitForTimeout(80);
/** Key by key, like a visitor, over what's in the field. */
const typeKeys = async (text) => {
  await type(tab, '');
  await tab.keyboard.type(text);
  await settle();
};
const enter = async () => {
  await tab.keyboard.press('Enter');
  await settle();
};

try {
  await tab.goto(server.base, { waitUntil: 'networkidle' });
  await tab.click('[data-sm-search]');
  await tab.waitForFunction(() => document.querySelector('sm-search')?.shadowRoot?.activeElement?.localName === 'input');

  console.log('1. no commands');
  await typeKeys('/say hello');
  let now = await read();
  check(now.searched.includes('/say') && now.searched.at(-1) === '/say hello' && now.items === 2, 'text with a slash is a search', now);

  console.log('2. a command');
  await tab.evaluate(() => {
    const el = document.querySelector('sm-search');
    window.takeAway = el.registerCommand('say', (args, ctx) => {
      window.ran.push([...args, ctx.locale, ctx.element === el, ctx.t('cancel')].join());
      if (!args.length) return { message: 'Say what?', error: true };
      if (args[0] !== 'nothing') return { message: 'Said <b>' + args.join(' ') };
    });
    el.registerCommand('fail', async () => { throw new Error('no'); });
    el.registerCommand('slow', () => new Promise((resolve) => { window.ran.push('slow'); window.finish = () => resolve({ message: 'Done' }); }));
  });
  await typeKeys('/say hello');
  now = await read();
  check(!now.searched.length && !now.items && !now.spinning, "neither it nor the start of its name is searched for", now);
  check(!now.ran.length && now.message === null, 'it waits for Enter', now);
  await enter();
  now = await read();
  check(now.ran.join() === 'hello,en,true,Cancel', 'Enter runs it, with the words after the name', now.ran);
  check(now.message === 'Said <b>hello' && now.announced && !now.isError, 'its message shows, as text, and is announced', now);
  check(now.text === '' && !now.searched.length && now.hash === '', 'the field is empty, nothing was searched for or opened', now);
  check(now.color === 'rgb(1, 2, 3)', '::part(message) styles it', now.color);

  await typeKeys('g');
  now = await read();
  check(now.message === null && now.searched.join() === 'g' && now.items === 2, 'the message goes when the visitor types, and search works', now);

  for (const text of ['/sayonara', '/other', '/other say', '/sa y', 'a /say b', 'say']) {
    await type(tab, text);
    await settle();
    now = await read();
    check(now.searched.join() === text, `"${text}" is a search`, now.searched);
  }
  await type(tab, ' /Say  Hello   World ');
  await enter();
  now = await read();
  check(now.ran.join().startsWith('Hello,World,en') && !now.searched.length, 'spaces and capitals in the name do not matter', now);
  await type(tab, '/sa');
  await enter();
  now = await read();
  check(!now.ran.length && !now.searched.length && now.text === '/sa' && now.message === null, 'Enter on half a name does nothing', now);

  console.log('3. messages');
  await type(tab, '/say');
  await enter();
  now = await read();
  check(now.message === 'Say what?' && now.isError && now.text === '/say', 'an error keeps the text', now);
  await tab.keyboard.type(' nothing');
  await settle();
  check((await read()).message === null, 'and goes when the text is corrected');
  await enter();
  now = await read();
  check(now.ran.length === 1 && now.message === null && now.text === '', 'without a result the field is only emptied', now);
  await type(tab, '/say hi');
  await enter();
  await tab.keyboard.press('Escape');
  await tab.click('[data-sm-search]');
  await tab.waitForTimeout(250);
  check((await read()).message === null, 'closing search takes the message away');

  console.log('4. handlers');
  await type(tab, '/fail');
  await enter();
  now = await read();
  check(now.message === 'Something went wrong. Please try again.' && now.isError && now.text === '/fail', 'one that throws shows the error message', now);
  check(await tab.evaluate(() => window.failures) === 1, 'and an sm-search:error event');

  await type(tab, '/slow');
  await enter();
  await enter();
  now = await read();
  check(now.spinning && now.ran.length === 1, 'the spinner turns while it runs, and a second Enter does not run it again', now);
  await tab.evaluate(() => window.finish());
  await settle();
  now = await read();
  check(!now.spinning && now.message === 'Done', 'until it is done', now);
  await type(tab, '/slow');
  await enter();
  await type(tab, 'gardens');
  await tab.evaluate(() => window.finish());
  await settle();
  now = await read();
  check(now.text === 'gardens' && now.items === 2 && now.message === null && !now.spinning, 'typing on leaves its answer behind', now);

  check(await tab.evaluate(() => { try { document.querySelector('sm-search').registerCommand('/say', () => {}); } catch { return true; } }), 'a name with a slash is refused');

  console.log('5. filters and layouts');
  await tab.locator('sm-search [data-part="item-filter"]').click();
  await type(tab, '/say hi');
  await enter();
  now = await read();
  check(now.filters === 1 && now.items === 2 && now.message === 'Said <b>hi', 'chosen filters stay, with their results', now);
  await tab.evaluate(() => document.querySelector('sm-search').setSiteSettings({ config: { layout: 'grid' } }));
  await type(tab, '/say hi');
  await enter();
  now = await read();
  check(now.message === 'Said <b>hi' && now.color !== 'rgb(1, 2, 3)', "with the owner's layout, the page's ::part(message) doesn't apply", now);

  await tab.evaluate(() => window.takeAway());
  await type(tab, '/say hi');
  await settle();
  check((await read()).searched.at(-1) === '/say hi', 'a command that was taken away is a search again');

  check(!errors.length, 'no page errors', errors);
  console.log('\nAll checks passed.');
} finally {
  await browser.close();
  server.close();
}
