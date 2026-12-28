import { sizes, type Sizes } from '../sizes.mts';

// Read while the site is built: the page only gets the numbers.
declare const data: Sizes;
export { data };
export default { load: (): Sizes => sizes };
