<script setup lang="ts">
import { onMounted, ref } from 'vue';

const shortcut = ref('');
onMounted(() => { shortcut.value = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'; });
</script>

<template>
  <button class="search-button" type="button" data-sm-search aria-label="Search the docs">
    <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4.5 4.5" /></svg>
    <span>Search the docs</span>
    <kbd>{{ shortcut }}</kbd>
  </button>
</template>

<style scoped>
.search-button { display: flex; align-items: center; gap: 9px; height: 38px; padding: 0 9px 0 13px; border: 1px solid var(--vp-c-divider); border-radius: 9px; background: var(--vp-c-bg-elv); color: var(--vp-c-text-2); font-size: 13.5px; transition: border-color .2s, color .2s; }
.search-button:hover { border-color: var(--vp-c-text-3); color: var(--vp-c-text-1); }
.search-button span { min-width: 130px; text-align: left; }
kbd { min-width: 34px; padding: 1px 6px; border-radius: 5px; background: var(--vp-c-default-soft); font: 500 11.5px/18px var(--vp-font-family-base); text-align: center; }
@media (min-width: 768px) { .search-button { margin: 0 auto 0 28px; } }
:global(.VPNavBar.has-sidebar .search-button) { margin-left: 0; }
@media (max-width: 767px) {
  .search-button { width: 42px; padding: 0; justify-content: center; border-color: transparent; background: none; color: var(--vp-c-text-1); }
  .search-button span, kbd { display: none; }
}
</style>
