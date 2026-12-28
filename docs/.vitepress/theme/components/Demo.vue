<script setup lang="ts">
/** A live example in a page: <Demo layout="grid" query="garden" />. */
import { computed } from 'vue';
import { useData, withBase } from 'vitepress';
import Preview from './Preview.vue';
import { toHash } from '../playground';

const props = withDefaults(defineProps<{ layout?: string; query?: string; dates?: boolean; tokens?: Record<string, string>; locale?: string; height?: number }>(), { layout: 'list', query: 'garden', locale: 'en', height: 460 });
const { isDark } = useData();
const settings = computed(() => ({
  config: { layout: props.layout, theme: isDark.value ? 'dark' : 'light', dates: props.dates ? 'show' : 'hide' },
  tokens: props.tokens ?? {},
  locale: props.locale,
  query: props.query,
}));
const playground = computed(() => `${withBase('/playground')}${toHash({ layout: props.layout, dates: props.dates, locale: props.locale, tokens: props.tokens })}`);
</script>

<template>
  <figure class="demo no-search">
    <div :style="{ height: `${height}px` }"><Preview :settings="settings" label="Live example of the search dialog" /></div>
    <figcaption><span>Live: type something else, or click a result.</span> <a :href="playground">Open in the playground</a></figcaption>
  </figure>
</template>

<style scoped>
.demo { margin: 22px 0 28px; border: 1px solid var(--vp-c-divider); border-radius: 12px; overflow: hidden; background: var(--vp-c-bg-elv); }
figcaption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 16px; padding: 9px 15px; border-top: 1px solid var(--vp-c-divider); font-size: 13px; line-height: 20px; color: var(--vp-c-text-2); }
</style>
