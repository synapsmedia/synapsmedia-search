/**
 * pagefind-record.js: for whoever builds the index the Pagefind adapter reads (Node):
 *
 *   import { pagefindRecord } from '@synapsmedia/search/pagefind-record';
 *   await index.addCustomRecord(pagefindRecord({ url, title, text, kind: 'post', language: 'tr' }));
 */
export { pagefindRecord, RECORD_FORMAT } from '../adapters/pagefind/record';
export type { PagefindKind, PagefindRecord, PagefindSource } from '../adapters/pagefind/record';
