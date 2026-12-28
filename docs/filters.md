# Filters

Visitors can narrow the results without leaving the search field. Try it: press Tab to accept the filter that is
offered.

<Demo query="garden 2026" dates />

| The visitor | The dialog |
|---|---|
| types `garden 2026` | offers "Published in 2026" after the text. Tab or a tap accepts it |
| types the name of a tag or an author | offers that one, or shows "+ Filter" next to it in the results |
| clicks "Newest first" above the posts | sorts by date |
| presses Backspace at the start of the text | selects the last filter. Once more removes it |

Two filters of the same kind mean either of them: 2025 or 2026. Different kinds must all be true: 2026, by Mira.

## Turn it on

There is nothing to turn on. A filter is only offered when it leaves results.

It does need a search engine that knows your posts' dates, tags and authors. [Pagefind](pagefind.md) does. Ghost's
own search doesn't, so there are no filters with it.

## Turn part of it off

To keep some tags or authors out of the filters, leave them out when you build the index:

```sh
npx @synapsmedia/ghost-pagefind-indexer … --hide-tag news --hide-author editor
```

If you hide the tags or authors section with [`hiddenSections`](settings.md#results), they aren't offered as filters
either.

## Change how they look

The filters are parts, like everything in the dialog. For example without icons, or with one of your own:

```css
sm-search::part(filter-icon) { display: none; }
sm-search::part(filter-year)::before { content: '📅'; }
```

See [Parts](theming.md#parts) for all names.
