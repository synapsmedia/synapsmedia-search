<script setup lang="ts">
/** What a page downloads without and with a search, next to Ghost's own search. The table below it in the page has the same numbers. */
import { data as sizes } from '../sizes.data';
import { kb } from '../../kb.mts';

const total = (size: { page: number; open: number }) => size.page + size.open;
const scale = Math.max(...[sizes.ours, sizes.pagefind, sizes.ghost].map(total));
const width = (bytes: number) => `${(bytes / scale) * 100}%`;

const groups = [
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
      { name: 'sm-search, full text', bytes: total(sizes.pagefind), engine: sizes.pagefind.engine },
    ],
  },
];
</script>

<template>
  <figure class="sizes no-search">
    <section v-for="group in groups" :key="group.title">
      <h4>{{ group.title }}</h4>
      <div v-for="row in group.rows" :key="row.name" class="row" :class="{ other: row.other }">
        <span class="name">{{ row.name }}</span>
        <span class="line">
          <span class="bars" :style="{ width: width(row.bytes) }">
            <span class="bar" :style="{ flexGrow: row.bytes - (row.engine ?? 0) }" />
            <span v-if="row.engine" class="bar engine" :style="{ flexGrow: row.engine }" />
          </span>
          <span class="value"><b>{{ kb(row.bytes) }}</b><template v-if="row.engine"> · {{ kb(row.engine) }} is Pagefind</template></span>
        </span>
      </div>
    </section>
    <figcaption>Scripts and styles, compressed. With the script set in Ghost's config, next to sodo-search {{ sizes.ghostVersion }}.</figcaption>
  </figure>
</template>

<style scoped>
.sizes { margin: 22px 0 28px; padding: 20px 22px 14px; border: 1px solid var(--vp-c-divider); border-radius: 12px; background: var(--vp-c-bg-elv); }
.sizes h4 { margin: 0 0 8px; font: 650 17px/1.4 var(--font-display); letter-spacing: -.01em; }
section + section { margin-top: 22px; }
.row { display: grid; grid-template-columns: 148px 1fr; align-items: center; gap: 12px; min-height: 32px; font-size: 14px; line-height: 20px; }
/* The labels stand after the bars: room for the longest one. */
.line { display: flex; align-items: center; padding-right: 200px; }
.bars { flex: none; display: flex; gap: 2px; min-width: 4px; }
.bar { flex: 1 1 0; height: 16px; border-radius: 0 4px 4px 0; background: var(--marker); box-shadow: inset 0 0 0 1px rgb(27 26 23 / .5); }
.bar:has(+ .engine) { border-radius: 0; }
.bar.engine { background: repeating-linear-gradient(135deg, var(--marker) 0 3px, transparent 3px 7px); }
.other .bar { background: #8d887a; box-shadow: none; }
.value { flex: none; margin-left: 8px; white-space: nowrap; color: var(--vp-c-text-2); }
.value b { font-weight: 600; color: var(--vp-c-text-1); }
figcaption { margin-top: 16px; padding-top: 10px; border-top: 1px solid var(--vp-c-divider); font-size: 13px; line-height: 20px; color: var(--vp-c-text-2); }
@media (max-width: 640px) {
  .sizes { padding: 16px 16px 12px; }
  .row { grid-template-columns: 1fr; gap: 2px; margin-bottom: 10px; }
  .line { flex-wrap: wrap; padding-right: 0; }
  .value { flex-basis: 100%; margin-left: 0; }
}
</style>
