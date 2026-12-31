import { NextResponse } from 'next/server';
import { getFileStatus } from '@/lib/sign-speak';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || id.length > 120) {
    return NextResponse.json({ error: 'Invalid file ID.' }, { status: 400 });
  }
  try {
    const info = await getFileStatus(id);
    return NextResponse.json(info);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to check staged file status.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
