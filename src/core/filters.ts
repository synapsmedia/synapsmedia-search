import type { FilterSuggestion, FilterValue, SynapsMediaSearchLabels } from './types';
import { initial, setPart } from './render';

const CALENDAR =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 5h18v16H3zM3 10h18M8 2v5M16 2v5"/></svg>';

/** A filter in words: "#Themes", "Ada Miller", "Published in 2026". Short: just the year. */
function nameOf({ id, value, label }: FilterValue, labels: SynapsMediaSearchLabels): string {
  if (id === 'tag') return `#${label ?? value}`;
  if (id === 'year') return labels.publishedIn.replace('{year}', label ?? value);
  return label ?? value;
}

/** The name to show. A year also has a short one, for where the sentence leaves no room to type. */
function nameNodes(filter: FilterValue, labels: SynapsMediaSearchLabels, after = '', shortOnly = false): HTMLElement[] {
  const short = filter.label ?? filter.value;
  const texts = filter.id !== 'year' || shortOnly ? [['', filter.id === 'year' ? short : nameOf(filter, labels)]] : [['sms-long', nameOf(filter, labels)], ['sms-short', short]];
  return texts.map(([className, text]) => {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text + after;
    return span;
  });
}

/** A calendar, "#", the author's picture or initial. Other filters have one when they come with an image. */
function iconOf({ id, value, label, image }: FilterValue): HTMLElement | '' {
  if (!image && !['year', 'tag', 'author'].includes(id)) return '';
  const icon = document.createElement(image ? 'img' : 'span');
  setPart(icon, `filter-icon filter-icon-${id.replace(/[^\w-]/g, '-')}`);
  if (icon instanceof HTMLImageElement) {
    icon.src = image!;
    icon.alt = '';
  } else if (id === 'year') icon.innerHTML = CALENDAR;
  else icon.textContent = id === 'tag' ? '#' : initial(label ?? value);
  return icon;
}

interface FieldFiltersOptions {
  input: HTMLInputElement;
  /** Called when the choice changed, and maybe the text with it. */
  onChange(): void;
}

/**
 * Filters inside the search field, the way a mail program takes addresses. What the visitor
 * types may be offered as a filter, in gray after the text: Tab or a tap accepts it, and it
 * becomes a chip before the text. Backspace at the start of the text goes to the last chip,
 * and once more removes it.
 */
export class FieldFilters {
  /** The chips and, after the last one, the input with the offer: together they wrap like words. */
  readonly element = document.createElement('div');
  readonly offer = document.createElement('button');
  #entry = document.createElement('div');
  #chips: HTMLElement[] = [];
  #chosen: FilterValue[] = [];
  #suggestion: FilterSuggestion | null = null;
  #labels!: SynapsMediaSearchLabels;
  #locale = 'en';

  constructor(private options: FieldFiltersOptions) {
    setPart(this.element, 'filters');
    this.#entry.className = 'sms-entry';
    this.#entry.append(options.input, this.offer);
    this.element.append(this.#entry);
    this.element.addEventListener('keydown', (e) => this.#onChipKeydown(e));

    this.offer.type = 'button';
    this.offer.id = 'filter-offer';
    this.offer.tabIndex = -1; // Tab in the input accepts it
    setPart(this.offer, 'filter-offer');
    this.offer.hidden = true;
    this.offer.addEventListener('click', () => this.accept());

    options.input.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Tab' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && this.#suggestion) {
        e.preventDefault();
        this.accept();
      } else if (e.key === 'Backspace' && this.#chosen.length && options.input.selectionStart === 0 && options.input.selectionEnd === 0) {
        e.preventDefault();
        this.#chips[this.#chips.length - 1].focus();
      }
    });
  }

  get chosen(): readonly FilterValue[] {
    return this.#chosen;
  }

  setLabels(labels: SynapsMediaSearchLabels, locale: string): void {
    this.#labels = labels;
    try {
      this.#locale = Intl.getCanonicalLocales(locale)[0];
    } catch {
      this.#locale = 'en'; // a page can say anything, such as `en_US`
    }
    this.#renderChips();
    this.suggest(this.#suggestion);
  }

  /** Offers a filter for what is typed now, or takes the offer away. */
  suggest(suggestion: FilterSuggestion | null | undefined): void {
    this.#suggestion = suggestion ?? null;
    this.offer.hidden = !suggestion;
    const { input } = this.options;
    if (suggestion) input.setAttribute('aria-describedby', this.offer.id);
    else input.removeAttribute('aria-describedby');
    // The offer follows the text, so the input is only as wide as that.
    input.style.flex = suggestion ? `0 1 ${textWidth(input)}px` : '';
    // With filters it takes the next line when the text doesn't fit after them.
    this.#entry.style.flexBasis = this.#chosen.length ? `${textWidth(input)}px` : '';
    if (!suggestion) return;
    const count = suggestion.count === undefined ? '' : ` (${new Intl.NumberFormat(this.#locale).format(suggestion.count)})`;
    const key = document.createElement('kbd');
    setPart(key, 'filter-key');
    key.textContent = 'Tab';
    this.offer.replaceChildren(...nameNodes(suggestion, this.#labels, count, this.#chosen.some((filter) => filter.id === suggestion.id)), key);
    this.offer.setAttribute('aria-label', `${this.#labels.filter}: ${nameOf(suggestion, this.#labels)}${count}`);
  }

  accept(): void {
    const suggestion = this.#suggestion;
    if (suggestion) this.add(suggestion, suggestion.query);
  }

  /** Values of one filter stand together: they are alternatives, "2025 or 2026". */
  add({ id, value, label, image }: FilterValue, query: string): void {
    const ids = [...new Set([...this.#chosen.map((filter) => filter.id), id])];
    const others = this.#chosen.filter((filter) => filter.id !== id || filter.value !== value);
    this.#chosen = ids.flatMap((each) => [...others, { id, value, label, image }].filter((filter) => filter.id === each));
    this.#changed(query);
  }

  clear(): void {
    this.#chosen = [];
    this.#renderChips();
    this.suggest(null);
  }

  #remove(index: number): void {
    this.#chosen = this.#chosen.filter((_, i) => i !== index);
    this.#changed();
  }

  #changed(query?: string): void {
    if (query !== undefined) this.options.input.value = query;
    this.#renderChips();
    this.suggest(null);
    this.options.input.focus();
    this.options.onChange();
  }

  #renderChips(): void {
    this.element.classList.toggle('has-filters', this.#chosen.length > 0);
    this.#chips = this.#chosen.map((filter, index) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      setPart(chip, `filter filter-${filter.id.replace(/[^\w-]/g, '-')}`);
      const several = this.#chosen.some((other) => other !== filter && other.id === filter.id);
      const name = nameNodes(filter, this.#labels, '', several);
      if (filter.id === 'tag') name[0].textContent = filter.label ?? filter.value; // "#" is its icon
      chip.append(iconOf(filter), ...name);
      chip.setAttribute('aria-label', `${nameOf(filter, this.#labels)}: ${this.#labels.removeFilter}`);
      chip.addEventListener('click', () => this.#remove(index));
      return chip;
    });
    // "2025 or 2026", "a, b or c": the browser knows the words in every language.
    const list = new Intl.ListFormat(this.#locale, { type: 'disjunction' });
    const nodes = [...new Set(this.#chosen.map((filter) => filter.id))].flatMap((id) => {
      const chips = this.#chips.filter((_, index) => this.#chosen[index].id === id);
      return list.formatToParts(chips.map(String)).map(({ type, value }) => {
        if (type === 'element') return chips.shift()!;
        const or = document.createElement('span');
        setPart(or, 'filter-or');
        or.textContent = value.trim();
        return or;
      });
    });
    while (this.element.firstChild !== this.#entry) this.element.firstChild!.remove();
    this.#entry.before(...nodes);
  }

  #onChipKeydown(e: KeyboardEvent): void {
    const index = this.#chips.indexOf(e.target as HTMLElement);
    if (index < 0) return;
    const { input } = this.options;
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      this.#remove(index);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = index + ((e.key === 'ArrowLeft') === (getComputedStyle(input).direction === 'ltr') ? -1 : 1);
      if (next >= 0) (this.#chips[next] ?? input).focus();
    } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      input.focus(); // the letter itself lands there
    }
  }
}

const canvas = document.createElement('canvas').getContext('2d');

/** How wide the input's text is, with its padding and room for the caret. */
function textWidth(input: HTMLInputElement): number {
  const { font, paddingInlineStart, paddingInlineEnd } = getComputedStyle(input);
  if (!canvas) return 0;
  canvas.font = font;
  return Math.ceil(canvas.measureText(input.value).width + parseFloat(paddingInlineStart) + parseFloat(paddingInlineEnd) + 3);
}
