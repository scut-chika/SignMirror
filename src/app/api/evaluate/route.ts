import { NextResponse } from 'next/server';
import { evaluateRoundTrip } from '@/lib/evaluator';
import type { TranslationResult } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  let body: {
    sourceText?: unknown;
    primary?: unknown;
    crossCheck?: unknown;
  };
  try {
    body = (await request.json()) as {
      sourceText?: unknown;
      primary?: unknown;
      crossCheck?: unknown;
    };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const sourceText = typeof body.sourceText === 'string' ? body.sourceText.trim() : '';
  if (!sourceText) {
    return NextResponse.json({ error: 'sourceText is required.' }, { status: 400 });
  }

  if (!body.primary || typeof body.primary !== 'object') {
    return NextResponse.json({ error: 'primary translation result is required.' }, { status: 400 });
  }

  const primary = body.primary as TranslationResult;
  const crossCheck =
    body.crossCheck && typeof body.crossCheck === 'object'
      ? (body.crossCheck as TranslationResult)
      : null;

  try {
    const report = await evaluateRoundTrip({ sourceText, primary, crossCheck });
    return NextResponse.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Evaluation failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
