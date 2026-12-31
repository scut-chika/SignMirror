import { NextResponse } from 'next/server';
import { createTranslation } from '@/lib/sign-speak';
import type { SignSpeakModel } from '@/lib/types';

export const dynamic = 'force-dynamic';

const VALID_MODELS: SignSpeakModel[] = ['iris.5.glance', 'iris.5.view', 'iris.5.gaze'];

export async function POST(request: Request) {
  let body: { fileId?: unknown; primaryModel?: unknown; crossCheck?: unknown };
  try {
    body = (await request.json()) as {
      fileId?: unknown;
      primaryModel?: unknown;
      crossCheck?: unknown;
    };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const fileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';
  if (!fileId || !fileId.startsWith('file_')) {
    return NextResponse.json({ error: 'A valid Sign-Speak file_id is required.' }, { status: 400 });
  }

  const primaryModel: SignSpeakModel = VALID_MODELS.includes(body.primaryModel as SignSpeakModel)
    ? (body.primaryModel as SignSpeakModel)
    : 'iris.5.glance';

  const secondaryModel: SignSpeakModel =
    primaryModel === 'iris.5.gaze' ? 'iris.5.glance' : 'iris.5.gaze';

  const models: SignSpeakModel[] = body.crossCheck
    ? [primaryModel, secondaryModel]
    : [primaryModel];

  try {
    const jobs = await Promise.all(
      models.map((model) => createTranslation({ fileId, model }))
    );
    return NextResponse.json({ jobs }, { status: 202 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to start IRIS 5 back-translation.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
