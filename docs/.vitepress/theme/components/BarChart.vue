<script setup lang="ts">
/** Sizes as bars, all on one scale. `extra` is the striped part of `bytes`. The page has the same numbers in a table. */
import { kb } from '../../kb.mts';

export interface Group { title: string; rows: { name: string; bytes: number; extra?: number; note?: string; other?: boolean }[] }

const props = defineProps<{ groups: Group[]; names?: string }>();
const scale = Math.max(...props.groups.flatMap(({ rows }) => rows.map(({ bytes }) => bytes)));
</script>

<template>
  <figure class="chart no-search" :style="names ? { '--names': names } : {}">
    <section v-for="group in groups" :key="group.title">
      <h4>{{ group.title }}</h4>
      <div v-for="row in group.rows" :key="row.name" class="row" :class="{ other: row.other }">
        <span class="name">{{ row.name }}</span>
        <span class="line">
          <span class="bars" :style="{ width: `${(row.bytes / scale) * 100}%` }">
            <span class="bar" :style="{ flexGrow: row.bytes - (row.extra ?? 0) }" />
            <span v-if="row.extra" class="bar extra" :style="{ flexGrow: row.extra }" />
          </span>
          <span class="value"><b>{{ kb(row.bytes) }}</b><template v-if="row.note"> · {{ row.note }}</template></span>
        </span>
      </div>
    </section>
    <figcaption><slot /></figcaption>
  </figure>
</template>

<style scoped>
.chart { margin: 22px 0 28px; padding: 20px 22px 14px; border: 1px solid var(--vp-c-divider); border-radius: 12px; background: var(--vp-c-bg-elv); }
.chart h4 { margin: 0 0 8px; font: 650 17px/1.4 var(--font-display); letter-spacing: -.01em; }
section + section { margin-top: 22px; }
.row { display: grid; grid-template-columns: var(--names, 148px) 1fr; align-items: center; gap: 12px; min-height: 32px; font-size: 14px; line-height: 20px; }
/* The labels stand after the bars: room for the longest one. */
.line { display: flex; align-items: center; padding-right: 200px; }
.bars { flex: none; display: flex; gap: 2px; min-width: 4px; }
.bar { flex: 1 1 0; height: 16px; border-radius: 0 4px 4px 0; background: var(--marker); box-shadow: inset 0 0 0 1px rgb(27 26 23 / .5); }
.bar:has(+ .extra) { border-radius: 0; }
.bar.extra { background: repeating-linear-gradient(135deg, var(--marker) 0 3px, transparent 3px 7px); }
.other .bar { background: #8d887a; box-shadow: none; }
.other .bar.extra { background: repeating-linear-gradient(135deg, #8d887a 0 3px, transparent 3px 7px); box-shadow: inset 0 0 0 1px #8d887a; }
.value { flex: none; margin-left: 8px; white-space: nowrap; color: var(--vp-c-text-2); }
.value b { font-weight: 600; color: var(--vp-c-text-1); }
figcaption { margin-top: 16px; padding-top: 10px; border-top: 1px solid var(--vp-c-divider); font-size: 13px; line-height: 20px; color: var(--vp-c-text-2); }
@media (max-width: 640px) {
  .chart { padding: 16px 16px 12px; }
  .row { grid-template-columns: 1fr; gap: 2px; margin-bottom: 10px; }
  .line { flex-wrap: wrap; padding-right: 0; }
  .value { flex-basis: 100%; margin-left: 0; }
}
</style>
