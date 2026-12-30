/**
 * stop-words.js: for a search backend, or a tool, that ignores the same words as the Pagefind
 * adapter does (its `stopWords` option). Runs in Node too. The lists are apart:
 *
 *   import { withoutStopWords } from '@synapsmedia/search/stop-words';
 *   import english from '@synapsmedia/search/stop-words/en';
 *   withoutStopWords('how to grow a garden', english); // "grow garden"
 */
export { withoutStopWords } from '../core/stop-words';
