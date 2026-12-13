import { NextResponse } from 'next/server';
import { addLink } from '@/lib/addLink';
import { LimitError } from '@/lib/limits';
import { getRequestUserId } from '@/lib/requestUser';
import { saveLinkSchema } from '@/types/canvas';

export const runtime = 'nodejs';

/**
 * POST /api/canvas/save with { url, title?, note?, sectionId?, image? }: add a link to the end of a section.
 * Used by the browser extension; the server places the link and fills in what was left out.
 */
export async function POST(request: Request) {
  try {
    const userId = await getRequestUserId(request);

    if (!userId) {
      return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
    }

    const body = saveLinkSchema.safeParse(await request.json().catch(() => null));

    if (!body.success) {
      return NextResponse.json({ error: 'Invalid link' }, { status: 400 });
    }

    return NextResponse.json(await addLink(userId, body.data, 'extension'));
  } catch (error) {
    if (error instanceof LimitError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }

    console.error(error);

    return NextResponse.json({ error: 'Could not save the link' }, { status: 500 });
  }
}
