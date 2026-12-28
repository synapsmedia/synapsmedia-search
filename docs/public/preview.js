const here = new URL('./', location.href).href;
const ghost = fetch(`${here}sample/ghost.json`).then((response) => response.json());

// Ghost's own search asks Ghost's Content API. Here the sample blog answers, so the real adapter runs.
const realFetch = window.fetch;
window.fetch = async (address, options) => {
  const url = new URL(address, here);
  if (!url.pathname.includes('/ghost/api/content/')) return realFetch(address, options);
  const content = await ghost;
  const kind = url.pathname.split('/').at(-2);
  return Response.json({ [kind]: kind === 'posts' ? content.posts.map((post) => ({ ...post, feature_image: here + post.feature_image })) : content[kind].map((item) => ({ ...item, ...(item.profile_image ? { profile_image: here + item.profile_image } : {}) })) });
};

const [{ defineSynapsMediaSearch, bindTriggers, pickLocale }, adapters, languages] = await Promise.all([
  import('./sm-search/search.js'),
  Promise.all([import('./sm-search/adapters/ghost.js'), import('./sm-search/adapters/pagefind.js')]),
  realFetch(`${here}sm-search/labels.json`).then((response) => response.json()).then(Object.keys),
]);
defineSynapsMediaSearch();

const posts = (await ghost).posts.slice(0, 12);
document.querySelector('main').append(...posts.map(({ title, feature_image }) => {
  const article = document.createElement('article');
  article.innerHTML = '<img alt="" loading="lazy"><h2></h2>';
  article.firstChild.src = feature_image;
  article.lastChild.textContent = title;
  return article;
}));

// Inside another page the dialog must not take the focus from it, nor scroll it here.
const embedded = window.parent !== window;
let touched = !embedded;
for (const event of ['pointerdown', 'keydown']) addEventListener(event, () => { touched = true; }, { capture: true });
const focus = HTMLElement.prototype.focus;
HTMLElement.prototype.focus = function (options) {
  if (touched) focus.call(this, { ...options, preventScroll: true });
};
const showModal = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function () {
  const outside = embedded ? window.parent.document.activeElement : null;
  const { scrollX, scrollY } = embedded ? window.parent : window;
  showModal.call(this);
  if (touched) return;
  window.frameElement.blur();
  if (outside !== window.frameElement) outside?.focus({ preventScroll: true });
  window.parent.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' });
};

let search;
let engine;
/** The last search the page around this one asked for: the visitor's own typing stays. */
let asked;
const env = { adminUrl: here.slice(0, -1), siteUrl: here, contentApiKey: 'sample', locale: 'en', params: {} };

/** A new element for each engine: what an adapter found doesn't belong to the other one. */
function create(name) {
  search?.remove();
  engine = name;
  asked = undefined;
  search = document.createElement('sm-search');
  const [ghostAdapter, pagefindAdapter] = adapters;
  search.adapter = name === 'ghost' ? ghostAdapter.createAdapter({}, env) : pagefindAdapter.createAdapter({ index: `${here}sample/index/`, siteUrl: here }, env);
  search.addEventListener('sm-search:select', (event) => {
    event.preventDefault();
    const note = document.querySelector('#note');
    note.textContent = `This would open “${event.detail.item.title}”`;
    note.hidden = false;
    clearTimeout(note.timer);
    note.timer = setTimeout(() => { note.hidden = true; }, 2200);
  });
  document.body.append(search);
}
bindTriggers({ show: () => search.show() });

const LOOK = { theme: null, layout: null, dates: null, pageSize: null, hiddenSections: null };

async function apply({ engine: wanted = 'pagefind', config = {}, labels = {}, tokens = {}, locale = 'en', query, open = true, dark = config.theme === 'dark' || (config.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches) } = {}) {
  if (wanted !== engine) create(wanted);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('#design').textContent = `:root{${Object.entries(tokens).map(([name, value]) => `--sm-search-${name}:${value};`).join('')}}`;
  const pack = pickLocale(locale, languages);
  search.translations = pack ? (await import(`./sm-search/locales/${pack}.js`)).default : null;
  search.setAttribute('locale', locale);
  search.labels = { searchPlaceholder: null, ...labels };
  search.config = { ...LOOK, ...config };
  if (!open) return;
  search.show();
  if (query !== undefined && query !== asked) search.search(asked = query);
  else search.refresh();
}

addEventListener('message', (event) => {
  if (event.source === window.parent && event.origin === location.origin && event.data?.preview) apply(event.data.preview);
});
if (location.hash.length > 1) apply(JSON.parse(decodeURIComponent(location.hash.slice(1))));
else if (!embedded) apply();
window.parent.postMessage({ previewReady: true }, location.origin);
