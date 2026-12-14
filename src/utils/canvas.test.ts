import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import { canvasTileSchema } from '../types/canvas';
import { detectKind, getYouTubeId, positionBetween, searchCanvas } from './canvas';

test('positionBetween', () => {
  assert.equal(positionBetween(2, 4), 3);
  assert.equal(positionBetween(2, undefined), 3);
  assert.equal(positionBetween(undefined, 2), 1);
  assert.equal(positionBetween(), 0);
});

test('detectKind and getYouTubeId', () => {
  assert.equal(detectKind('https://www.youtube.com/watch?v=abcdefghijk'), 'youtube');
  assert.equal(detectKind('https://example.com/post'), 'article');
  assert.equal(detectKind('not a url'), 'other');
  assert.equal(getYouTubeId('https://youtu.be/abcdefghijk'), 'abcdefghijk');
  assert.equal(getYouTubeId('https://example.com'), null);
});

describe('canvasTileSchema', () => {
  const valid = {
    id: 't1',
    url: 'https://example.com/post',
    title: 'A post',
    kind: 'article',
    status: 'active',
    note: '',
    position: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  test('search combines words across the title, URL, notes and section without changing order', () => {
    const section = { id: 's', name: 'Design', x: 0, y: 0, cols: 2, createdAt: valid.createdAt };
    const first = canvasTileSchema.parse({ ...valid, title: 'Café', note: 'Typography', sectionId: section.id });
    const second = canvasTileSchema.parse({ ...valid, id: 't2' });
    const tiles = [first, second];

    assert.deepEqual(searchCanvas(tiles, [section], '  CAFE  typo design example.com/post '), [first]);
    assert.deepEqual(searchCanvas(tiles, [section], 'example.com'), tiles);
    assert.deepEqual(searchCanvas(tiles, [section], 'design missing'), []);
    assert.equal(searchCanvas(tiles, [section], '  '), tiles);
  });

  test('search corrects omitted, extra, substituted and swapped letters across fields', () => {
    const section = { id: 's', name: 'Design', x: 0, y: 0, cols: 2, createdAt: valid.createdAt };

    const tile = canvasTileSchema.parse({
      ...valid, title: 'Durable', url: 'https://youtube.com/watch', note: 'Typography', sectionId: section.id,
    });

    for (const query of ['durble', 'durrable', 'durxble', 'desgin', 'YOTUBE', 'typxgraphz', 'durble desgin yotube']) {
      assert.deepEqual(searchCanvas([tile], [section], query), [tile], query);
    }

    for (const query of ['durble absent', 'dxxable', 'typxgrxphz', 'watxh 123']) {
      assert.deepEqual(searchCanvas([tile], [section], query), [], query);
    }
  });

  test('literal results take precedence and short terms stay exact', () => {
    const first = canvasTileSchema.parse({ ...valid, title: 'Durable cat' });
    const second = canvasTileSchema.parse({ ...valid, id: 't2', title: 'Durble' });
    assert.deepEqual(searchCanvas([first, second], [], 'durble'), [second]);
    assert.deepEqual(searchCanvas([first], [], 'cot'), []);
    assert.deepEqual(searchCanvas([second], [], 'durable'), [second]);
  });

  test('accepts a valid tile', () => {
    assert.equal(canvasTileSchema.safeParse(valid).success, true);
  });

  test('rejects non-http(s) urls', () => {
    assert.equal(canvasTileSchema.safeParse({ ...valid, url: 'javascript:alert(1)' }).success, false);
    assert.equal(canvasTileSchema.safeParse({ ...valid, url: 'ftp://x' }).success, false);
  });

  test('rejects an empty title', () => {
    assert.equal(canvasTileSchema.safeParse({ ...valid, title: '' }).success, false);
  });

  test('rejects an unknown kind', () => {
    assert.equal(canvasTileSchema.safeParse({ ...valid, kind: 'video' }).success, false);
  });
});
