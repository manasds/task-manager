import type { CanvasKind, CanvasSection, CanvasTile } from '../types/canvas';

/** Position for a tile between two neighbours; either may be missing at an end of the list. */
export function positionBetween(before?: number, after?: number): number {
  if (before !== undefined && after !== undefined) return (before + after) / 2;

  if (before !== undefined) return before + 1;

  if (after !== undefined) return after - 1;

  return 0;
}

function parseUrl(url: string): URL | null {
  try {
    const u = new URL(url.trim());

    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
}

export function getDomain(url: string): string {
  const u = parseUrl(url);

  return u ? u.hostname.replace(/^www\./, '') : '';
}

export function detectKind(url: string): CanvasKind {
  const u = parseUrl(url);

  if (!u) return 'other';
  const host = u.hostname.toLowerCase().replace(/^www\./, '');

  if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) return 'youtube';

  if (
    host === 'medium.com' ||
    host.endsWith('.medium.com') ||
    host.includes('substack') ||
    host === 'dev.to' ||
    host.includes('blog') ||
    u.pathname.toLowerCase().includes('blog')
  ) {
    return 'blog';
  }

  return 'article';
}

export function getYouTubeId(url: string): string | null {
  const u = parseUrl(url);

  if (!u) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const valid = (id: string | null | undefined) => (id && /^[\w-]{6,}$/.test(id) ? id : null);

  if (host === 'youtu.be') return valid(u.pathname.split('/')[1]);

  if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
    const v = u.searchParams.get('v');

    if (v) return valid(v);
    const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);

    if (m) return valid(m[1]);
  }

  return null;
}

export function youtubeThumbnail(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

function normalizeSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Only branch at a mismatch. The edit budget caps recursion at two levels. */
function withinEdits(term: string, word: string, remaining: number, i = 0, j = 0): boolean {
  if (Math.abs(term.length - i - (word.length - j)) > remaining) return false;

  while (i < term.length && term[i] === word[j]) {
    i++;
    j++;
  }

  if (i === term.length || j === word.length) return true;

  if (!remaining) return false;

  return (
    (term[i] === word[j + 1] && term[i + 1] === word[j] && withinEdits(term, word, remaining - 1, i + 2, j + 2)) ||
    withinEdits(term, word, remaining - 1, i + 1, j + 1) ||
    withinEdits(term, word, remaining - 1, i + 1, j) ||
    withinEdits(term, word, remaining - 1, i, j + 1)
  );
}

/** Prefer literal results so a typo correction never reorders draggable cards. */
export function searchCanvas(tiles: CanvasTile[], sections: CanvasSection[], query: string): CanvasTile[] {
  if (!query.trim()) return tiles;
  const terms = normalizeSearch(query.trim()).split(/\s+/);
  const names = new Map(sections.map(section => [section.id, section.name]));

  const texts = tiles.map(tile => {
    const section = tile.sectionId ? names.get(tile.sectionId) : '';

    return normalizeSearch([tile.title, tile.url, tile.note, section].join(' '));
  });

  const exact = tiles.filter((_, index) => terms.every(term => texts[index].includes(term)));

  if (exact.length) return exact;

  const checks = terms.map(term => ({
    term,
    edits: term.length < 4 || !/^\p{L}+$/u.test(term) ? 0 : term.length < 8 ? 1 : 2,
  }));

  return tiles.filter((_, index) => {
    const text = texts[index];
    let words: string[] | undefined;

    return checks.every(({ term, edits }) => {
      if (text.includes(term)) return true;

      if (!edits) return false;
      words ??= text.match(/\p{L}+/gu) ?? [];

      return words.some(word => withinEdits(term, word, edits));
    });
  });
}
