import { NextResponse } from 'next/server';
import { getTranslation } from '@/lib/sign-speak';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || id.length > 120) {
    return NextResponse.json({ error: 'Invalid translation ID.' }, { status: 400 });
  }
  try {
    const job = await getTranslation(id);
    return NextResponse.json(job);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to fetch translation status.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
