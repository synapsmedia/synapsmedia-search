<script setup lang="ts">
/** What a visitor downloads with each search on the site that scripts/compare.mjs measured. */
import comparison from '../../../comparison.json';
import BarChart, { type Group } from './BarChart.vue';

const NAMES = { sodo: 'Ghost\'s own search', ghost: 'sm-search, Ghost\'s index', pagefind: 'sm-search, Pagefind', service: 'sm-search, a service' };
const [small] = comparison.editions;
const rows = (engines: typeof small.engines) => Object.entries(NAMES).map(([key, name]) => ({ name, other: key === 'sodo', ...engines[key as keyof typeof NAMES] }));
const groups: Group[] = [
  { title: 'Nobody searches', rows: rows(small.engines).map(({ name, other, page }) => ({ name, other, bytes: page })) },
  ...comparison.editions.map(({ posts, engines }) => ({
    title: `First search, ${posts} posts`,
    rows: rows(engines).map(({ name, other, page, code, data }) => ({ name, other, bytes: page + code + data, extra: data })),
  })),
];
</script>

<template>
  <BarChart :groups="groups" names="190px">Compressed. Solid: scripts and styles. Striped: data about the posts.</BarChart>
</template>
