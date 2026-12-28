<script setup lang="ts">
import { computed, ref } from 'vue';
import { useData, withBase } from 'vitepress';

const { page } = useData();
const markdown = computed(() => withBase(`/${page.value.relativePath}`));
const state = ref<'' | 'done' | 'failed'>('');

async function copy() {
  try {
    // Given as a promise: Safari only allows copying that starts within the click.
    const text = fetch(markdown.value).then((response) => (response.ok ? response.text() : Promise.reject(new Error(String(response.status)))));
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then((value) => new Blob([value], { type: 'text/plain' })) })]);
    state.value = 'done';
  } catch {
    state.value = 'failed';
  }
  setTimeout(() => { state.value = ''; }, 2500);
}
</script>

<template>
  <div v-if="page.relativePath !== 'playground.md'" class="page-tools no-search">
    <button type="button" @click="copy"><span aria-live="polite">{{ { '': 'Copy page for an AI assistant', done: 'Copied as Markdown', failed: 'Copying didn’t work' }[state] }}</span></button>
    <a :href="markdown" target="_blank" rel="noreferrer">View as Markdown</a>
  </div>
</template>

<style scoped>
.page-tools { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 0 0 18px; font-size: 13px; line-height: 20px; }
.page-tools button, .page-tools a { color: var(--vp-c-text-2); font-weight: 500; border-bottom: 1px solid var(--vp-c-divider); }
.page-tools button:hover, .page-tools a:hover { color: var(--vp-c-text-1); border-color: var(--marker); }
</style>
