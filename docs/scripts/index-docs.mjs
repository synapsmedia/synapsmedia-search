// The search index of these docs: a record for each section of each page, so that a result
// leads to the right heading. Uses the library's own pagefindRecord(), as any site would.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as pagefind from 'pagefind';
import { parse } from 'node-html-parser';
import { pagefindRecord } from '../../dist/pagefind-record.js';
import { base, groups } from '../.vitepress/site.mts';

const site = join(import.meta.dirname, '../.vitepress/dist');

/** The headings of a page with the text below each. */
function sectionsOf(html) {
  const content = parse(html, { blockTextElements: { script: false, style: false } }).querySelector('.vp-doc > div');
  for (const extra of content.querySelectorAll('.header-anchor, button, .lang, .tabs, iframe, .no-search')) extra.remove();
  const sections = [];
  const text = (node) => node.structuredText.replace(/\s+/g, ' ').replaceAll('\u200b', '').trim();
  for (const node of content.childNodes) {
    if (/^H[1-3]$/.test(node.tagName ?? '')) sections.push({ level: Number(node.tagName[1]), id: node.id, title: text(node), text: '' });
    else if (node.tagName && sections.length) sections.at(-1).text += ` ${text(node)}`;
  }
  return sections;
}

const { index } = await pagefind.createIndex({});
let count = 0;
for (const { link, text: page } of groups.flatMap((group) => group.items)) {
  for (const { level, id, title, text } of sectionsOf(await readFile(join(site, `${link}.html`), 'utf8'))) {
    const { errors } = await index.addCustomRecord(pagefindRecord({
      kind: 'post',
      language: 'en',
      url: `${base}${link.slice(1)}${level === 1 ? '' : `#${id}`}`,
      title: level === 1 ? title : `${page}: ${title}`,
      text: text || title,
    }));
    if (errors.length) throw new Error(errors.join('; '));
    count += 1;
  }
}
await index.writeFiles({ outputPath: join(site, 'pagefind') });
await pagefind.close();
await writeFile(join(site, 'pagefind/indexes.json'), JSON.stringify({ indexes: ['./'] }));
console.log(`Search index: ${count} sections`);
