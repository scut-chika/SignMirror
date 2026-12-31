import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createGeneration } from '@/lib/sign-speak';
import type { AvatarOption } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { error: `Rate limit reached. Please wait ${retryAfterSec}s before starting another live run.` },
      { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
    );
  }

  let body: { text?: unknown; avatar?: unknown };
  try {
    body = (await request.json()) as { text?: unknown; avatar?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (text.length < 3 || text.length > 500) {
    return NextResponse.json(
      { error: 'Please enter an English notice between 3 and 500 characters.' },
      { status: 400 }
    );
  }

  const avatar: AvatarOption =
    body.avatar === 'default-male' ? 'default-male' : 'default-female';

  try {
    const job = await createGeneration({ text, avatar });
    return NextResponse.json(
      { ...job, rateLimitRemaining: limit.remaining },
      { status: 202 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to start sign generation.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
