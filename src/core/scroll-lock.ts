/**
 * Locks/restores body scroll while the dialog is open, compensating for the
 * scrollbar width so the page doesn't shift — ported from sodo-search's
 * App.componentDidUpdate / getScrollbarWidth.
 */
let scrollbarWidth: number | null = null;

function measureScrollbarWidth(): number {
  if (scrollbarWidth !== null) return scrollbarWidth;
  const div = document.createElement('div');
  div.style.visibility = 'hidden';
  div.style.overflow = 'scroll';
  div.style.position = 'absolute';
  document.body.appendChild(div);
  scrollbarWidth = div.offsetWidth - div.clientWidth;
  document.body.removeChild(div);
  return scrollbarWidth;
}

let savedOverflow: string | null = null;
let savedMarginRight: string | null = null;
let lockCount = 0;

export function lockBodyScroll(): void {
  lockCount++;
  if (lockCount > 1) return;
  try {
    savedOverflow = document.body.style.overflow;
    savedMarginRight = getComputedStyle(document.body).marginRight;
    document.body.style.overflow = 'hidden';
    const width = measureScrollbarWidth();
    if (width && document.body.scrollHeight > window.innerHeight) {
      document.body.style.marginRight = `calc(${savedMarginRight || '0px'} + ${width}px)`;
    }
  } catch {
    // ignore — scroll locking is a nicety, not a correctness requirement
  }
}

export function unlockBodyScroll(): void {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount > 0) return;
  try {
    document.body.style.overflow = savedOverflow || '';
    document.body.style.marginRight = !savedMarginRight || savedMarginRight === '0px' ? '' : savedMarginRight;
  } catch {
    // ignore
  }
}
