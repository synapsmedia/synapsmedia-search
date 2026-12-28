# Commands

A script on your page can let visitors run something from the search field. They type `/theme dark` and press Enter:

```js
document.addEventListener('sm-search:ready', ({ target }) => {
  target.registerCommand('theme', async ([theme]) => {
    if (theme !== 'dark' && theme !== 'light') {
      return { message: 'Type /theme dark or /theme light', error: true };
    }
    target.config = { theme };
    return { message: `The ${theme} theme is on` };
  });
});
```

The dialog comes without any commands. Until you add one, `/theme` is a search like any other.

## The function

It gets the words after the name as a list, and `{ locale, dir, element, t }`. It can be `async`, and returns one of these:

| Returns | What happens |
|---|---|
| `{ message }` | The message shows under the search field, which is emptied |
| `{ message, error: true }` | The same, but the text stays so that the visitor can correct it |
| nothing | The field is emptied |

If the function throws an error, the dialog shows its own error message.

## The name

- Letters, digits and `-`. Capitals don't matter to the visitor.
- A name that is taken is replaced.
- `registerCommand` returns a function that removes the command again.

Once a command exists, its name and the beginning of it (`/the`) aren't searched for, so no results flash by while
somebody types it.

The message is a [part](theming.md#parts), so you can style it: `sm-search::part(message)`, and
`sm-search::part(message-error)` for errors.

## In an adapter

Register commands in `init`:

```js
init({ element }) {
  element.registerCommand('random', () => { location.href = '/random/'; });
}
```
