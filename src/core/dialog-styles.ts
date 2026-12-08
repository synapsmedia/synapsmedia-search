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
 * and every rule below only uses the private copies.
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
  ['highlight-bg', 'transparent'],
  ['highlight-fg', 'inherit'],                   // excerpt matches keep the excerpt color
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

/** Every public token with its default, e.g. for docs: [['bg', '#ffffff', '#1c1c1c'], …]. */
export const DESIGN_TOKENS = TOKENS;

export const DIALOG_STYLES = /* css */ `
  *, ::before, ::after { box-sizing: border-box; }

  dialog[part='dialog'] {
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
  :host([theme='dark']) dialog[part='dialog'] {
    ${declarations(true)}
    color-scheme: dark;
  }
  @media (prefers-color-scheme: dark) {
    :host([theme='auto']) dialog[part='dialog'] {
      ${declarations(true)}
      color-scheme: dark;
    }
  }

  dialog[part='dialog']::backdrop {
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

  .sms-box[part='box'] {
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
    .sms-box[part='box'] {
      --_sms-px: var(--_sms-padding-x);
      max-width: var(--_sms-width);
    }
  }

  /* ---- header ---- */

  .sms-field[part='header'] {
    position: relative;
    z-index: 10;
    display: flex;
    align-items: center;
    margin: 0;
    padding: var(--_sms-header-padding-y) var(--_sms-px);
    background: var(--_sms-bg);
    border-radius: var(--_sms-radius);
  }
  .sms-field.has-value[part='header'] {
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
  .sms-field.has-value [part='icon'] { display: none; }

  [part='icon'] {
    display: flex;
    color: var(--_sms-fg);
  }
  [part='icon'] svg {
    display: block;
    width: var(--_sms-icon-size);
    height: var(--_sms-icon-size);
  }

  input[part='input'] {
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
  input[part='input']::-webkit-search-cancel-button,
  input[part='input']::-webkit-search-decoration { -webkit-appearance: none; display: none; }
  input[part='input']::placeholder { color: var(--_sms-placeholder); opacity: 1; }

  button[part='clear'],
  button[part='cancel'] {
    margin: 0;
    padding: 0;
    border: none;
    background: transparent;
    font: inherit;
    cursor: pointer;
    -webkit-appearance: none;
    appearance: none;
  }

  button[part='clear'] {
    display: flex;
    margin-bottom: -1px;
    color: var(--_sms-fg);
  }
  button[part='clear']:hover { color: var(--_sms-secondary); }
  button[part='clear'] svg {
    display: block;
    width: var(--_sms-clear-icon-size);
    height: var(--_sms-clear-icon-size);
  }

  button[part='cancel'] {
    flex: none;
    margin-inline-start: var(--_sms-gap);
    font-size: var(--_sms-small-font-size);
    color: var(--_sms-secondary);
  }
  @media (min-width: 640px) {
    button[part='cancel'] { display: none; }
  }

  [part='spinner'] {
    flex: none;
    display: flex;
    width: var(--_sms-icon-size);
    height: var(--_sms-icon-size);
  }
  [part='spinner'] svg {
    display: block;
    width: 100%;
    height: 100%;
    animation: sms-spin .5s linear infinite;
  }
  [part='spinner'] .track { fill: var(--_sms-spinner-track); }
  [part='spinner'] .arc { fill: var(--_sms-spinner-fg); }

  /* ---- results ---- */

  [part='results'] {
    max-height: var(--_sms-mobile-max-height);
    margin-top: -1px;
    overflow-y: auto;
  }
  [part='results']:empty { display: none; }
  @media (min-width: 640px) {
    [part='results'] { max-height: var(--_sms-max-height); }
  }

  [part~='section'] {
    padding: var(--_sms-section-padding-y) var(--_sms-px);
    border-top: 1px solid var(--_sms-border);
  }

  [part='section-title'] {
    margin: 0 0 ${r(0.4)};
    font-size: var(--_sms-section-title-font-size);
    font-weight: var(--_sms-section-title-weight);
    letter-spacing: var(--_sms-section-title-tracking);
    text-transform: var(--_sms-section-title-transform);
    color: var(--_sms-muted);
  }

  a[part~='item'] {
    display: flex;
    align-items: center;
    margin: 0 calc(-1 * var(--_sms-px));
    padding: var(--_sms-item-padding-y) var(--_sms-px);
    color: inherit;
    text-decoration: none;
    cursor: pointer;
    outline: none;
  }
  a[part~='item-entry'] { display: block; }
  a[part~='item-author'] {
    padding-top: var(--_sms-author-padding-y);
    padding-bottom: var(--_sms-author-padding-y);
  }

  a[part~='item'][part~='item-selected'] {
    background: var(--_sms-selected-bg);
  }

  [part='item-title'] {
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
  a[part~='item-entry'] [part='item-title'] {
    color: var(--_sms-title-fg);
    white-space: normal;
    overflow: visible;
    overflow-wrap: anywhere; /* a long URL or number run must not push out of the dialog / a card */
  }

  [part='item-excerpt'] {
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

  mark[part='mark'] {
    background: var(--_sms-highlight-bg);
    color: var(--_sms-highlight-fg);
    font-weight: var(--_sms-highlight-weight);
  }
  [part='item-title'] mark[part='mark'] {
    color: var(--_sms-title-highlight-fg);
  }

  /* Post image slot: sodo shows none, so hidden. A theme turns it on with
     sm-search::part(item-image) { display: block } (see the demo's grid style). */
  [part~='item-image'] {
    display: none;
    width: 100%;
    aspect-ratio: var(--_sms-image-aspect-ratio);
    overflow: hidden;
    border-radius: var(--_sms-image-radius);
    background: var(--_sms-image-bg);
  }
  [part~='item-image'] img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  [part='avatar'],
  [part='avatar-fallback'] {
    flex: none;
    width: var(--_sms-avatar-size);
    height: var(--_sms-avatar-size);
    margin-inline-end: ${r(0.8)};
    border-radius: 9999px;
  }
  [part='avatar'] {
    display: block;
    object-fit: cover;
    background: var(--_sms-avatar-bg);
  }
  [part='avatar-fallback'] {
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--_sms-avatar-fallback-bg);
    color: var(--_sms-muted);
    font-weight: 700;
  }

  [part='tag-prefix'] {
    flex: none;
    margin-inline-end: ${r(0.8)};
    font-size: var(--_sms-small-font-size);
    font-weight: 700;
    color: var(--_sms-muted);
  }

  [part='item-count'] {
    flex: none;
    margin-inline-start: auto;
    padding-inline-start: var(--_sms-gap);
    font-size: var(--_sms-small-font-size);
    color: var(--_sms-muted);
  }

  [part='badge'] {
    display: inline-block;
    margin: ${r(0.4)} 0 ${r(0.2)};
    padding: 1px ${r(0.8)};
    border-radius: 9999px;
    font-size: var(--_sms-section-title-font-size);
    line-height: var(--_sms-line-height);
    background: var(--_sms-badge-bg);
    color: var(--_sms-badge-fg);
  }

  [part='show-more'] {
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
  [part='show-more']:hover {
    border-color: var(--_sms-border-hover);
    color: var(--_sms-button-hover-fg);
  }

  /* No matches: sodo keeps 28px side padding here even on mobile, and renders it outside
     the results scroller, so it isn't pulled up by that scroller's -1px margin. */
  .sms-empty { display: block; margin-top: 1px; padding: ${r(1.6)} var(--_sms-padding-x); }
  [part='empty'],
  [part='error'] {
    margin: 0;
    font-size: var(--_sms-input-font-size);
    line-height: var(--_sms-line-height);
    color: var(--_sms-muted);
  }
  [part='error'] {
    margin-top: 1px;
    padding: ${r(1.6)} var(--_sms-padding-x);
    color: var(--_sms-error);
  }

  [part='footer'] {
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
    .sms-box[part='box'],
    dialog[part='dialog']::backdrop { animation: none; }
    [part='spinner'] svg { animation-duration: 1.2s; }
  }
`;
