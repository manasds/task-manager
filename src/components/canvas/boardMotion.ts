import { flushSync } from 'react-dom';

let active: ViewTransition | undefined;

/** Capture both layouts in one paint, including the camera change and cards leaving the board. */
export function transitionBoard(update: () => void) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();

    return;
  }

  if (!document.startViewTransition || !CSS.supports('view-transition-name', 'match-element')) {
    flushSync(update);
    const items = document.querySelectorAll<HTMLElement>('[data-tile-id], [data-filter-item]');

    for (const item of items) {
      if (item.closest('[data-covered]')) continue;
      item.animate?.(
        [{ opacity: 0, translate: '0 28px', scale: '0.86' }, { opacity: 1, translate: '0 0', scale: '1' }],
        { duration: 400, easing: 'cubic-bezier(.2,.8,.22,1)' }
      );
    }

    return;
  }

  const root = document.documentElement;
  root.classList.add('canvas-transition');
  const transition = document.startViewTransition(() => flushSync(update));
  active = transition;
  void transition.finished.finally(() => {
    if (transition !== active) return;
    active = undefined;
    root.classList.remove('canvas-transition');
  });
}
