import type { CanvasSection } from '../types/canvas';

/** Card size on the board, in canvas units (pixels at 100% zoom). */
export const CARD_W = 224;
export const CARD_H = 196;

/** Section box header height, inner padding, gap between cards, and the body height of an empty box. */
export const BOX_HEAD = 56;
export const BOX_PAD = 18;
export const BOX_GAP = 14;
export const EMPTY_BODY = 140;
export const MAX_COLS = 6;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Where the board is drawn: canvas point (x, y) appears at screen (x * z + cam.x, y * z + cam.y). */
export interface Camera {
  x: number;
  y: number;
  z: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export function boxWidth(cols: number): number {
  return 2 * BOX_PAD + cols * CARD_W + (cols - 1) * BOX_GAP;
}

export function boxHeight(cols: number, count: number): number {
  if (count === 0) return BOX_HEAD + EMPTY_BODY;

  return BOX_HEAD + Math.ceil(count / cols) * (CARD_H + BOX_GAP) - BOX_GAP + BOX_PAD;
}

export function boxRect(section: CanvasSection, count: number): Rect {
  return { x: section.x, y: section.y, w: boxWidth(section.cols), h: boxHeight(section.cols, count) };
}

/** Keep room for future cards in saved placement, but draw only occupied columns. */
export function visibleBoxRect(section: CanvasSection, count: number): Rect {
  const rect = boxRect(section, count);

  if (count > 0 && count < section.cols) rect.w = boxWidth(count);

  return rect;
}

/** Top-left of the card in grid slot `index` of a box. */
export function slotPosition(section: CanvasSection, index: number): Point {
  return {
    x: section.x + BOX_PAD + (index % section.cols) * (CARD_W + BOX_GAP),
    y: section.y + BOX_HEAD + Math.floor(index / section.cols) * (CARD_H + BOX_GAP),
  };
}

/** The grid slot under a canvas point in a box, clamped to 0…count. */
export function slotIndexAt(section: CanvasSection, point: Point, count: number): number {
  const col = Math.min(
    section.cols - 1,
    Math.max(0, Math.floor((point.x - section.x - BOX_PAD + BOX_GAP / 2) / (CARD_W + BOX_GAP)))
  );

  const row = Math.max(0, Math.floor((point.y - section.y - BOX_HEAD + BOX_GAP / 2) / (CARD_H + BOX_GAP)));

  return Math.min(count, row * section.cols + col);
}

/** Columns for a box dragged to `width` canvas units wide. */
export function colsForWidth(width: number): number {
  return Math.min(MAX_COLS, Math.max(1, Math.round((width - 2 * BOX_PAD + BOX_GAP) / (CARD_W + BOX_GAP))));
}

export function contains(rect: Rect, point: Point): boolean {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

/** True when the two rectangles come closer than `margin`. */
export function overlaps(a: Rect, b: Rect, margin = 0): boolean {
  return a.x < b.x + b.w + margin && a.x + a.w + margin > b.x && a.y < b.y + b.h + margin && a.y + a.h + margin > b.y;
}

export function boundsOf(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }

  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Camera that centres `rect` in the view with `pad` screen pixels around it, never zooming past `maxZoom`. */
export function fitCamera(rect: Rect, view: Viewport, pad: number, maxZoom: number): Camera {
  const z = Math.min(maxZoom, Math.max(0.1, Math.min((view.width - 2 * pad) / rect.w, (view.height - 2 * pad) / rect.h)));

  return centeredCamera(rect, view, z);
}

function centeredCamera(rect: Rect, view: Viewport, z: number): Camera {
  return { z, x: (view.width - rect.w * z) / 2 - rect.x * z, y: (view.height - rect.h * z) / 2 - rect.y * z };
}

/** The initial scale depends on the filter, independently of how many sections match. */
export function defaultBoardCamera(content: Rect, view: Viewport, filtering: boolean): Camera {
  return centeredCamera(content, view, filtering ? 0.67 : 0.6);
}

/** Start beside the most recent section and skip any boxes crossing that row. */
export function newSectionSpot(occupied: Rect[], cols: number): Point {
  const last = occupied.at(-1);

  if (!last) return { x: 0, y: 0 };
  const gap = 60;
  const candidate = { x: last.x + last.w + gap, y: last.y, w: boxWidth(cols), h: boxHeight(cols, 0) };

  // Moving right can only encounter boxes farther along the row.
  for (const box of [...occupied].sort((a, b) => a.x - b.x)) {
    if (overlaps(candidate, box, gap)) candidate.x = box.x + box.w + gap;
  }

  return { x: candidate.x, y: candidate.y };
}

/** Find the closest clear position using the edges of neighbouring sections. */
export function sectionSpot(rect: Rect, others: Rect[]): Point {
  const gap = 12;
  const clear = (x: number, y: number) => !others.some(b => overlaps({ ...rect, x, y }, b, gap));

  if (clear(rect.x, rect.y)) return { x: rect.x, y: rect.y };

  const xs = [rect.x, ...others.flatMap(b => [b.x - rect.w - gap, b.x + b.w + gap])];
  const ys = [rect.y, ...others.flatMap(b => [b.y - rect.h - gap, b.y + b.h + gap])];
  let best = { x: rect.x, y: rect.y };
  let distance = Infinity;

  for (const x of xs) {
    for (const y of ys) {
      const d = (x - rect.x) ** 2 + (y - rect.y) ** 2;

      if (d < distance && clear(x, y)) {
        best = { x, y };
        distance = d;
      }
    }
  }

  return best;
}

/** Keep part of the board within reach, even after a large trackpad swipe. */
export function clampCamera(cam: Camera, content: Rect, view: Viewport): Camera {
  const dx = Math.min(120, view.width / 3, content.w * cam.z);
  const dy = Math.min(120, view.height / 3, content.h * cam.z);

  return {
    z: cam.z,
    x: Math.min(view.width - dx - content.x * cam.z, Math.max(dx - (content.x + content.w) * cam.z, cam.x)),
    y: Math.min(view.height - dy - content.y * cam.z, Math.max(dy - (content.y + content.h) * cam.z, cam.y)),
  };
}

/** Zoom by `factor` keeping the screen point `at` still. */
export function zoomCamera(cam: Camera, factor: number, at: Point, minZoom: number, maxZoom: number): Camera {
  const z = Math.min(maxZoom, Math.max(minZoom, cam.z * factor));

  return { z, x: at.x - (at.x - cam.x) * (z / cam.z), y: at.y - (at.y - cam.y) * (z / cam.z) };
}

export function isOnScreen(rect: Rect, cam: Camera, view: Viewport): boolean {
  return (
    rect.x * cam.z + cam.x < view.width &&
    (rect.x + rect.w) * cam.z + cam.x > 0 &&
    rect.y * cam.z + cam.y < view.height &&
    (rect.y + rect.h) * cam.z + cam.y > 0
  );
}

/** Pull towards a valid slot near its centre without changing the pointer used for hit testing. */
export function magneticPosition(point: Point, slot: Point, zoom: number): Point {
  const dx = slot.x - point.x;
  const dy = slot.y - point.y;
  const distance = Math.hypot(dx, dy) * zoom;
  const pull = Math.max(0, 1 - distance / 88) ** 2;

  return { x: point.x + dx * pull, y: point.y + dy * pull };
}

/** A temporary reading layout. Keep section order and use the tallest box to start the next row. */
export function arrangeSections(sections: CanvasSection[], counts: ReadonlyMap<string, number>): CanvasSection[] {
  const gap = 32;

  const sizes = sections.map(section => {
    const count = counts.get(section.id) ?? 0;
    const cols = Math.min(section.cols, Math.max(1, count));

    return { cols, w: boxWidth(cols), h: boxHeight(cols, count) };
  });

  const area = sizes.reduce((sum, size) => sum + (size.w + gap) * (size.h + gap), 0);
  const rowWidth = Math.max(...sizes.map(size => size.w), Math.sqrt(area * 1.6));
  let x = 0;
  let y = 0;
  let bottom = 0;

  return sections.map((section, index) => {
    const { cols, w, h } = sizes[index];

    if (x && x + w > rowWidth) {
      x = 0;
      y = bottom + gap;
    }

    const placed = { ...section, x, y, cols };
    bottom = Math.max(bottom, y + h);
    x += w + gap;

    return placed;
  });
}
