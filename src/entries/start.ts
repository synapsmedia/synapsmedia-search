/**
 * start.js: the loader as an ES module, for pages that use modules and for a
 * script that sets a site's settings itself (Synaps Media's search gateway):
 *
 *   import('…/start.js').then(({ start }) => start({ script, adapter: 'synapsmedia', options: { … } }));
 *
 * The bundles are found next to this file.
 */
import { start as startLoader, type StartOptions } from '../loader/start';

export type { StartOptions, Loader } from '../loader/start';

export function start(options: Omit<StartOptions, 'base'> & { base?: string } = {}) {
  return startLoader({ base: new URL(/* @vite-ignore */ './', import.meta.url).href, ...options });
}
