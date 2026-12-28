import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import '@fontsource-variable/bricolage-grotesque';
import './style.css';
import Layout from './Layout.vue';
import ComparisonChart from './components/ComparisonChart.vue';
import Demo from './components/Demo.vue';
import HomePage from './components/HomePage.vue';
import Playground from './components/Playground.vue';
import SizeChart from './components/SizeChart.vue';

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app, router }) {
    app.component('ComparisonChart', ComparisonChart);
    app.component('Demo', Demo);
    app.component('HomePage', HomePage);
    app.component('Playground', Playground);
    app.component('SizeChart', SizeChart);
    if (import.meta.env.SSR) return;
    // Results open without loading the whole page again.
    document.addEventListener('sm-search:select', (event) => {
      const { item } = (event as CustomEvent).detail;
      const url = new URL(item.url, location.href);
      if (url.origin !== location.origin) return;
      event.preventDefault();
      (event.target as HTMLElement & { close(): void }).close();
      router.go(url.pathname + url.hash);
    });
  },
} satisfies Theme;
