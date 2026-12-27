/**
 * Default look: a pixel match of @tryghost/sodo-search's popup-modal
 * (1.9.x — the compiled Tailwind classes in its main.css).
 *
 * Theming: every design token is a public `--sm-search-*` custom property,
 * set from anywhere above the element — `:root`, `body`, or `sm-search`
 * itself — like any inherited CSS variable. We never declare the public
 * names ourselves (a declaration inside the component would beat the
 * inherited value); instead the <dialog> wrapper reads each one into a
 * private `--_sms-*` copy, with sodo's value as the fallback:
 *
 *   --_sms-bg: var(--sm-search-bg, #ffffff);
 *
 * and every rule below only uses the private copies. A value the site's owner
 * chose is set on the private copy itself (see #applyConfig in element.ts), so it
 * wins wherever the page set the public one.
 *
 * The rules find their elements by `data-part`, not by `part`: with a layout the
 * owner chose, the elements have no `part`, and a page's ::part() rules, written
 * for another layout, don't reach them.
 *
 * Sizing: sodo renders inside an iframe whose <html> is `font-size: 62.5%`,
 * so its rems are 10px. In a shadow root `rem` follows the host page, so we
 * use our own reference length instead: `--sm-search-rem` (default 10px),
 * and every size is `calc(n * rem)` with sodo's own numbers. Changing that
 * one variable scales the whole dialog; `--sm-search-rem: 0.625rem` makes it
 * follow the page's root font size instead.
 */

type Token = readonly [name: string, light: string, dark?: string];

const r = (n: number) => `calc(${n} * var(--_sms-rem))`;

const TOKENS: readonly Token[] = [
  // ---- reference length: sodo's rem ----
  ['rem', '10px'],

  // ---- colors (Tailwind names are sodo's classes) ----
  ['bg', '#ffffff', '#1c1c1c'],                  // bg-white
  ['fg', '#171717', '#fafafa'],                  // neutral-900: icons, tag + author names, title highlights
  ['input-fg', '#000000', '#ffffff'],            // the input's inherited text color in sodo's frame
  ['title-fg', '#262626', '#e5e5e5'],            // neutral-800: post titles, Show more text
  ['muted', '#a3a3a3', '#8a8a8a'],               // neutral-400: section titles, excerpts, "#", initials, no matches
  ['secondary', '#737373', '#a3a3a3'],           // neutral-500: Cancel, clear icon hover
  ['placeholder', '#9ca3af', '#737373'],         // gray-400
  ['border', '#e5e5e5', '#2e2e2e'],              // neutral-200: section dividers, Show more border
  ['border-hover', '#d4d4d4', '#404040'],        // neutral-300: Show more hover border
  ['button-hover-fg', '#000000', '#ffffff'],     // Show more hover text
  ['selected-bg', '#f5f5f5', '#262626'],         // neutral-100: selected / pointed-at result
  ['avatar-bg', '#d4d4d4', '#404040'],           // neutral-300: behind author images
  ['avatar-fallback-bg', '#e5e5e5', '#2e2e2e'],  // neutral-200: initial-letter avatar
  ['image-bg', '#f5f5f5', '#262626'],            // post image placeholder (no image / still loading)
  ['highlight-bg', 'rgba(250, 204, 21, .3)'],    // not in sodo: see-through, so it suits any background
  ['highlight-fg', 'var(--_sms-fg)'],
  ['title-highlight-fg', 'var(--_sms-fg)'],
  ['highlight-weight', '700'],
  ['badge-bg', '#f5f5f5', '#262626'],            // not in sodo: members-only badges
  ['badge-fg', '#737373', '#a3a3a3'],
  ['error', '#dc2626'],                          // not in sodo: adapter errors
  ['spinner-track', '#d4d4d4', '#404040'],
  ['spinner-fg', '#40413f', '#d4d4d4'],

  // ---- typography ----
  ['font-family', 'ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"'],
  ['font-size', r(1.5)],                         // sodo's body
  ['line-height', '1.5'],
  ['input-font-size', r(1.65)],                  // text-[1.65rem]
  ['title-font-size', r(1.65)],
  ['title-font-weight', '500'],
  ['title-line-height', '1.25'],                 // leading-tight
  ['excerpt-font-size', r(1.4)],                 // text-sm
  ['small-font-size', r(1.4)],                   // text-sm: Cancel, "#"
  ['section-title-font-size', r(1.2)],           // text-xs
  ['section-title-weight', '600'],
  ['section-title-tracking', '.025em'],          // tracking-wide
  ['section-title-transform', 'uppercase'],

  // ---- layout ----
  ['width', r(51.2)],                            // sm:max-w-lg
  ['mobile-width', '95vw'],                      // max-w-[95vw]
  ['offset-top', r(8)],                          // pt-20
  ['padding-x', r(2.8)],                         // sm:px-7
  ['mobile-padding-x', r(1.6)],                  // px-4, below 640px
  ['header-padding-y', r(2)],                    // py-5
  ['section-padding-y', r(1.2)],                 // py-3
  ['item-padding-y', r(1.2)],                    // py-3
  ['author-padding-y', r(1)],                    // py-[1rem]
  ['gap', r(1.2)],                               // me-3 / ms-3: icon → input, input → Cancel
  ['max-height', '70vh'],                        // sm:max-h-[70vh]
  ['mobile-max-height', 'calc(100vh - 172px)'],
  ['radius', r(0.8)],                            // rounded-lg
  ['filter-radius', '999px'],                    // pills
  ['button-radius', r(0.4)],                     // rounded
  ['icon-size', r(1.6)],                         // w-4 h-4
  ['clear-icon-size', r(1.1)],                   // w-[1.1rem]
  ['avatar-size', r(2.8)],                       // w-7 h-7
  ['image-aspect-ratio', '16 / 9'],              // not in sodo: post image slot, hidden unless a theme shows it
  ['image-radius', r(0.6)],

  // ---- effects ----
  ['shadow', '0 20px 25px -5px rgba(0,0,0,.1), 0 8px 10px -6px rgba(0,0,0,.1)',      // shadow-xl
    '0 20px 25px -5px rgba(0,0,0,.4), 0 8px 10px -6px rgba(0,0,0,.4)'],
  ['header-shadow', '0 1px 3px 0 rgba(0,0,0,.1), 0 1px 2px -1px rgba(0,0,0,.1)',     // shadow, once there is a query
    '0 1px 3px 0 rgba(0,0,0,.4), 0 1px 2px -1px rgba(0,0,0,.4)'],
  ['duration', '.15s'],
];

// The backdrop is a ::backdrop pseudo-element, which only inherits from the
// <dialog> in recent browsers, so it reads the public names directly instead.
const BACKDROP = 'linear-gradient(to bottom right, rgba(0,0,0,.2), rgba(0,0,0,.1))';
const BACKDROP_FILTER = 'blur(2px)';

function declarations(dark: boolean): string {
  return TOKENS.filter(([, , d]) => !dark || d !== undefined)
    .map(([name, light, d]) => `--_sms-${name}: var(--sm-search-${name}, ${dark ? d : light});`)
    .join('\n    ');
}

/**
 * The built-in layouts. `list` is sodo's. A page picks one with `--sm-search-layout`
 * or `config.layout`, the site's owner with setSiteSettings().
 */
export const LAYOUTS = ['list', 'list-images', 'grid', 'compact'] as const;

/** Every public token with its default, e.g. for docs: [['bg', '#ffffff', '#1c1c1c'], …]. */
export const DESIGN_TOKENS = TOKENS;

export const DIALOG_STYLES = /* css */ `
  *, ::before, ::after { box-sizing: border-box; }

  dialog[data-part='dialog'] {
    ${declarations(false)}
    color-scheme: light;

    padding: 0;
    border: none;
    background: transparent;
    max-width: none;
    max-height: none;
    width: 100%;
    height: 100%;
    margin: 0;
    inset: 0;
    overflow: visible;
    /* Reset what the page would otherwise pass down through the shadow boundary. */
    font-family: var(--_sms-font-family);
    font-size: var(--_sms-font-size);
    font-weight: 400;
    font-style: normal;
    line-height: var(--_sms-line-height);
    letter-spacing: normal;
    text-transform: none;
    text-align: start;
    -webkit-text-size-adjust: 100%;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    -webkit-tap-highlight-color: transparent;
    color: var(--_sms-input-fg);
  }

  /* sodo has no dark mode: this is ours, opt-in with theme="dark" or theme="auto".
     It only changes the fallbacks: a token the page sets wins in both themes. */
  :host([theme='dark']) dialog[data-part='dialog'] {
    ${declarations(true)}
    color-scheme: dark;
  }
  @media (prefers-color-scheme: dark) {
    :host([theme='auto']) dialog[data-part='dialog'] {
      ${declarations(true)}
      color-scheme: dark;
    }
  }

  dialog[data-part='dialog']::backdrop {
    background: var(--sm-search-backdrop, ${BACKDROP});
    -webkit-backdrop-filter: var(--sm-search-backdrop-filter, ${BACKDROP_FILTER});
    backdrop-filter: var(--sm-search-backdrop-filter, ${BACKDROP_FILTER});
    animation: sms-fadein var(--sm-search-duration, .15s);
  }

  .sms-shell {
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding-top: var(--_sms-offset-top);
    height: 100%;
    overflow-y: auto;
  }

  .sms-box[data-part='box'] {
    --_sms-px: var(--_sms-mobile-padding-x);
    position: relative;
    width: 100%;
    max-width: var(--_sms-mobile-width);
    background: var(--_sms-bg);
    border-radius: var(--_sms-radius);
    box-shadow: var(--_sms-shadow);
    animation: sms-popup var(--_sms-duration) ease;
  }
  @media (min-width: 640px) {
    .sms-box[data-part='box'] {
      --_sms-px: var(--_sms-padding-x);
      max-width: var(--_sms-width);
    }
  }

  /* ---- header ---- */

  .sms-field[data-part='header'] {
    position: relative;
    z-index: 10;
    display: flex;
    align-items: center;
    margin: 0;
    padding: var(--_sms-header-padding-y) var(--_sms-px);
    background: var(--_sms-bg);
    border-radius: var(--_sms-radius);
  }
  .sms-field.has-value[data-part='header'] {
    border-radius: var(--_sms-radius) var(--_sms-radius) 0 0;
    box-shadow: var(--_sms-header-shadow);
  }

  .sms-lead {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--_sms-icon-size);
    height: var(--_sms-icon-size);
    margin-inline-end: var(--_sms-gap);
    color: var(--_sms-fg);
  }
  .sms-field.has-value [data-part='icon'] { display: none; }

  [data-part='icon'] {
    display: flex;
    color: var(--_sms-fg);
  }
  [data-part='icon'] svg {
    display: block;
    width: var(--_sms-icon-size);
    height: var(--_sms-icon-size);
  }

  input[data-part='input'] {
    flex: 1 1 auto;
    min-width: 0;
    /* sodo stretches the input over the header's padding so the whole bar is clickable */
    margin: calc(-1 * var(--_sms-header-padding-y)) 0;
    margin-inline-start: calc(-1 * var(--_sms-gap));
    padding: var(--_sms-header-padding-y) 0;
    padding-inline-start: var(--_sms-gap);
    border: none;
    border-radius: 0;
    outline: none;
    background: transparent;
    color: var(--_sms-input-fg);
    font: inherit;
    font-size: var(--_sms-input-font-size);
    line-height: var(--_sms-line-height);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    -webkit-appearance: none;
    appearance: none;
  }
  input[data-part='input']::-webkit-search-cancel-button,
  input[data-part='input']::-webkit-search-decoration { -webkit-appearance: none; display: none; }
  input[data-part='input']::placeholder { color: var(--_sms-placeholder); opacity: 1; }

  button[data-part='clear'],
  button[data-part='cancel'] {
    margin: 0;
    padding: 0;
    border: none;
    background: transparent;
    font: inherit;
    cursor: pointer;
    -webkit-appearance: none;
    appearance: none;
  }

  button[data-part='clear'] {
    display: flex;
    margin-bottom: -1px;
    color: var(--_sms-fg);
  }
  button[data-part='clear']:hover { color: var(--_sms-secondary); }
  button[data-part='clear'] svg {
    display: block;
    width: var(--_sms-clear-icon-size);
    height: var(--_sms-clear-icon-size);
  }

  button[data-part='cancel'] {
    flex: none;
    margin-inline-start: auto;
    padding-inline-start: var(--_sms-gap);
    font-size: var(--_sms-small-font-size);
    color: var(--_sms-secondary);
  }
  @media (min-width: 640px) {
    button[data-part='cancel'] { display: none; }
  }

  [data-part='spinner'] {
    flex: none;
    display: flex;
    width: var(--_sms-icon-size);
    height: var(--_sms-icon-size);
  }
  [data-part='spinner'] svg {
    display: block;
    width: 100%;
    height: 100%;
    animation: sms-spin .5s linear infinite;
  }
  [data-part='spinner'] .track { fill: var(--_sms-spinner-track); }
  [data-part='spinner'] .arc { fill: var(--_sms-spinner-fg); }

  /* ---- filters, in the search field ---- */

  /* Chips and text wrap like words, onto as many lines as they need. */
  [data-part='filters'] {
    flex: 1 1 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: ${r(1)} ${r(0.6)};
    min-width: 0;
  }
  .sms-entry {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    min-width: min(100%, ${r(9)});
  }
  /* Stretched over the header it would cover the chips on the line above. */
  .has-filters input[data-part='input'] {
    margin: 0;
    padding: 0;
  }
  [data-part='filter-or'] {
    font-size: var(--_sms-small-font-size);
    color: var(--_sms-muted);
  }
  button:is([data-part~='filter'], [data-part='filter-offer'], [data-part='item-filter'], [data-part='sort']) {
    margin: 0;
    padding: 0;
    border: none;
    background: transparent;
    font: inherit;
    letter-spacing: inherit;
    cursor: pointer;
    -webkit-appearance: none;
    appearance: none;
  }
  button[data-part~='filter'] {
    display: inline-flex;
    align-items: center;
    gap: ${r(0.5)};
    max-width: 100%;
    margin-block: ${r(-0.4)};
    padding: ${r(0.2)} ${r(1)};
    border-radius: var(--_sms-filter-radius);
    background: color-mix(in srgb, currentColor 9%, transparent);
    font-size: var(--_sms-small-font-size);
    line-height: var(--_sms-line-height);
    color: var(--_sms-title-fg);
    white-space: nowrap;
    outline: none;
  }
  button[data-part~='filter'] > span { overflow: hidden; text-overflow: ellipsis; }
  [data-part~='filter-icon'] {
    flex: none;
    display: inline-flex;
    opacity: .6;
  }
  [data-part~='filter-icon'] svg { width: 1em; height: 1em; }
  [data-part~='filter-icon-author'] {
    align-items: center;
    justify-content: center;
    width: 1.4em;
    height: 1.4em;
    margin-inline-start: ${r(-0.6)};
    border-radius: 50%;
    object-fit: cover;
    background: color-mix(in srgb, currentColor 25%, transparent);
    line-height: 1;
    opacity: 1;
  }
  button[data-part~='filter']:hover { color: var(--_sms-button-hover-fg); }
  /* Backspace comes here first: selected, about to go. */
  button[data-part~='filter']:focus { background: var(--_sms-fg); color: var(--_sms-bg); }
  .sms-short { display: none; }
  @media (max-width: 639px) {
    .sms-short { display: inline; }
    .sms-long { display: none; }
  }

  button[data-part='filter-offer'] {
    flex: 0 9 auto; /* gives way to what the visitor types */
    display: flex;
    align-items: center;
    gap: ${r(0.8)};
    min-width: 0;
    margin-inline-start: ${r(0.8)};
    font-size: var(--_sms-small-font-size);
    color: var(--_sms-muted);
    white-space: nowrap;
    animation: sms-fadein var(--_sms-duration);
  }
  button[data-part='filter-offer'] > span { overflow: hidden; text-overflow: ellipsis; }
  button[data-part='filter-offer']:hover { color: var(--_sms-secondary); }
  [data-part='filter-key'] {
    flex: none;
    padding: 0 ${r(0.5)};
    border: 1px solid var(--_sms-border-hover);
    border-radius: var(--_sms-button-radius);
    font: inherit;
    font-size: var(--_sms-section-title-font-size);
  }
  /* No Tab key: the offer looks like the button it is. */
  @media (hover: none) {
    [data-part='filter-key'] { display: none; }
    button[data-part='filter-offer']::before { content: '+'; margin-inline-end: ${r(-0.4)}; }
    button[data-part='filter-offer'] {
      margin-block: ${r(-0.4)};
      padding: ${r(0.2)} ${r(1)};
      border: 1px dashed var(--_sms-border-hover);
      border-radius: var(--_sms-filter-radius);
    }
  }

  button[data-part='item-filter'] {
    flex: none;
    margin-inline-start: auto;
    padding-inline-start: var(--_sms-gap);
    font-size: var(--_sms-small-font-size);
    color: var(--_sms-muted);
  }
  button[data-part='item-filter']:hover { color: var(--_sms-fg); }

  button[data-part='sort'] {
    float: inline-end;
    text-transform: none;
    font-weight: 400;
    color: var(--_sms-muted);
  }
  button[data-part='sort']:hover { color: var(--_sms-fg); }
  button[data-part='sort'][aria-pressed='true'] { font-weight: var(--_sms-section-title-weight); color: var(--_sms-fg); }
  button[data-part='sort']:focus-visible { outline: 2px solid var(--_sms-secondary); outline-offset: 2px; }

  /* ---- what a command said ---- */

  [data-part~='message'] {
    margin: 0;
    padding: ${r(1.6)} var(--_sms-px);
    border-top: 1px solid var(--_sms-border);
    font-size: var(--_sms-font-size);
    line-height: var(--_sms-line-height);
    color: var(--_sms-title-fg);
  }
  [data-part~='message-error'] { color: var(--_sms-error); }

  /* ---- results ---- */

  [data-part='results'] {
    max-height: var(--_sms-mobile-max-height);
    margin-top: -1px;
    overflow-y: auto;
  }
  [data-part='results']:empty { display: none; }
  @media (min-width: 640px) {
    [data-part='results'] { max-height: var(--_sms-max-height); }
  }

  [data-part~='section'] {
    padding: var(--_sms-section-padding-y) var(--_sms-px);
    border-top: 1px solid var(--_sms-border);
  }

  [data-part='section-title'] {
    margin: 0 0 ${r(0.4)};
    font-size: var(--_sms-section-title-font-size);
    font-weight: var(--_sms-section-title-weight);
    letter-spacing: var(--_sms-section-title-tracking);
    text-transform: var(--_sms-section-title-transform);
    color: var(--_sms-muted);
  }

  a[data-part~='item'] {
    display: flex;
    align-items: center;
    margin: 0 calc(-1 * var(--_sms-px));
    padding: var(--_sms-item-padding-y) var(--_sms-px);
    color: inherit;
    text-decoration: none;
    cursor: pointer;
    outline: none;
  }
  a[data-part~='item-entry'] { display: block; }
  a[data-part~='item-author'] {
    padding-top: var(--_sms-author-padding-y);
    padding-bottom: var(--_sms-author-padding-y);
  }

  a[data-part~='item'][data-part~='item-selected'] {
    background: var(--_sms-selected-bg);
  }

  [data-part='item-title'] {
    flex: 0 1 auto;
    min-width: 0;
    margin: 0;
    font-size: var(--_sms-title-font-size);
    font-weight: var(--_sms-title-font-weight);
    line-height: var(--_sms-title-line-height);
    color: var(--_sms-fg);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  a[data-part~='item-entry'] [data-part='item-title'] {
    color: var(--_sms-title-fg);
    /* Two lines at most, then an ellipsis; sodo shows them all. */
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    white-space: normal;
    overflow-wrap: anywhere; /* a long URL or number run must not push out of the dialog / a card */
  }

  [data-part='item-excerpt'] {
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere; /* for layouts that let it wrap (white-space: normal) */
    font-size: var(--_sms-excerpt-font-size);
    line-height: var(--_sms-line-height);
    color: var(--_sms-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  mark[data-part='mark'] {
    background: var(--_sms-highlight-bg);
    color: var(--_sms-highlight-fg);
    font-weight: var(--_sms-highlight-weight);
  }
  [data-part='item-title'] mark[data-part='mark'] {
    color: var(--_sms-title-highlight-fg);
  }

  /* Post image slot: sodo shows none, so hidden. A theme turns it on with
     sm-search::part(item-image) { display: block }, the layouts below too. */
  [data-part~='item-image'] {
    display: none;
    width: 100%;
    aspect-ratio: var(--_sms-image-aspect-ratio);
    overflow: hidden;
    border-radius: var(--_sms-image-radius);
    background: var(--_sms-image-bg);
  }
  [data-part~='item-image'] img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  [data-part='avatar'],
  [data-part='avatar-fallback'] {
    flex: none;
    width: var(--_sms-avatar-size);
    height: var(--_sms-avatar-size);
    margin-inline-end: ${r(0.8)};
    border-radius: 9999px;
  }
  [data-part='avatar'] {
    display: block;
    object-fit: cover;
    background: var(--_sms-avatar-bg);
  }
  [data-part='avatar-fallback'] {
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--_sms-avatar-fallback-bg);
    color: var(--_sms-muted);
    font-weight: 700;
  }

  [data-part='tag-prefix'] {
    flex: none;
    margin-inline-end: ${r(0.8)};
    font-size: var(--_sms-small-font-size);
    font-weight: 700;
    color: var(--_sms-muted);
  }

  [data-part='item-count'] {
    flex: none;
    margin-inline-start: auto;
    padding-inline-start: var(--_sms-gap);
    font-size: var(--_sms-small-font-size);
    color: var(--_sms-muted);
  }

  [data-part='badge'] {
    display: inline-block;
    margin: ${r(0.4)} 0 ${r(0.2)};
    padding: 1px ${r(0.8)};
    border-radius: 9999px;
    font-size: var(--_sms-section-title-font-size);
    line-height: var(--_sms-line-height);
    background: var(--_sms-badge-bg);
    color: var(--_sms-badge-fg);
  }

  [data-part='item-info'] {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 ${r(0.8)};
  }
  [data-part='item-date'] {
    margin: ${r(0.3)} 0 ${r(0.1)};
    font-size: var(--_sms-section-title-font-size);
    line-height: var(--_sms-line-height);
    color: var(--_sms-muted);
  }

  [data-part='show-more'] {
    display: block;
    width: 100%;
    margin: ${r(1.2)} 0;
    padding: ${r(1)};
    border: 1px solid var(--_sms-border);
    border-radius: var(--_sms-button-radius);
    background: transparent;
    font: inherit;
    font-weight: 600;
    color: var(--_sms-title-fg);
    cursor: pointer;
    transition: color var(--_sms-duration) ease, border-color var(--_sms-duration) ease;
    -webkit-appearance: none;
    appearance: none;
  }
  [data-part='show-more']:hover {
    border-color: var(--_sms-border-hover);
    color: var(--_sms-button-hover-fg);
  }

  /* ---- layouts; the default, list, is everything above ---- */

  dialog[data-layout='list-images'] {
    --_sms-image-aspect-ratio: var(--sm-search-image-aspect-ratio, 4 / 3);
  }
  [data-layout='list-images'] a[data-part~='item-entry'] {
    display: grid;
    grid-template-columns: ${r(9.6)} minmax(0, 1fr);
    grid-template-rows: auto auto 1fr;
    column-gap: ${r(1.4)};
    align-items: start;
  }
  [data-layout='list-images'] a[data-part~='item-entry'] > * { grid-column: 2; }
  [data-layout='list-images'] a[data-part~='item-entry'] > [data-part~='item-image'] {
    display: block;
    grid-column: 1;
    grid-row: 1 / span 3;
  }
  [data-layout='list-images'] a[data-part~='item-entry'] > [data-part='badge'] { justify-self: start; }

  /* Everything in columns, and posts as cards. A card spans four rows of the grid (image, title,
     badge, excerpt) and shares them with its neighbours, so across a row they all start on the
     same lines. */
  dialog[data-layout='grid'] {
    --_sms-width: var(--sm-search-width, ${r(88)});
    --_sms-max-height: var(--sm-search-max-height, 78vh);
    --_sms-card: ${r(15)};
  }
  @media (min-width: 640px) {
    dialog[data-layout='grid'] { --_sms-card: ${r(22)}; }
  }
  [data-layout='grid'] [data-part~='section'] {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(var(--_sms-card), 100%), 1fr));
    column-gap: ${r(2)};
  }
  [data-layout='grid'] [data-part~='section'] > :is([data-part='section-title'], [data-part='show-more']) { grid-column: 1 / -1; }
  [data-layout='grid'] a[data-part~='item'] {
    min-width: 0;
    margin: 0 ${r(-0.8)};
    padding-inline: ${r(0.8)};
    border-radius: calc(var(--_sms-image-radius) + ${r(0.4)});
  }
  [data-layout='grid'] a[data-part~='item-entry'] {
    display: grid;
    grid-row: span 4;
    grid-template-rows: subgrid;
    row-gap: 0;
    align-items: start;
    margin-bottom: ${r(0.8)};
    padding-block: ${r(0.8)};
  }
  [data-layout='grid'] a[data-part~='item-entry'] > [data-part~='item-image'] {
    display: block;
    grid-row: 1;
    margin-bottom: ${r(1)};
  }
  [data-layout='grid'] a[data-part~='item-entry'] > [data-part='item-title'] { grid-row: 2; }
  [data-layout='grid'] a[data-part~='item-entry'] > :is([data-part='badge'], [data-part='item-info']) { grid-row: 3; justify-self: start; }
  [data-layout='grid'] a[data-part~='item-entry'] > [data-part='item-excerpt'] { grid-row: 4; margin-top: ${r(0.4)}; }

  [data-layout='grid'] [data-part='item-excerpt'],
  [data-layout='list-images'] [data-part='item-excerpt'] {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    white-space: normal;
  }

  /* Pages stand above the posts, so they take little room: no images, and a small "Show more". */
  :is([data-layout='list-images'], [data-layout='grid']) [data-part~='section-pages'] a[data-part~='item-entry'] { display: block; grid-row: auto; margin-bottom: 0; }
  :is([data-layout='list-images'], [data-layout='grid']) [data-part~='section-pages'] a[data-part~='item-entry'] > [data-part~='item-image'] { display: none; }
  [data-part~='section-pages'] > [data-part='show-more'] {
    justify-self: start;
    width: auto;
    margin: 0 0 ${r(0.4)};
    padding: ${r(0.4)} 0;
    border: 0;
    font-size: var(--_sms-small-font-size);
    font-weight: 500;
    color: var(--_sms-secondary);
  }

  /* Titles only, one line each. */
  dialog[data-layout='compact'] {
    --_sms-title-font-size: var(--sm-search-title-font-size, ${r(1.5)});
    --_sms-section-padding-y: var(--sm-search-section-padding-y, ${r(0.8)});
    --_sms-item-padding-y: var(--sm-search-item-padding-y, ${r(0.6)});
    --_sms-author-padding-y: var(--sm-search-author-padding-y, ${r(0.6)});
    --_sms-avatar-size: var(--sm-search-avatar-size, ${r(2)});
  }
  [data-layout='compact'] a[data-part~='item-entry'] { display: flex; }
  [data-layout='compact'] a[data-part~='item-entry'] [data-part='item-title'] {
    display: block;
    white-space: nowrap;
  }
  [data-layout='compact'] a[data-part~='item-entry'] > [data-part='badge'] { flex: none; margin: 0; margin-inline-start: ${r(0.8)}; }
  [data-layout='compact'] [data-part='item-info'] {
    flex: 1 0 auto;
    flex-wrap: nowrap;
    padding-inline-start: ${r(0.8)};
  }
  [data-layout='compact'] [data-part='item-info'] > * { margin: 0; }
  [data-layout='compact'] [data-part='item-date'] { margin-inline-start: auto; }
  [data-layout='compact'] [data-part='item-excerpt'] { display: none; }

  /* No matches: sodo keeps 28px side padding here even on mobile, and renders it outside
     the results scroller, so it isn't pulled up by that scroller's -1px margin. */
  .sms-empty { display: block; margin-top: 1px; padding: ${r(1.6)} var(--_sms-padding-x); }
  [data-part='empty'],
  [data-part='error'] {
    margin: 0;
    font-size: var(--_sms-input-font-size);
    line-height: var(--_sms-line-height);
    color: var(--_sms-muted);
  }
  [data-part='error'] {
    margin-top: 1px;
    padding: ${r(1.6)} var(--_sms-padding-x);
    color: var(--_sms-error);
  }

  [data-part='footer'] {
    display: block;
    padding: ${r(0.8)} var(--_sms-px);
    font-size: var(--_sms-section-title-font-size);
    color: var(--_sms-muted);
    text-align: end;
    border-top: 1px solid var(--_sms-border);
  }

  [hidden] { display: none !important; }

  @keyframes sms-popup {
    0% { opacity: 0; transform: translateY(-20px); }
    1% { opacity: 0; transform: translateY(20px); }
    100% { opacity: 1; transform: translateY(0); }
  }
  @keyframes sms-fadein {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes sms-spin { to { transform: rotate(360deg); } }

  @media (prefers-reduced-motion: reduce) {
    .sms-box[data-part='box'],
    dialog[data-part='dialog']::backdrop { animation: none; }
    [data-part='spinner'] svg { animation-duration: 1.2s; }
  }
`;
