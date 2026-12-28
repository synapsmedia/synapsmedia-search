<script setup lang="ts">
import { computed, ref } from 'vue';
import { useData, withBase } from 'vitepress';
import Preview from './Preview.vue';

defineProps<{ cdn: string }>();
const { isDark } = useData();
const layouts = [['list', 'List'], ['list-images', 'Images'], ['grid', 'Grid'], ['compact', 'Compact']] as const;
const layout = ref('grid');
const settings = computed(() => ({
  config: { layout: layout.value, theme: isDark.value ? 'dark' : 'light', dates: 'show' },
  query: 'garden',
}));

const features = [
  ['Takes Ghost’s place', 'Search buttons, Ctrl+K and links to #/search keep working. Out of the box it looks like the search your readers know.', '/install'],
  ['Finds every word', 'Ghost’s own search only knows titles and excerpts. With a Pagefind index readers search whole posts, from static files and without a server.', '/pagefind'],
  ['Weighs next to nothing', 'A page loads 3 KB. The rest comes when somebody reaches for the search button.', '/install'],
  ['Wears your design', 'Four layouts, 60 design tokens, and templates for when that isn’t enough.', '/theming'],
  ['Narrows down', '“garden 2026” offers the year as a filter. Tags and authors work the same way, and there is nothing to set up.', '/filters'],
  ['Speaks 46 languages', 'It follows your site’s language, right-to-left scripts included. Every text can be changed.', '/languages'],
] as const;
</script>

<template>
  <div class="home">
    <section class="hero">
      <h1>A better <mark>search</mark> for your Ghost site</h1>
      <p>A search dialog that replaces the one in Ghost. Open source, one line to install, and yours to style.</p>
      <div class="actions">
        <a class="button main" :href="withBase('/install')">Install it</a>
        <a class="button" :href="withBase('/playground')">Open the playground</a>
      </div>
    </section>

    <section class="stage" aria-label="Live example">
      <div class="tabs" role="group" aria-label="Layout"><button v-for="[id, name] in layouts" :key="id" type="button" :aria-pressed="layout === id" @click="layout = id">{{ name }}</button><span>This is the real thing. Try “coffee” or “garden 2026”.</span></div>
      <div class="frame"><Preview :settings="settings" label="Live example of the search dialog on a sample blog" /></div>
    </section>

    <section class="features">
      <a v-for="[title, text, link] in features" :key="title" :href="withBase(link)"><h2>{{ title }}</h2><p>{{ text }}</p></a>
    </section>

    <section class="install">
      <div>
        <h2>One line in code injection</h2>
        <p>In Ghost: Settings → Code injection → Site header. Your readers get the new search right away.</p>
      </div>
      <pre tabindex="0"><code>&lt;script src="{{ cdn }}/loader-ghost.js"&gt;&lt;/script&gt;</code></pre>
      <p class="more">Rather have it done? <a :href="withBase('/ai')">Give your AI assistant one of our prompts</a>.</p>
    </section>
  </div>
</template>

<style scoped>
.home { max-width: 1152px; margin: 0 auto; padding: 0 24px 40px; }
.hero { padding: clamp(48px, 9vw, 104px) 0 clamp(36px, 5vw, 60px); max-width: 860px; }
h1 { font: 700 clamp(42px, 7.6vw, 86px)/1.02 var(--font-display); letter-spacing: -.035em; text-wrap: balance; }
h1 mark { background: linear-gradient(transparent 14%, var(--marker) 14% 92%, transparent 92%); color: var(--ink); padding: 0 .09em; margin: 0 -.05em; border-radius: .06em; }
.dark h1 mark { color: var(--ink); }
.hero p { margin: 24px 0 0; max-width: 560px; font-size: clamp(18px, 2vw, 21px); line-height: 1.5; color: var(--vp-c-text-2); }
.actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
.button { padding: 11px 22px; border-radius: 10px; border: 1px solid var(--vp-c-text-3); font-weight: 600; font-size: 16px; line-height: 24px; color: var(--vp-c-text-1); transition: background .2s, border-color .2s; }
.button:hover { border-color: var(--vp-c-text-1); }
.button.main { background: var(--vp-c-text-1); border-color: var(--vp-c-text-1); color: var(--vp-c-bg); }
.button.main:hover { background: var(--vp-c-text-2); }
.stage { border: 1px solid var(--vp-c-divider); border-radius: 16px; overflow: hidden; background: var(--vp-c-bg-elv); box-shadow: 0 30px 80px -50px rgb(0 0 0 / .55); }
.tabs { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 10px; border-bottom: 1px solid var(--vp-c-divider); }
.tabs button { padding: 5px 14px; border-radius: 8px; font-size: 14px; line-height: 22px; font-weight: 500; color: var(--vp-c-text-2); }
.tabs button:hover { color: var(--vp-c-text-1); }
.tabs button[aria-pressed='true'] { background: var(--marker); color: var(--ink); }
.tabs span { margin-left: auto; padding: 0 8px; font-size: 13px; color: var(--vp-c-text-2); }
.frame { height: min(620px, 78vh); }
.features { display: grid; grid-template-columns: repeat(3, 1fr); gap: 40px 36px; margin: clamp(56px, 8vw, 96px) 0; }
.features a { color: inherit; }
.features h2 { display: inline; font: 650 22px/1.3 var(--font-display); letter-spacing: -.01em; background: linear-gradient(var(--marker), var(--marker)) 0 92% / 0 34% no-repeat; transition: background-size .3s; }
.features a:hover h2, .features a:focus-visible h2 { background-size: 100% 34%; }
.dark .features h2 { background-size: 0 3px; }
.dark .features a:hover h2, .dark .features a:focus-visible h2 { background-size: 100% 3px; }
.features p { margin: 8px 0 0; font-size: 15.5px; line-height: 1.6; color: var(--vp-c-text-2); }
.install { display: grid; gap: 20px; padding: clamp(24px, 4vw, 44px); border-radius: 16px; background: var(--ink); color: #f4f2ea; }
.dark .install { background: #26251f; }
.install h2 { font: 700 clamp(26px, 3.4vw, 36px)/1.15 var(--font-display); letter-spacing: -.02em; }
.install p { margin: 10px 0 0; color: #b9b5a7; line-height: 1.6; }
.install pre { margin: 0; padding: 16px 18px; white-space: pre-wrap; overflow-wrap: anywhere; border-radius: 10px; background: rgb(255 255 255 / .07); font-size: 14px; }
.install code { font-family: var(--vp-font-family-mono); color: var(--marker); }
.install .more { margin: 0; }
.install a { color: #f4f2ea; text-decoration: underline; text-decoration-color: var(--marker); text-underline-offset: 4px; }
@media (max-width: 960px) { .features { grid-template-columns: 1fr 1fr; } }
@media (max-width: 640px) { .features { grid-template-columns: 1fr; gap: 28px; } .tabs span { display: none; } .tabs button { flex: 1; padding: 5px 4px; } .frame { height: 520px; } }
</style>
