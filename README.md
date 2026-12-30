# @synapsmedia/search

`<sm-search>`: a search dialog for [Ghost](https://ghost.org) sites. It takes the place of Ghost's own search and looks
like it out of the box. You can restyle it, and let it search whole posts instead of only titles and excerpts.

**[Documentation](https://opensource.synapsmedia.com/synapsmedia-search/)** ·
**[Playground](https://opensource.synapsmedia.com/synapsmedia-search/playground)**

- **Full-text search without a server**, from a static [Pagefind](https://pagefind.app) index. Or use Ghost's own index,
  or any search engine through an adapter.
- **Light:** a page loads about 3 KB. The rest comes when a visitor reaches for search.
- **Your design:** four layouts, 60 design tokens, `::part()` and templates.
- **Filters** by year, tag and author, in the search field.
- **46 languages** besides English.

## Use it

In Ghost Admin, open Settings → Code injection, and add this to the site header:

```html
<script src="https://cdn.jsdelivr.net/npm/@synapsmedia/search@<version>/dist/loader-ghost.js"></script>
```

Replace `<version>` with the [latest one](https://www.npmjs.com/package/@synapsmedia/search). If you host Ghost yourself,
you can also [replace Ghost's search in its config](https://opensource.synapsmedia.com/synapsmedia-search/install#in-ghost-s-config).

Then:

- [Search the whole text of your posts](https://opensource.synapsmedia.com/synapsmedia-search/pagefind)
- [Change the settings](https://opensource.synapsmedia.com/synapsmedia-search/settings) and [the design](https://opensource.synapsmedia.com/synapsmedia-search/theming)
- [Use it from JavaScript](https://opensource.synapsmedia.com/synapsmedia-search/javascript), [add commands](https://opensource.synapsmedia.com/synapsmedia-search/commands) or [connect your own search engine](https://opensource.synapsmedia.com/synapsmedia-search/adapters)
- [Let an AI assistant do it](https://opensource.synapsmedia.com/synapsmedia-search/ai)

## What's in `dist/`

| File | What it is |
|---|---|
| `loader-ghost.js` | A small classic script. It waits for a visitor to reach for search, then loads the rest. Uses Ghost's own search index. |
| `loader-pagefind.js` | The same, for a Pagefind index. |
| `loader.js` | The same, without an adapter: the page brings its own. |
| `start.js` | The loader as an ES module. |
| `search.js` | The dialog, as an ES module. |
| `adapters/<name>.js` | One ES module per adapter: `ghost`, `pagefind`. |
| `locales/<lang>.js` | One ES module per language. |
| `labels.json` | Every language's strings in one file, with the built-in English under `en`. |
| `pagefind-record.js` | For whoever builds a Pagefind index (Node.js). |
| `stop-words.js` | Leaves common words such as "the" out of a search, as the Pagefind adapter can. For a search server (Node.js). |
| `stop-words/<lang>.js`, `stop-words.json` | The lists of common words: one ES module per language, and all in one file. |

## Develop

```bash
npm install
npm run dev          # the demo, against a real Ghost site
npm run typecheck
npm run build        # dist/
npm run size         # gzip sizes and budgets; fails when over one
npx playwright install --only-shell chromium
npm test             # loaders and adapters, built, in a browser; Ghost mocked
```

`node scripts/smoke-test.mjs` drives the demo (`npm run dev` first; set
`SYNAPSMEDIA_SEARCH_DEMO_URL` if it isn't on port 5183) against Ghost's public
demo site.

```
src/
  core/        the <sm-search> element, rendering, strings, triggers (no dependencies)
  adapters/    ghost (FlexSearch over Ghost's search index, like sodo-search), pagefind
  loader/      the loader: settings, takeover, lazy loading
  entries/     what dist/ is built from
  locales/     locale packs
  stop-words/  common words a search can ignore, by language
docs/          the documentation site
demo/          a playground
scripts/       build, size report, smoke tests, locale import
```

### Documentation

The site is made with [VitePress](https://vitepress.dev) from the Markdown files in `docs/`, and published to GitHub
Pages after every push to `main`. It uses the library as built from this repository, for its own search too.

```bash
npm run build                    # the library first
cd docs && npm install
npm run dev                      # its own search only works in a build
npm run build && npm run preview
npm test                         # in a browser, and the reference tables against the code
```

Write `%CDN%`, `%VERSION%` and `%SITE%` in the pages for the addresses and the version. Pages are listed in
`docs/.vitepress/site.mts`.

### Translations

The packs in `src/locales` started from Ghost's own sodo-search translations (`@tryghost/i18n`, MIT), via
`npm run import-locales -- <Ghost>/packages/i18n/locales`. Strings Ghost doesn't have show in English until someone
translates them. The keys are in `SynapsMediaSearchLabels` (`src/core/types.ts`).

## Releasing

Releases are automatic. Every push to `main` runs the tests, then
[semantic-release](https://semantic-release.gitbook.io/) reads the commit
messages since the last version and, if any of them calls for one, publishes
the package to npm, tags the version, updates `CHANGELOG.md` and makes a GitHub
release. Commit messages (or the PR title, when merging with squash) follow
[Conventional Commits](https://www.conventionalcommits.org/):

| Message | Release |
|---|---|
| `fix: …` | patch (0.1.0 → 0.1.1) |
| `feat: …` | minor (0.1.0 → 0.2.0) |
| `feat!: …`, or a `BREAKING CHANGE:` footer | major (0.x → 1.0.0) |
| `docs:`, `chore:`, `test:`, `refactor:`, … | none |

Versions start at 0.1.0: the workflow puts a `v0.0.0` tag on the first commit
when there is no version tag yet. It runs only while the repository is public,
and publishes to npm through trusted publishing (OIDC), with no npm token.

## License

[MIT](LICENSE). The locale packs started from Ghost's sodo-search translations (`@tryghost/i18n`, MIT, Ghost Foundation).
