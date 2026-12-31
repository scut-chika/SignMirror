import { NextResponse } from 'next/server';
import { isAllowedMediaUrl, uploadVideoFromUrl } from '@/lib/sign-speak';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  let body: { videoUrl?: unknown };
  try {
    body = (await request.json()) as { videoUrl?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const videoUrl = typeof body.videoUrl === 'string' ? body.videoUrl.trim() : '';
  if (!videoUrl || !isAllowedMediaUrl(videoUrl)) {
    return NextResponse.json(
      { error: 'Invalid or unauthorized video URL.' },
      { status: 400 }
    );
  }

  try {
    const staged = await uploadVideoFromUrl(videoUrl);
    return NextResponse.json(staged, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to stage video for verification.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
