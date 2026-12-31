import { NextResponse } from 'next/server';
import { rewriteNoticeForAsl } from '@/lib/evaluator';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  let body: { sourceText?: unknown };
  try {
    body = (await request.json()) as { sourceText?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const sourceText = typeof body.sourceText === 'string' ? body.sourceText.trim() : '';
  if (sourceText.length < 3) {
    return NextResponse.json({ error: 'Enter at least 3 characters to rewrite.' }, { status: 400 });
  }
  if (sourceText.length > 500) {
    return NextResponse.json({ error: 'Notice must be 500 characters or fewer.' }, { status: 400 });
  }

  try {
    const result = await rewriteNoticeForAsl(sourceText);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Rewrite failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
