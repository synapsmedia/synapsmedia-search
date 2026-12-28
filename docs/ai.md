# AI assistants

An AI assistant that can work on your files, or that you can chat with, can do most of this for you. Copy a prompt, change
the parts in `<angle brackets>`, and paste it.

::: tip Read what it wants to do before you agree
Especially on a server. The prompts tell the assistant to show you its changes first.
:::

## Prompts

### Add the search to a Ghost site I host

```text
Read %SITE%/install.md and add the sm-search dialog to my self-hosted Ghost site by changing Ghost's config, as described under "In Ghost's config".

My Ghost runs <in Docker Compose, in the folder /srv/ghost>.

First find out how Ghost is configured here, and show me the exact change before you make it. Keep a copy of the file you change. Restart Ghost only after I agree. Then check that a page of the site loads loader-ghost.js.
```

### Add it with code injection

```text
Read %SITE%/install.md and %SITE%/settings.md. Write what I should paste into Ghost under Settings → Code injection → Site header to use the sm-search dialog.

What I want: <the grid layout, a dark theme, and "Search the archive" in the empty search field>.

Give me one block of code to paste, and tell me how to check that it works.
```

### Search the whole text of my posts

```text
Read %SITE%/pagefind.md and the README at https://raw.githubusercontent.com/synapsmedia/ghost-pagefind-indexer/main/README.md. Set up full-text search for my Ghost site <https://example.com>.

The server runs <nginx in front of Ghost>. I will give you a Content API key when you need it: don't write it into any file that is public or in version control.

Do it in this order, and show me each change before you make it:
1. build the index into a folder of its own;
2. serve that folder, with the caching from the docs;
3. switch the site to loader-pagefind.js;
4. run the indexer every hour.

At the end, search for a word that is only in the text of a post, not in its title.
```

### Make it look like my theme

```text
Read %SITE%/theming.md. Style the sm-search dialog to match my Ghost theme in <this folder>.

Look at the theme's colours, fonts, corners and spacing first. Prefer the design tokens (--sm-search-*), and point them at the theme's own CSS variables where it has them. Use ::part() only for what tokens can't do. If the theme has a dark mode, cover it too.

Suggest the layout that suits the theme best and say why. Put the CSS where the theme keeps its styles.
```

### Connect another search engine

```text
Read %SITE%/adapters.md and %SITE%/javascript.md. Write an sm-search adapter for <my search API at https://example.com/api/search?q=…, which returns JSON like this: …>.

Write it as an ES module that exports createAdapter(options, env). Pass on the abort signal, map the results to sections and items, and mark the matches if the API says where they are. Only offer filters that the API can really apply.

Include a small HTML page to try it.
```

### Add a command

```text
Read %SITE%/commands.md. Add a command to the sm-search dialog on my site: <"/random" opens a random post>.

Return a clear message when the visitor types something it doesn't understand.
```

## These docs as Markdown

Every page is also there as plain Markdown, which assistants read better than a web page:

| | |
|---|---|
| One page | Add `.md` to its address, or use "Copy page for an AI assistant" at the top of the page |
| A table of contents | [llms.txt](%SITE%/llms.txt){target="_self"} |
| Everything in one file | [llms-full.txt](%SITE%/llms-full.txt){target="_self"} |

They always describe the latest version, now %VERSION%.
