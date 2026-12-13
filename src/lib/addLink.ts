import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { pool } from './db';
import { lastPositionInSection, listSections, saveSection, saveTile } from '@/lib/canvas';
import { InputError } from './mcp/common';
import { lookupPreview } from '@/lib/linkPreview';
import { saveLinkSchema, type CanvasSection, type CanvasTile, type LinkPreview } from '@/types/canvas';
import { detectKind, getDomain, positionBetween } from '@/utils/canvas';

/** A preview that could not be fetched leaves the image unset, so the canvas tries again later. */
async function previewOrNothing(url: string): Promise<LinkPreview | null> {
  try {
    return await lookupPreview(url);
  } catch {
    return null;
  }
}

export async function addLink(userId: string, input: z.infer<typeof saveLinkSchema>, mode: 'agent' | 'extension') {
  const { url, title, note, sectionId, image } = input;
  const preview = mode === 'agent' || (title && image) ? null : await previewOrNothing(url);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    // Concurrent saves must agree on the first section, its next position and the account cap.
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [userId]);
    const sections = await listSections(userId, client);

    if (mode === 'agent' && sectionId && !sections.some(s => s.id === sectionId)) {
      throw new InputError('Section not found.');
    }

    let section: CanvasSection | undefined = sections.find(s => s.id === sectionId) ?? sections[0];

    if (!section) {
      section = { id: randomUUID(), name: 'Links', x: 0, y: 0, cols: 3, createdAt: new Date().toISOString() };
      await saveSection(userId, section, client);
    }

    const tile: CanvasTile = {
      id: randomUUID(),
      url,
      title: (title || preview?.title || getDomain(url) || url).slice(0, 300),
      kind: detectKind(url),
      status: 'active',
      note: note ?? '',
      position: positionBetween((await lastPositionInSection(userId, section.id, client)) ?? undefined, undefined),
      createdAt: new Date().toISOString(),
      sectionId: section.id,
      x: null,
      y: null,
      image: image ?? (preview ? (preview.image ?? '') : null),
    };

    await saveTile(userId, tile, client);
    await client.query('COMMIT');

    return { tile, section: { id: section.id, name: section.name } };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
