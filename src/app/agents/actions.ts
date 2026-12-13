'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { pool } from '@/lib/db';
import { disconnect, issueKey } from '@/lib/mcp/access';

async function account() {
  const session = await auth.api.getSession({ headers: await headers(), query: { disableCookieCache: true } });

  if (!session) throw new Error('Sign in again.');

  return session.user.id;
}

export async function createKey(_previous: string | null, data: FormData) {
  const name = z.string().trim().min(1).max(60).safeParse(data.get('name'));

  if (!name.success) return 'Enter a name for this key.';

  const token = await issueKey(await account(), name.data, data.get('write') === 'on');
  revalidatePath('/agents');

  return token ?? 'Revoke an existing key first. You can have ten active keys.';
}

export async function revoke(data: FormData) {
  const user = await account();
  const id = z.string().min(1).max(256).parse(data.get('id'));

  if (data.get('kind') === 'key') {
    await pool.query('DELETE FROM agent_keys WHERE user_id = $1 AND id = $2', [user, id]);
  } else {
    await disconnect(user, id);
  }

  revalidatePath('/agents');
}
