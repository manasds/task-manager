import { flushSync } from 'react-dom';

let active: ViewTransition | undefined;

/** Capture both layouts in one paint, including the camera change and cards leaving the board. */
export function transitionBoard(update: () => void) {
  if (
    !document.startViewTransition ||
    !CSS.supports('view-transition-name', 'match-element') ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    update();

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
