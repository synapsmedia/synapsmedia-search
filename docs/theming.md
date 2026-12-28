# Styling

For theme developers, and for anyone who adds the dialog to a site.

Out of the box the dialog looks like Ghost's own search. You can go further in three steps, each
with more control and more work than the one before:

1. **Set tokens:** colours, font, sizes. They work with every layout.
2. **Pick a layout:** a list, a list with images, a grid of cards, or titles only.
3. **Design your own** with `::part()` and templates.

```css
:root {
  --sm-search-layout: grid;
  --sm-search-bg: var(--color-background);
  --sm-search-font-family: var(--font-sans);
  --sm-search-radius: 0;
}
```

Put it in your theme's CSS, or in a `<style>` tag in Ghost's code injection. The [playground](playground.md) writes it for
you: change what you like and copy the result.

## You and the site's owner

Some sites let their owner choose the dialog's design too, for example in a hosting dashboard. Then:

**What the owner chose wins. Everything else is yours.**

| The owner | Layout | Colours, font, corners, sizes |
|---|---|---|
| chose nothing | yours: tokens, `--sm-search-layout`, `::part()` and templates all apply | yours |
| chose a layout | theirs. Your `::part()` rules, templates and renderers don't apply: they were made for another layout | yours, through your tokens |
| chose a colour or a font, or to show dates | yours | that one value is theirs, the others stay yours |

So **prefer tokens**: they keep your theme's look in every layout, also one you didn't pick.
A `::part()` rule that sets a colour beats the owner's colour, because it doesn't use the token.

## Layouts

Set `--sm-search-layout` on `:root`, `body` or `sm-search`. It is read when the dialog opens, so it can be
different inside a media query.

| Layout | What it shows |
|---|---|
| `list` (default) | Titles with one line of text, like Ghost's search |
| `list-images` | A small image next to each title and two lines of text |
| `grid` | Posts as cards with an image, in a wider dialog. Two columns on a phone |
| `compact` | Titles only, one line each |

### `list`

<Demo layout="list" />

### `list-images`

<Demo layout="list-images" />

### `grid`

<Demo layout="grid" dates :height="560" />

### `compact`

<Demo layout="compact" dates :height="400" />

### Good to know

Pages stand above the posts, so they are text only in every layout.

Post titles take two lines at most, and end in "…" when they don't fit.

You can still adjust a layout with `::part()`, for example `sm-search::part(item-title) { -webkit-line-clamp: 3; }`.

Some layouts have their own defaults for a few tokens, such as a wider `width` for `grid`. A token you set wins
over those too.

Images are only downloaded in a layout that shows them, in Ghost's smaller sizes where the site has them.

## Dates

`--sm-search-dates: show` adds each post's date, below its title or, in `compact`, at the end of its line. Like the layout,
it is read when the dialog opens, and the site's owner can choose differently. Pages have no date, and neither have the
results of Ghost's own search, which doesn't know them.

## Tokens

Every token is a custom property named `--sm-search-<name>`. Set it anywhere above the dialog, `:root` included.

A token applies in light and dark. If your theme has both, change the value in the same place as your own colours:

```css
:root { --sm-search-bg: #fff; }
:root[data-theme='dark'] { --sm-search-bg: #111; }
```

or let the tokens point at variables that change by themselves, as in the first example. The dialog's own dark colours
are used with `theme="dark"` or `theme="auto"` (see the [settings](settings.md)).

Sizes are multiples of `rem`, which is not the page's: it is 10px, as in Ghost's search. Change that one token to scale
the whole dialog, or set it to `0.625rem` to follow the page's font size.

### Colours

| Name | Default | Dark | Where |
|---|---|---|---|
| `bg` | `#ffffff` | `#1c1c1c` | Background |
| `fg` | `#171717` | `#fafafa` | Icons, names of tags and authors |
| `input-fg` | `#000000` | `#ffffff` | What the visitor types |
| `title-fg` | `#262626` | `#e5e5e5` | Post titles, "Show more" |
| `muted` | `#a3a3a3` | `#8a8a8a` | Group names, excerpts |
| `secondary` | `#737373` | `#a3a3a3` | Cancel |
| `placeholder` | `#9ca3af` | `#737373` | Placeholder of the search field |
| `border` | `#e5e5e5` | `#2e2e2e` | Lines between groups, border of "Show more" |
| `border-hover` | `#d4d4d4` | `#404040` | That border under the mouse |
| `button-hover-fg` | `#000000` | `#ffffff` | Its text under the mouse |
| `selected-bg` | `#f5f5f5` | `#262626` | Behind the selected result |
| `avatar-bg` | `#d4d4d4` | `#404040` | Behind author images |
| `avatar-fallback-bg` | `#e5e5e5` | `#2e2e2e` | An author's initial, without an image |
| `image-bg` | `#f5f5f5` | `#262626` | Where a post has no image |
| `highlight-bg` | `rgba(250, 204, 21, .3)` | the same | Behind a match |
| `highlight-fg` | `fg` | the same | A match in an excerpt |
| `title-highlight-fg` | `fg` | the same | A match in a title |
| `highlight-weight` | `700` | the same | Boldness of a match |
| `badge-bg` | `#f5f5f5` | `#262626` | Members-only badge |
| `badge-fg` | `#737373` | `#a3a3a3` | Its text |
| `error` | `#dc2626` | the same | Error messages |
| `spinner-track` | `#d4d4d4` | `#404040` | Spinner |
| `spinner-fg` | `#40413f` | `#d4d4d4` | Its moving part |

### Text

| Name | Default | Where |
|---|---|---|
| `font-family` | `ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"` | Name your font, or a variable that holds it. `inherit` doesn't work in a token |
| `font-size` | `1.5 × rem` | Base size |
| `line-height` | `1.5` |  |
| `input-font-size` | `1.65 × rem` | Search field, and "no results" |
| `title-font-size` | `1.65 × rem` | Titles, names |
| `title-font-weight` | `500` |  |
| `title-line-height` | `1.25` |  |
| `excerpt-font-size` | `1.4 × rem` |  |
| `small-font-size` | `1.4 × rem` | Cancel, counts, "#" |
| `section-title-font-size` | `1.2 × rem` | Group names, badges |
| `section-title-weight` | `600` |  |
| `section-title-tracking` | `.025em` | Letter spacing |
| `section-title-transform` | `uppercase` |  |

### Sizes and spacing

| Name | Default | Where |
|---|---|---|
| `rem` | `10px` | What every size is a multiple of |
| `width` | `51.2 × rem` | From 640px |
| `mobile-width` | `95vw` | Below 640px |
| `offset-top` | `8 × rem` | Space above the dialog |
| `padding-x` | `2.8 × rem` | Sides, from 640px |
| `mobile-padding-x` | `1.6 × rem` | Sides, below 640px |
| `header-padding-y` | `2 × rem` |  |
| `section-padding-y` | `1.2 × rem` |  |
| `item-padding-y` | `1.2 × rem` |  |
| `author-padding-y` | `1 × rem` |  |
| `gap` | `1.2 × rem` | Next to the search field |
| `max-height` | `70vh` | Of the results, from 640px |
| `mobile-max-height` | `calc(100vh - 172px)` | Below 640px |
| `radius` | `0.8 × rem` | The dialog's corners |
| `filter-radius` | `999px` | Corners of the filters in the search field |
| `button-radius` | `0.4 × rem` | Corners of "Show more" |
| `icon-size` | `1.6 × rem` |  |
| `clear-icon-size` | `1.1 × rem` |  |
| `avatar-size` | `2.8 × rem` |  |
| `image-aspect-ratio` | `16 / 9` |  |
| `image-radius` | `0.6 × rem` |  |

### Effects

| Name | Default | Dark | Where |
|---|---|---|---|
| `shadow` | `0 20px 25px -5px rgba(0,0,0,.1), 0 8px 10px -6px rgba(0,0,0,.1)` | `0 20px 25px -5px rgba(0,0,0,.4), 0 8px 10px -6px rgba(0,0,0,.4)` |  |
| `header-shadow` | `0 1px 3px 0 rgba(0,0,0,.1), 0 1px 2px -1px rgba(0,0,0,.1)` | `0 1px 3px 0 rgba(0,0,0,.4), 0 1px 2px -1px rgba(0,0,0,.4)` | Under the search field, once there are results |
| `duration` | `.15s` | the same | Animations |
| `backdrop` | a light grey, see-through gradient | the same | Over the page behind the dialog |
| `backdrop-filter` | `blur(2px)` | the same | On the page behind the dialog |

## Your own design

### Parts

Style a piece of the dialog from your stylesheet:

```css
sm-search::part(mark) { background: none; text-decoration: underline; }
sm-search::part(item-entry) { border-radius: 8px; }
```

| Part | What it is |
|---|---|
| `dialog`, `box` | The whole screen, and the dialog's box in it |
| `header`, `icon`, `input`, `clear`, `spinner`, `cancel` | The search field. `cancel` shows on phones |
| `filters` | What the visitor types, with the filters before it |
| `filter`, `filter-year`, `filter-tag`, `filter-author` | A chosen filter: every one, or one kind |
| `filter-icon`, `filter-icon-year`, `filter-icon-tag`, `filter-icon-author` | The calendar, "#" and author's picture (or initial) in it |
| `filter-or` | "or", between two values of the same kind |
| `filter-offer`, `filter-key` | The suggested filter after the text, and its "Tab" |
| `message`, `message-error` | What a [command](commands.md) said, under the search field: every message, or one about an error |
| `results` | The scrolling list |
| `section`, `section-posts`, `section-pages`, `section-tags`, `section-authors` | A group of results: all of them, or one |
| `section-title`, `show-more` | A group's name, and its button for more results |
| `sort` | "Newest first", next to the name of the posts |
| `item`, `item-post`, `item-tag`, `item-author` | A result: every one, or one kind |
| `item-entry` | A post or page |
| `item-selected` | The result the arrow keys or the mouse are on |
| `item-image`, `item-title`, `badge`, `item-date`, `item-excerpt` | In a post or page. With dates, `item-info` is around the badge and the date. `item-image` is hidden in the default layout; `display: block` shows it |
| `avatar`, `avatar-fallback`, `tag-prefix`, `item-count`, `item-filter` | In an author or a tag. `item-filter` is its "+ Filter" button |
| `mark` | A match |
| `empty`, `error`, `footer` | Messages, and the footer |

For example, filters without icons, or with an icon of your own:

```css
sm-search::part(filter-icon) { display: none; }
sm-search::part(filter-year)::before { content: '📅'; }
```

### Templates

Replace a result's HTML. `data-for` is `post`, `tag` or `author`; `data-field` is `title`, `excerpt`, `image`,
`badge`, `date` (empty unless dates show) or `url`. A template has one element at its top, with `part="item"` so that it can be selected:

```html
<sm-search>
  <template data-for="post">
    <a part="item"><img part="photo" data-field="image"><h4 part="item-title" data-field="title"></h4></a>
  </template>
</sm-search>
```

Your page's CSS doesn't reach inside the dialog. Give the elements a `part` to style them with `::part()`: a name from the table above also brings
the dialog's own style for it, any other name starts from nothing.

### Slots

`icon`, `header-end`, `footer` and `empty` (shown when nothing is found) take content of your own:

```html
<sm-search><p slot="empty">Nothing here. Try the <a href="/archive/">archive</a>.</p></sm-search>
```

Slots also apply when the owner chose a layout.

## What stays stable

- **Token names, layout names, part names, slots and template fields** only change in a new major version. Before
  1.0, the release notes say so.
- **Default values and the inside of a layout** can change in any version.
- Everything else inside the dialog, such as class names, `data-part` and `--_sms-*`, is private.
