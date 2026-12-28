<script setup lang="ts">
import DefaultTheme from 'vitepress/theme';
import PageTools from './components/PageTools.vue';
import SearchButton from './components/SearchButton.vue';
</script>

<template>
  <DefaultTheme.Layout>
    <template #nav-bar-content-before><SearchButton /></template>
    <template #doc-before><PageTools /></template>
  </DefaultTheme.Layout>
</template>
