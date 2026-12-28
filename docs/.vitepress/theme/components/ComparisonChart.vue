<script setup lang="ts">
/** What a visitor downloads with each search on the site of scripts/compare.mjs. */
import comparison from '../../../comparison.json';
import BarChart, { type Group } from './BarChart.vue';

const NAMES = { sodo: 'Ghost\'s own search', ghost: 'sm-search, Ghost\'s index', pagefind: 'sm-search, Pagefind', service: 'sm-search, a service' };
const rows = Object.entries(NAMES).map(([key, name]) => ({ name, other: key === 'sodo', ...comparison.engines[key as keyof typeof NAMES] }));
const groups: Group[] = [
  { title: 'Nobody searches', rows: rows.map(({ name, other, page }) => ({ name, other, bytes: page })) },
  { title: 'A visitor searches once', rows: rows.map(({ name, other, page, code, data }) => ({ name, other, bytes: page + code + data, extra: data })) },
];
</script>

<template>
  <BarChart :groups="groups" names="190px">Compressed, on a site with {{ comparison.posts }} posts. Solid: scripts and styles. Striped: data about the posts.</BarChart>
</template>
