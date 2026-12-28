<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import Preview from './Preview.vue';
import { codeFor, configOf, defaults, fromHash, presets, toHash, type PlaygroundState } from '../playground';

const props = defineProps<{ cdn: string }>();
const state = reactive<PlaygroundState>(defaults());
const query = ref('garden');
const phone = ref(false);
const languages = ref<{ code: string; name: string }[]>([{ code: 'en', name: 'English' }]);
const copied = ref('');

const set = (next: Partial<PlaygroundState>) => Object.assign(state, defaults(), { engine: state.engine, locale: state.locale }, JSON.parse(JSON.stringify(next)));
const preset = computed(() => presets.find((p) => ['layout', 'theme', 'dates', 'tokens'].every((key) => JSON.stringify(state[key as keyof PlaygroundState]) === JSON.stringify({ ...defaults(), ...p.state }[key as keyof PlaygroundState])))?.name);

onMounted(async () => {
  Object.assign(state, fromHash(location.hash));
  watch(state, () => history.replaceState(history.state, '', `${location.pathname}${toHash(state)}`));
  const labels = await (await fetch(withBase('/sm-search/labels.json'))).json();
  const names = new Intl.DisplayNames(['en'], { type: 'language' });
  languages.value = Object.keys(labels).map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name));
});

const settings = computed(() => ({
  engine: state.engine,
  config: { layout: state.layout, ...configOf(state), theme: state.theme },
  labels: state.placeholder ? { searchPlaceholder: state.placeholder } : {},
  tokens: { ...state.tokens },
  locale: state.locale,
  query: query.value,
}));
const code = computed(() => codeFor(state, props.cdn));

async function copy(what: 'code' | 'link') {
  await navigator.clipboard.writeText(what === 'code' ? code.value : location.href);
  copied.value = what;
  setTimeout(() => { copied.value = ''; }, 2000);
}

const layouts = [['list', 'List'], ['list-images', 'Images'], ['grid', 'Grid'], ['compact', 'Compact']] as const;
const themes = [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']] as const;
const engines = [['pagefind', 'Pagefind'], ['ghost', 'Ghost’s own']] as const;
const sections = [['pages', 'Pages'], ['tags', 'Tags'], ['authors', 'Authors']] as const;
const examples = ['garden', 'coffee', 'garden 2026', 'mira'];
const fonts = [['', 'System'], ['Georgia, serif', 'Serif'], ['ui-monospace, monospace', 'Monospace'], ['ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, sans-serif', 'Rounded']] as const;
const colours = computed(() => {
  const dark = state.theme === 'dark';
  return [['bg', 'Background', dark ? '#1c1c1c' : '#ffffff'], ['title-fg', 'Titles', dark ? '#e5e5e5' : '#262626'], ['muted', 'Excerpts', dark ? '#8a8a8a' : '#a3a3a3'], ['selected-bg', 'Selected', dark ? '#262626' : '#f5f5f5'], ['highlight-bg', 'Match', '#fde68a']] as const;
});
const sizes = [['radius', 'Corners', 0, 28, 8], ['rem', 'Text size', 8, 13, 10], ['width', 'Width', 420, 920, 512]] as const;

const token = (name: string, value: string | null) => {
  if (value) state.tokens[name] = value;
  else delete state.tokens[name];
};
const toggleSection = (id: string) => { state.hidden = state.hidden.includes(id) ? state.hidden.filter((s) => s !== id) : [...state.hidden, id]; };
</script>

<template>
  <div class="playground">
    <form class="controls" @submit.prevent>
      <fieldset>
        <legend>Start from</legend>
        <div class="chips"><button v-for="p in presets" :key="p.name" type="button" :aria-pressed="preset === p.name" @click="set(p.state)">{{ p.name }}</button></div>
      </fieldset>

      <fieldset>
        <legend>Search engine</legend>
        <div class="segments"><label v-for="[id, name] in engines" :key="id"><input v-model="state.engine" type="radio" name="engine" :value="id"><span>{{ name }}</span></label></div>
        <p>{{ state.engine === 'pagefind' ? 'Searches the whole text, with filters and dates.' : 'Searches titles and excerpts. Needs nothing else.' }}</p>
      </fieldset>

      <fieldset>
        <legend>Layout</legend>
        <div class="segments"><label v-for="[id, name] in layouts" :key="id"><input v-model="state.layout" type="radio" name="layout" :value="id"><span>{{ name }}</span></label></div>
      </fieldset>

      <fieldset>
        <legend>Theme</legend>
        <div class="segments"><label v-for="[id, name] in themes" :key="id"><input v-model="state.theme" type="radio" name="theme" :value="id"><span>{{ name }}</span></label></div>
      </fieldset>

      <fieldset>
        <legend>Show</legend>
        <div class="checks">
          <label v-for="[id, name] in sections" :key="id"><input type="checkbox" :checked="!state.hidden.includes(id)" @change="toggleSection(id)"> {{ name }}</label>
          <label :class="{ off: state.engine === 'ghost' }"><input v-model="state.dates" type="checkbox" :disabled="state.engine === 'ghost'"> Dates</label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Colours</legend>
        <div class="colours">
          <div v-for="[name, label, standard] in colours" :key="name">
            <label><input type="color" :value="/^#[0-9a-f]{6}$/i.test(state.tokens[name] ?? '') ? state.tokens[name] : standard" @input="token(name, ($event.target as HTMLInputElement).value)"> {{ label }}</label>
            <button v-if="state.tokens[name]" type="button" :aria-label="`Reset ${label}`" @click="token(name, null)">Reset</button>
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>Type and size</legend>
        <label class="row">Font <select :value="fonts.some(([value]) => value === (state.tokens['font-family'] ?? '')) ? state.tokens['font-family'] ?? '' : ''" @change="token('font-family', ($event.target as HTMLSelectElement).value)"><option v-for="[value, name] in fonts" :key="name" :value="value">{{ name }}</option></select></label>
        <label v-for="[name, label, min, max, standard] in sizes" :key="name" class="row">{{ label }} <input type="range" :min="min" :max="max" :step="name === 'rem' ? 0.5 : name === 'width' ? 20 : 1" :value="parseFloat(state.tokens[name] ?? String(standard))" @input="token(name, `${($event.target as HTMLInputElement).value}px`)"> <output>{{ state.tokens[name] ?? `${standard}px` }}</output></label>
      </fieldset>

      <fieldset>
        <legend>Texts</legend>
        <label class="row">Language <select v-model="state.locale"><option v-for="{ code: id, name } in languages" :key="id" :value="id">{{ name }}</option></select></label>
        <label class="row">Placeholder <input v-model="state.placeholder" type="text" placeholder="The language’s own"></label>
      </fieldset>
    </form>

    <div class="result">
      <div class="bar">
        <div class="chips"><span>Try</span><button v-for="example in examples" :key="example" type="button" :aria-pressed="query === example" @click="query = example">{{ example }}</button></div>
        <div class="segments small"><label><input v-model="phone" type="radio" name="device" :value="false"><span>Desktop</span></label><label><input v-model="phone" type="radio" name="device" :value="true"><span>Phone</span></label></div>
      </div>
      <div class="stage" :class="{ phone }"><Preview :settings="settings" label="Preview of the search dialog" /></div>
      <section class="code">
        <header><h2>Your code</h2><div><button type="button" @click="copy('link')">{{ copied === 'link' ? 'Copied' : 'Copy link to this design' }}</button><button type="button" class="main" @click="copy('code')">{{ copied === 'code' ? 'Copied' : 'Copy code' }}</button></div></header>
        <pre tabindex="0"><code>{{ code }}</code></pre>
        <p>Paste it into Ghost: Settings → Code injection → Site header. <template v-if="state.engine === 'pagefind'">Full-text search also needs an index of your site: see <a :href="withBase('/pagefind')">Full-text search</a>.</template></p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.playground { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 28px; align-items: start; }
.controls { display: grid; gap: 20px; font-size: 14px; line-height: 20px; }
fieldset { min-width: 0; border: 0; margin: 0; padding: 0; }
legend { padding: 0; margin-bottom: 8px; font-weight: 600; font-size: 13px; }
fieldset p { margin: 7px 0 0; font-size: 12.5px; line-height: 18px; color: var(--vp-c-text-2); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.chips span { font-size: 13px; color: var(--vp-c-text-2); margin-right: 2px; }
.chips button { padding: 3px 11px; border: 1px solid var(--vp-c-divider); border-radius: 99px; font-size: 13px; line-height: 20px; background: var(--vp-c-bg-elv); }
.chips button:hover { border-color: var(--vp-c-text-3); }
.chips button[aria-pressed='true'] { background: var(--marker); border-color: var(--marker); color: var(--ink); }
.segments { display: flex; padding: 3px; border-radius: 9px; background: var(--vp-c-default-soft); }
.segments label { flex: 1; cursor: pointer; }
.segments input { position: absolute; opacity: 0; pointer-events: none; }
.segments span { display: block; padding: 4px 8px; border-radius: 7px; text-align: center; font-size: 13px; line-height: 20px; color: var(--vp-c-text-2); white-space: nowrap; }
.segments input:checked + span { background: var(--vp-c-bg-elv); color: var(--vp-c-text-1); font-weight: 550; box-shadow: 0 1px 2px rgb(0 0 0 / .14); }
.segments input:focus-visible + span { outline: 2px solid var(--vp-c-brand-1); }
.segments.small span { padding: 2px 12px; }
.checks { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.checks label, .colours label { display: flex; align-items: center; gap: 8px; cursor: pointer; }
.checks .off { opacity: .5; }
input[type='checkbox'], input[type='range'] { accent-color: var(--vp-c-text-1); }
.colours { display: grid; gap: 6px; }
.colours div { display: flex; justify-content: space-between; min-height: 28px; }
.colours button { font-size: 12px; color: var(--vp-c-text-2); text-decoration: underline; }
input[type='color'] { width: 34px; height: 26px; padding: 2px; border: 1px solid var(--vp-c-divider); border-radius: 6px; background: var(--vp-c-bg-elv); cursor: pointer; }
.row { display: grid; grid-template-columns: 84px minmax(0, 1fr) auto; align-items: center; gap: 10px; min-height: 36px; }
.row output { min-width: 40px; text-align: right; font-size: 12px; color: var(--vp-c-text-2); font-variant-numeric: tabular-nums; }
select, input[type='text'] { width: 100%; height: 32px; padding: 0 9px; border: 1px solid var(--vp-c-divider); border-radius: 7px; background: var(--vp-c-bg-elv); font-size: 13px; color: inherit; }
.row select, .row input[type='text'] { grid-column: 2 / -1; }
select { appearance: auto; }
.result { min-width: 0; position: sticky; top: calc(var(--vp-nav-height) + 20px); display: grid; gap: 14px; }
.bar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; }
.stage { height: 560px; border: 1px solid var(--vp-c-divider); border-radius: 14px; overflow: hidden; box-shadow: 0 18px 50px -28px rgb(0 0 0 / .4); }
.stage.phone { width: 390px; max-width: 100%; height: 660px; justify-self: center; border-radius: 28px; }
.code { border: 1px solid var(--vp-c-divider); border-radius: 12px; overflow: hidden; background: var(--vp-c-bg-elv); }
.code header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 10px 9px 16px; border-bottom: 1px solid var(--vp-c-divider); }
.code h2 { margin: 0; padding: 0; font: 600 14px/20px var(--vp-font-family-base); letter-spacing: 0; }
.code header div { display: flex; gap: 6px; }
.code header button { padding: 4px 12px; border: 1px solid var(--vp-c-divider); border-radius: 7px; font-size: 13px; line-height: 20px; }
.code header .main { background: var(--vp-c-text-1); border-color: var(--vp-c-text-1); color: var(--vp-c-bg); }
.code pre { margin: 0; padding: 14px 16px; max-height: 260px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; line-height: 1.6; background: var(--vp-code-block-bg); }
.code code { font-family: var(--vp-font-family-mono); }
.code p { margin: 0; padding: 10px 16px; font-size: 13px; line-height: 20px; color: var(--vp-c-text-2); border-top: 1px solid var(--vp-c-divider); }
@media (max-width: 900px) {
  .playground { grid-template-columns: minmax(0, 1fr); gap: 16px; }
  /* The preview, then what changes it, then the code. */
  .result { display: contents; }
  .bar, .stage { order: -1; }
  .stage { height: 480px; margin-bottom: 12px; }
  .code { order: 1; margin-top: 12px; }
}
@media (max-width: 640px) {
  .bar .small { display: none; }
}
</style>
