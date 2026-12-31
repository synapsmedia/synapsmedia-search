# Texts and languages

The dialog speaks the language of your site: the one under **Settings → Publication language** in Ghost Admin.
48 languages come with it, and English. Arabic, Hebrew, Persian and Urdu run from right to left.

<Demo locale="tr" query="coffee" :height="380" />

To use another language than the site's, set [`locale`](settings.md#search-engine-and-language).

## Change a text

In a [JSON block](settings.md#in-a-json-block) on the page, or with `target.labels` in JavaScript:

```html
<script type="application/json" data-sm-search-config>
{
  "labels": {
    "searchPlaceholder": "Search 400 recipes",
    "noResults": "Nothing found. Try an ingredient."
  }
}
</script>
```

| Name | English text |
|---|---|
| `searchPlaceholder` | Search posts, tags and authors |
| `cancel` | Cancel |
| `clearSearch` | Clear search |
| `posts` | Posts |
| `postsAndPages` | Posts & Pages |
| `pages` | Pages |
| `authors` | Authors |
| `tags` | Tags |
| `results` | Results |
| `showMoreResults` | Show more results |
| `noResults` | No matches found |
| `loading` | Searching… |
| `error` | Something went wrong. Please try again. |
| `membersOnly` | Members only |
| `paidMembersOnly` | Paid members only |
| `untitled` | Untitled |
| `newestFirst` | Newest first |
| `publishedIn` | Published in {year} |
| `filter` | Filter |
| `removeFilter` | Remove filter |

Some of these are only read out by screen readers.

## Which text wins

From weakest to strongest:

1. the built-in English;
2. the language's own texts;
3. texts from an [adapter](adapters.md), such as ones the site's owner chose in a dashboard;
4. the `labels` of the page.

The results are called `postsAndPages` when pages can be among them, and `posts` otherwise. If you only change `posts`,
your text is used for both.

All texts of all languages are in one file, for tools that want to show them: `%CDN%/labels.json`.

## Improve a translation

Most translations come from Ghost's own search. Texts that Ghost doesn't have are in English until somebody
translates them. The files are in
[`src/locales`](https://github.com/synapsmedia/synapsmedia-search/tree/main/src/locales): a pull request is welcome.
