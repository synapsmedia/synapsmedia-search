<script setup lang="ts">
/** The sample blog with the real dialog open in it. Loads when it comes near the screen. */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import type { PreviewSettings } from '../preview';

const props = defineProps<{ settings: PreviewSettings; label: string }>();
const holder = ref<HTMLElement>();
const frame = ref<HTMLIFrameElement>();
const near = ref(false);
let ready = false;
let observer: IntersectionObserver | undefined;

const send = () => ready && frame.value?.contentWindow?.postMessage({ preview: JSON.parse(JSON.stringify(props.settings)) }, location.origin);
const onMessage = (event: MessageEvent) => {
  if (event.source !== frame.value?.contentWindow || !event.data?.previewReady) return;
  ready = true;
  send();
};

onMounted(() => {
  window.addEventListener('message', onMessage);
  observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.value = true;
    observer?.disconnect();
  }, { rootMargin: '300px' });
  observer.observe(holder.value!);
});
onBeforeUnmount(() => {
  window.removeEventListener('message', onMessage);
  observer?.disconnect();
});
watch(() => props.settings, send, { deep: true });
</script>

<template>
  <div ref="holder" class="preview"><iframe v-if="near" ref="frame" :src="withBase('/preview.html')" :title="label" /></div>
</template>

<style scoped>
.preview { height: 100%; background: var(--vp-c-bg-alt); }
iframe { display: block; width: 100%; height: 100%; border: 0; }
</style>
