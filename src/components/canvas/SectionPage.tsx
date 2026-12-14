'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import type { CanvasSection, CanvasTile } from '@/types/canvas';
import type { Rect } from '@/utils/canvasBoard';
import type { SectionSnapshot } from './CanvasBoard';
import { LinkCard, type CardActions } from './LinkCard';

interface Props extends CardActions {
  section: CanvasSection;
  /** The section's tiles that pass the current filter, in order. */
  tiles: CanvasTile[];
  /** The box this page grows out of, relative to the page's container; null opens it in place. */
  from: SectionSnapshot | null;
  /** Set when closing: shrink back into this box, or just fade when it is gone. */
  closingTo: SectionSnapshot | 'fade' | null;
  onClosed: () => void;
  onClose: () => void;
  onDeleteSection: () => void;
  onOpen: (tile: CanvasTile) => void;
  /** Move a tile to `index` among the other shown tiles. */
  onReorder: (id: string, index: number) => void;
}

const OPEN = { duration: 440, easing: 'cubic-bezier(.22,.82,.22,1)' };
const CLOSE = { duration: 310, easing: 'cubic-bezier(.4,0,.22,1)', fill: 'forwards' } as const;
const FULL = 'inset(0px 0px 0px 0px round 0px)';

/** On touch a card waits for a short hold before it drags, so a swipe still scrolls the page. */
const TOUCH_HOLD_MS = 250;

interface Drag {
  id: string;
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

function sectionClip(el: HTMLElement, rect: Rect) {
  const right = el.offsetWidth - rect.x - rect.w;
  const bottom = el.offsetHeight - rect.y - rect.h;

  return `inset(${rect.y}px ${right}px ${bottom}px ${rect.x}px round 16px)`;
}

/** Match the visible cards by id, even if the grid wrapped or the page was scrolled. */
function animateCards(elements: Map<string, HTMLElement>, snapshot: SectionSnapshot, closing: boolean) {
  const animations: Animation[] = [];
  const moves = [];

  for (const [id, card] of elements) {
    const board = snapshot.cards.get(id);
    const page = card.getBoundingClientRect();

    if (page.bottom <= 0 || page.top >= window.innerHeight) continue;

    // A quick Escape can catch an opening card partway through its translation.
    const style = getComputedStyle(card);
    const current = { transform: style.transform, opacity: style.opacity };
    const offset = new DOMMatrix(current.transform === 'none' ? undefined : current.transform);
    const x = board ? board.left - page.left + offset.e : 0;
    const y = board ? board.top - page.top + offset.f : 18;

    const transform = board
      ? `translate(${x}px, ${y}px) scale(${board.width / card.offsetWidth}, ${board.height / card.offsetHeight})`
      : 'translateY(18px) scale(.97)';

    const small = { transform, opacity: board ? 1 : 0 };
    moves.push({ card, frames: closing ? [current, small] : [small, current] });
  }

  for (const { card, frames } of moves) {
    animations.push(card.animate(frames, closing ? CLOSE : OPEN));
  }

  return animations;
}

/** A section opened as its own page: the box grows to fill the screen and its cards spread out in a grid. */
export default function SectionPage(props: Props) {
  const { section, tiles, from, closingTo, onClosed, onOpen, onReorder } = props;
  const rootRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const cardEls = useRef(new Map<string, HTMLElement>());
  const draggedEl = useRef<HTMLElement | null>(null);
  const beforeRects = useRef<Map<string, DOMRect> | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);

  useLayoutEffect(() => {
    dragRef.current = drag;
  }, [drag]);

  useLayoutEffect(() => {
    const el = rootRef.current;
    const header = headerRef.current;

    if (!el || !header || !from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cards = animateCards(cardEls.current, from, false);
    const reveal = el.animate([{ clipPath: sectionClip(el, from.box) }, { clipPath: FULL }], OPEN);

    const enter = header.animate(
      [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }],
      { delay: 90, duration: 240, easing: OPEN.easing, fill: 'backwards' },
    );

    return () => {
      reveal.cancel();
      enter.cancel();
      cards.forEach(animation => animation.cancel());
    };
  }, [from]);

  useLayoutEffect(() => {
    const el = rootRef.current;
    const header = headerRef.current;

    if (!closingTo || !el || !header) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClosed();

      return;
    }

    const clip = getComputedStyle(el).clipPath;
    const cards = closingTo === 'fade' ? [] : animateCards(cardEls.current, closingTo, true);

    const exit = el.animate(
      closingTo === 'fade'
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [{ clipPath: clip === 'none' ? FULL : clip }, { clipPath: sectionClip(el, closingTo.box) }],
      CLOSE,
    );

    const fade = header.animate([{ opacity: 0 }], { duration: 110, fill: 'forwards' });
    exit.onfinish = onClosed;

    return () => {
      exit.onfinish = null;
      exit.cancel();
      fade.cancel();
      cards.forEach(animation => animation.cancel());
    };
  }, [closingTo, onClosed]);

  // Cards that shifted to make room slide from where they were.
  useLayoutEffect(() => {
    const before = beforeRects.current;
    beforeRects.current = null;

    if (!before) return;

    for (const [id, el] of cardEls.current) {
      const a = before.get(id);

      if (!a) continue;
      const b = el.getBoundingClientRect();

      if (a.left === b.left && a.top === b.top) continue;
      el.animate(
        [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }],
        { duration: 200, easing: 'ease' },
      );
    }
  }, [drag?.index]);

  const others = drag ? tiles.filter(t => t.id !== drag.id) : tiles;
  const dragged = drag ? tiles.find(t => t.id === drag.id) : undefined;

  const startPress = (e: React.PointerEvent<HTMLElement>, tile: CanvasTile) => {
    if (e.button !== 0 || closingTo) return;
    const card = e.currentTarget;
    const touch = e.pointerType === 'touch';
    const sx = e.clientX;
    const sy = e.clientY;
    let px = sx;
    let py = sy;
    let gx = 0;
    let gy = 0;
    let started = false;
    let cancelled = false;
    let hold: ReturnType<typeof setTimeout> | undefined;

    const begin = () => {
      if (started || cancelled) return;
      started = true;
      const r = card.getBoundingClientRect();
      gx = sx - r.left;
      gy = sy - r.top;
      setDrag({ id: tile.id, index: tiles.indexOf(tile), x: px - gx, y: py - gy, w: r.width, h: r.height });
    };

    const blockScroll = (ev: TouchEvent) => {
      if (started && ev.cancelable) ev.preventDefault();
    };

    const onMove = (ev: PointerEvent) => {
      px = ev.clientX;
      py = ev.clientY;

      if (!started) {
        const dist = Math.hypot(px - sx, py - sy);

        if (touch && dist > 8) cancelled = true;
        else if (!touch && dist >= 4) begin();

        return;
      }

      if (draggedEl.current) {
        draggedEl.current.style.left = `${px - gx}px`;
        draggedEl.current.style.top = `${py - gy}px`;
      }

      const current = dragRef.current;

      if (!current) return;
      const shown = tiles.filter(t => t.id !== current.id);
      let index = current.index;

      for (const [i, t] of shown.entries()) {
        const r = cardEls.current.get(t.id)?.getBoundingClientRect();

        if (!r || px < r.left || px > r.right || py < r.top || py > r.bottom) continue;
        index = px < r.left + r.width / 2 ? i : i + 1;
        break;
      }

      if (index === current.index) return;
      beforeRects.current = new Map(Array.from(cardEls.current, ([id, el]) => [id, el.getBoundingClientRect()]));
      setDrag({ ...current, index, x: px - gx, y: py - gy });
    };

    const stopListening = () => {
      clearTimeout(hold);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('touchmove', blockScroll);
    };

    // The browser took the pointer away: put the card back without opening or moving anything.
    const onCancel = () => {
      stopListening();
      setDrag(null);
    };

    const onUp = () => {
      stopListening();

      if (started) {
        const current = dragRef.current;

        if (current) onReorder(current.id, current.index);
        setDrag(null);
      } else if (!cancelled && Math.hypot(px - sx, py - sy) < 4) {
        onOpen(tile);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('touchmove', blockScroll, { passive: false });

    if (touch) hold = setTimeout(begin, TOUCH_HOLD_MS);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) props.onClose();
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [props]);

  const cardClass =
    'group relative flex w-full max-w-[280px] select-none flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white sm:w-[280px]';

  const gap = drag && <div key="gap" className="w-full max-w-[280px] sm:w-[280px]" style={{ height: drag.h }} />;

  return (
    <section
      ref={rootRef}
      aria-label={section.name}
      className="absolute inset-0 z-30 flex flex-col overflow-hidden border border-slate-200 bg-page"
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <header ref={headerRef} className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-100 bg-white px-4">
          <button
            type="button"
            onClick={props.onClose}
            title="Back to the board (Esc)"
            aria-label="Back to the board"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Board
          </button>
          <button
            type="button"
            onClick={props.onDeleteSection}
            title="Delete section"
            aria-label={`Delete ${section.name}`}
            className="ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-28 pt-6 sm:px-6">
          {tiles.length === 0 ? (
            <p className="py-24 text-center text-sm text-slate-400">No links here yet. Use Add link, or drag cards into this box on the board.</p>
          ) : (
            <div className="flex flex-wrap justify-center gap-5">
              {others.map((tile, i) => (
                <React.Fragment key={tile.id}>
                  {drag?.index === i && gap}
                  <article
                    data-filter-item
                    ref={el => {
                      if (el) cardEls.current.set(tile.id, el);
                      else cardEls.current.delete(tile.id);
                    }}
                    role="link"
                    tabIndex={0}
                    aria-label={`Open ${tile.title}`}
                    onPointerDown={e => startPress(e, tile)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') onOpen(tile);
                    }}
                    onContextMenu={e => {
                      if (drag) e.preventDefault();
                    }}
                    className={`${cardClass} origin-top-left card-lift cursor-grab focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400`}
                    style={{ touchAction: 'pan-y' }}
                  >
                    <LinkCard tile={tile} size="page" onToggleDone={props.onToggleDone} onEdit={props.onEdit} onDelete={props.onDelete} />
                  </article>
                </React.Fragment>
              ))}
              {drag && drag.index >= others.length && gap}
            </div>
          )}
        </div>
      </div>

      {drag && dragged && (
        <article
          ref={draggedEl}
          aria-hidden
          className={`${cardClass} pointer-events-none z-50`}
          style={{
            // Inline, because the shared card classes include `relative`, which would beat a `fixed` class.
            position: 'fixed',
            left: drag.x,
            top: drag.y,
            width: drag.w,
            maxWidth: 'none',
            transform: 'rotate(1.5deg) scale(1.04)',
            boxShadow: '0 18px 40px rgba(15,23,42,.22)',
          }}
        >
          <LinkCard tile={dragged} size="page" onToggleDone={props.onToggleDone} onEdit={props.onEdit} onDelete={props.onDelete} />
        </article>
      )}
    </section>
  );
}
