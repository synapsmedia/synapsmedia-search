import { start } from './start';

/**
 * For the classic loaders (loader*.js): runs while the browser executes the tag,
 * so `document.currentScript` is that tag, and the bundles sit next to it.
 */
export function startFromCurrentScript(defaultAdapter: string | null): void {
  const script = document.currentScript as HTMLScriptElement | null;
  if (!script?.src) {
    console.warn('[synapsmedia-search] the loader must be included with <script src>.');
    return;
  }
  start({ base: new URL('./', script.src).href, script, defaultAdapter });
}
