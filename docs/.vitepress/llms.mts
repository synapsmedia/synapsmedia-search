import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vitepress';
import { base, fillIn, groups, siteUrl } from './site.mts';

/**
 * The docs for AI assistants: each page as Markdown at its own address plus `.md`, a table of
 * contents in llms.txt (https://llmstxt.org), and everything in one file, llms-full.txt.
 */
const pages = groups.flatMap((group) => group.items);
const docs = join(import.meta.dirname, '..');

/** A page as plain Markdown: without components and containers, its links to the other Markdown pages. */
export async function markdownOf(link: string): Promise<string> {
  const source = fillIn(await readFile(join(docs, `${link}.md`), 'utf8'));
  return source
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .replace(/^<script setup>[\s\S]*?<\/script>\n/m, '')
    .split(/(^```[\s\S]*?^```$)/m)
    .map((part) => (part.startsWith('```') ? part.replace(/^```(\w*)[^\n]*/, '```$1') : part
      .replace(/^<[A-Z]\w*[^>]*\/>\n+/gm, '')
      .replace(/^:::.*? *(tip|info|warning|details) *(.*)$/gm, (_, _kind, title) => (title ? `**${title}**` : ''))
      .replace(/^:::.*$/gm, '')
      .replace(/\]\(\.?\/?([a-z-]+)(\.md)?(#[^)]*)?\)/g, (whole, page, _md, hash) => (pages.some((p) => p.link === `/${page}`) ? `](${siteUrl}${page}.md${hash ?? ''})` : whole))))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n';
}

const contents = () => `# @synapsmedia/search

> \`<sm-search>\` is a search dialog for Ghost sites. It replaces Ghost's own search and looks like it out of the box. It searches Ghost's own index, a static Pagefind index for full-text search, or any backend through an adapter. MIT licence.

Each page below is Markdown. Everything in one file: ${siteUrl}llms-full.txt

${groups.map(({ text, items }) => `## ${text}\n\n${items.map((page) => `- [${page.text}](${siteUrl}${page.link.slice(1)}.md): ${page.about}`).join('\n')}`).join('\n\n')}

## Related

- [ghost-pagefind-indexer](https://github.com/synapsmedia/ghost-pagefind-indexer): builds the Pagefind index of a Ghost site
- [Source code](https://github.com/synapsmedia/synapsmedia-search)
`;

const everything = async () => `${contents()}\n${(await Promise.all(pages.map(async ({ link }) => `---\n\nSource: ${siteUrl}${link.slice(1)}\n\n${await markdownOf(link)}`))).join('\n')}`;

export async function writeMarkdown(outDir: string): Promise<void> {
  const files: [string, string][] = [
    ['llms.txt', contents()],
    ['llms-full.txt', await everything()],
    ...await Promise.all(pages.map(async ({ link }): Promise<[string, string]> => [`${link.slice(1)}.md`, await markdownOf(link)])),
  ];
  for (const [name, text] of files) {
    await mkdir(dirname(join(outDir, name)), { recursive: true });
    await writeFile(join(outDir, name), text);
  }
}

/** Fills in the placeholders, and answers for the Markdown pages while developing. */
export const markdownPlugin = (): Plugin => ({
  name: 'docs-markdown',
  enforce: 'pre',
  transform: (code, id) => (id.endsWith('.md') ? fillIn(code) : undefined),
  configureServer(server) {
    server.middlewares.use(async (request, response, next) => {
      const path = request.url?.slice(base.length - 1) ?? '';
      const page = path.match(/^(\/[a-z-]+)\.md$/)?.[1];
      const text = path === '/llms.txt' ? contents() : path === '/llms-full.txt' ? await everything() : page && pages.some((p) => p.link === page) ? await markdownOf(page) : null;
      if (text === null) return next();
      response.setHeader('Content-Type', 'text/plain; charset=utf-8');
      response.end(text);
    });
  },
});
