<script setup lang="ts">
/** What a page downloads without and with a search, next to Ghost's own search. */
import { data as sizes } from '../sizes.data';
import { kb } from '../../kb.mts';
import BarChart, { type Group } from './BarChart.vue';

const total = (size: { page: number; open: number }) => size.page + size.open;
const groups: Group[] = [
  {
    title: 'Nobody searches',
    rows: [
      { name: 'sm-search', bytes: sizes.ours.page },
      { name: 'Ghost\'s search', bytes: sizes.ghost.page, other: true },
    ],
  },
  {
    title: 'A visitor searches',
    rows: [
      { name: 'sm-search', bytes: total(sizes.ours) },
      { name: 'Ghost\'s search', bytes: total(sizes.ghost), other: true },
      { name: 'sm-search, full text', bytes: total(sizes.pagefind), extra: sizes.pagefind.engine, note: `${kb(sizes.pagefind.engine)} is Pagefind` },
    ],
  },
];
</script>

<template>
  <BarChart :groups="groups">Scripts and styles, compressed, without the posts' data. With the script set in Ghost's config, next to sodo-search {{ sizes.ghostVersion }}.</BarChart>
</template>
