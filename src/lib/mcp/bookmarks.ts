import { z } from 'zod';
import { pool } from '../db';
import { addLink } from '../addLink';
import { canvasTileSchema, saveLinkSchema, type CanvasTile } from '../../types/canvas';
import { InputError, id, page } from './common';

export const saveBookmarkSchema = saveLinkSchema.omit({ image: true }).strict();

export const listBookmarksSchema = z.strictObject({
  ...page, sectionId: id.optional(), status: canvasTileSchema.shape.status.optional(),
});

export const editBookmarkSchema = z.strictObject({
  id, status: canvasTileSchema.shape.status.optional(), title: canvasTileSchema.shape.title.optional(),
  note: canvasTileSchema.shape.note.optional(),
});

type Bookmark = Pick<CanvasTile, 'id' | 'title' | 'url' | 'status' | 'note' | 'sectionId'>;

const columns = 'id, title, url, status, note, section_id AS "sectionId"';

export async function listBookmarks(user: string, input: z.infer<typeof listBookmarksSchema>) {
  const { query, sectionId, status, limit, offset } = input;

  const { rows } = await pool.query<Bookmark>(
    `SELECT ${columns} FROM canvas_tiles WHERE user_id = $1
       AND ($2::text IS NULL OR strpos(lower(concat_ws(' ', title, url, note)), lower($2)) > 0)
       AND ($3::text IS NULL OR section_id = $3) AND ($4::text IS NULL OR status = $4)
     ORDER BY created_at DESC, id LIMIT $5 OFFSET $6`, [user, query, sectionId, status, limit + 1, offset]
  );

  return {
    bookmarks: rows.slice(0, limit).map(({ note, ...item }) => ({ ...item, excerpt: note.slice(0, 160) })),
    nextOffset: rows.length > limit ? offset + limit : null,
  };
}

export async function getBookmark(user: string, bookmarkId: string) {
  const { rows } = await pool.query<Bookmark>(
    `SELECT ${columns} FROM canvas_tiles WHERE user_id = $1 AND id = $2`, [user, bookmarkId]
  );

  if (!rows.length) throw new InputError('Bookmark not found.');

  return rows[0];
}

export async function saveBookmark(user: string, input: z.infer<typeof saveBookmarkSchema>) {
  const { tile, section } = await addLink(user, input, 'agent');

  return { id: tile.id, title: tile.title, url: tile.url, section };
}

export async function editBookmark(user: string, input: z.infer<typeof editBookmarkSchema>) {
  if (Object.keys(input).length === 1) throw new InputError('Provide a title, note or status.');

  const { rows } = await pool.query<Bookmark>(
    `UPDATE canvas_tiles SET status = coalesce($3, status), title = coalesce($4, title),
       note = coalesce($5, note), updated_at = now() WHERE user_id = $1 AND id = $2 RETURNING ${columns}`,
    [user, input.id, input.status, input.title, input.note]
  );

  if (!rows.length) throw new InputError('Bookmark not found.');

  return rows[0];
}

export async function deleteBookmark(user: string, bookmarkId: string) {
  const result = await pool.query('DELETE FROM canvas_tiles WHERE user_id = $1 AND id = $2', [user, bookmarkId]);

  if (!result.rowCount) throw new InputError('Bookmark not found.');

  return { deleted: bookmarkId };
}
