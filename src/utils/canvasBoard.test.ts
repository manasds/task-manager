import assert from 'node:assert/strict';
import test from 'node:test';
import type { CanvasSection } from '../types/canvas';
import {
  BOX_HEAD,
  CARD_H,
  CARD_W,
  arrangeSections,
  boundsOf,
  boxRect,
  boxHeight,
  boxWidth,
  clampCamera,
  colsForWidth,
  defaultBoardCamera,
  fitCamera,
  isOnScreen,
  magneticPosition,
  newSectionSpot,
  overlaps,
  sectionSpot,
  slotIndexAt,
  slotPosition,
  visibleBoxRect,
  zoomCamera,
} from './canvasBoard';

const section: CanvasSection = { id: 's', name: 'Best', x: 100, y: 50, cols: 2, createdAt: '2026-01-01T00:00:00.000Z' };

test('box size follows its columns and cards', () => {
  assert.equal(colsForWidth(boxWidth(3)), 3);
  assert.equal(colsForWidth(1), 1);
  assert.equal(colsForWidth(100_000), 6);
  assert.ok(boxHeight(2, 0) > BOX_HEAD);
  assert.equal(boxHeight(2, 1), boxHeight(2, 2));
  assert.ok(boxHeight(2, 3) > boxHeight(2, 2));
});

test('the regular board shrinks to occupied columns and expands as cards arrive', () => {
  const wide = { ...section, cols: 4 };
  assert.equal(visibleBoxRect(section, 1).w, boxWidth(1));
  assert.equal(visibleBoxRect(wide, 2).w, boxWidth(2));
  assert.deepEqual(visibleBoxRect(wide, 5), boxRect(wide, 5));
  assert.deepEqual(visibleBoxRect(section, 0), boxRect(section, 0));
  assert.equal(boxRect(section, 1).w, boxWidth(2));
});

test('new sections start beside the last section, even on a wide board', () => {
  assert.deepEqual(newSectionSpot([], 2), { x: 0, y: 0 });
  const last = boxRect({ ...section, x: 2000 }, 3);
  assert.deepEqual(newSectionSpot([boxRect(section, 1), last], 2), { x: last.x + last.w + 60, y: last.y });
});

test('new sections skip staggered neighbours and tall boxes in any order', () => {
  const last = boxRect(section, 1);
  const tall = boxRect({ ...section, x: 700, y: -500 }, 8);
  const offset = boxRect({ ...section, x: 1300, y: 100 }, 1);
  const below = boxRect({ ...section, x: 1900, y: 900 }, 1);
  const occupied = [offset, below, tall, last];
  const spot = newSectionSpot(occupied, 2);
  assert.deepEqual(spot, { x: offset.x + offset.w + 60, y: last.y });
  assert.ok(occupied.every(box => !overlaps(boxRect({ ...section, ...spot }, 0), box, 60)));
});

test('slots and the slot under a point agree', () => {
  for (let i = 0; i < 5; i++) {
    const p = slotPosition(section, i);
    assert.equal(slotIndexAt(section, { x: p.x + CARD_W / 2, y: p.y + CARD_H / 2 }, 5), i);
  }

  assert.equal(slotIndexAt(section, { x: section.x + 2000, y: section.y + 2000 }, 3), 3);
  assert.equal(slotIndexAt(section, { x: section.x - 50, y: section.y }, 3), 0);
});

test('fitCamera centres the content and clampCamera keeps the board in reach', () => {
  const content = { x: 0, y: 0, w: 1000, h: 500 };
  const view = { width: 1200, height: 800 };
  const cam = fitCamera(content, view, 50, 1);

  assert.equal(cam.z, 1);
  assert.equal(cam.x, 100);
  assert.equal(cam.y, 150);

  const far = clampCamera({ x: 99_999, y: -99_999, z: 1 }, content, view);
  assert.equal(far.x, view.width - 120);
  assert.equal(far.y, 120 - content.h);
  assert.deepEqual(clampCamera(cam, content, view), cam);
});

test('zoomCamera keeps the point under the pointer still', () => {
  const cam = { x: 10, y: 20, z: 1 };
  const at = { x: 300, y: 200 };
  const next = zoomCamera(cam, 2, at, 0.1, 4);
  const before = { x: (at.x - cam.x) / cam.z, y: (at.y - cam.y) / cam.z };
  const after = { x: (at.x - next.x) / next.z, y: (at.y - next.y) / next.z };

  assert.deepEqual(after, before);
  assert.equal(zoomCamera(cam, 100, at, 0.1, 4).z, 4);
});

test('isOnScreen', () => {
  const view = { width: 800, height: 600 };
  assert.ok(isOnScreen({ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 0, z: 1 }, view));
  assert.ok(!isOnScreen({ x: 0, y: 0, w: 10, h: 10 }, { x: 900, y: 0, z: 1 }, view));
});

test('boundsOf', () => {
  assert.equal(boundsOf([]), null);
  assert.deepEqual(boundsOf([{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: -5, w: 5, h: 5 }]), { x: 0, y: -5, w: 25, h: 15 });
});

test('a section clears nearby boxes without shifting an already clear drop', () => {
  const box = { x: 0, y: 0, w: 100, h: 100 };
  const others = [box, { ...box, x: 230 }];
  assert.deepEqual(sectionSpot({ ...box, x: 90 }, others), { x: 112, y: 0 });
  assert.deepEqual(sectionSpot({ ...box, x: 115 }, others), { x: 115, y: 0 });
});

test('default zoom is 60% on All and 67% on filtered boards regardless of result size', () => {
  const view = { width: 1280, height: 720 };

  for (const w of [CARD_W, boxWidth(2), 3200]) {
    const rect = { x: 800, y: 450, w, h: 500 };
    const filtered = defaultBoardCamera(rect, view, true);
    assert.equal(defaultBoardCamera(rect, view, false).z, 0.6);
    assert.equal(filtered.z, 0.67);
    assert.ok(Math.abs(filtered.x + (rect.x + w / 2) * filtered.z - view.width / 2) < 1e-6);
  }
});

test('auto-arrange packs mixed heights without mutating saved positions or column counts', () => {
  const counts = new Map([['a', 1], ['b', 12], ['c', 4], ['d', 0], ['e', 6]]);
  const source = Array.from(counts.keys(), id => ({ ...section, id }));
  const before = structuredClone(source);
  const arranged = arrangeSections(source, counts);
  const rects = arranged.map(s => boxRect(s, counts.get(s.id) ?? 0));

  assert.deepEqual(source, before);
  assert.deepEqual(arranged.map(s => s.id), [...counts.keys()]);
  assert.equal(arranged[0].cols, 1);
  assert.deepEqual(arrangeSections(arranged, counts), arranged);
  assert.deepEqual(arrangeSections([], counts), []);

  for (const [index, rect] of rects.entries()) {
    assert.ok(!rects.slice(index + 1).some(other => overlaps(rect, other, 32)));
  }
});

test('magnetic pull is local, zoom independent in screen pixels and never overshoots', () => {
  const target = { x: 0, y: 10 };
  const near = magneticPosition({ x: 20, y: 10 }, target, 1);
  assert.ok(near.x > 0 && near.x < 20);
  assert.equal(near.y, 10);
  assert.equal(magneticPosition({ x: 40, y: 10 }, target, 0.5).x, near.x * 2);
  assert.deepEqual(magneticPosition(target, target, 1), target);
  assert.deepEqual(magneticPosition({ x: 100, y: 10 }, target, 1), { x: 100, y: 10 });
});
