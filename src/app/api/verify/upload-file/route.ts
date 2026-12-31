import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { uploadVideoBuffer } from '@/lib/sign-speak';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'application/octet-stream',
]);
const ALLOWED_EXT_RE = /\.(mp4|webm|mov|m4v)$/i;

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { error: `Rate limit reached. Please wait ${retryAfterSec}s before uploading another video.` },
      { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid multipart upload request.' }, { status: 400 });
  }

  const rawFile = formData.get('file');
  if (!(rawFile instanceof File)) {
    return NextResponse.json({ error: 'Please attach an ASL video file (.mp4, .webm, or .mov).' }, { status: 400 });
  }

  if (rawFile.size <= 0) {
    return NextResponse.json({ error: 'The selected video file is empty.' }, { status: 400 });
  }

  if (rawFile.size > MAX_BYTES) {
    return NextResponse.json(
      { error: 'Video file exceeds the 25 MB limit. Please trim or compress it first.' },
      { status: 413 }
    );
  }

  const mime = (rawFile.type || '').toLowerCase();
  const hasAllowedExt = ALLOWED_EXT_RE.test(rawFile.name || '');
  if (!hasAllowedExt && !ALLOWED_MIME_TYPES.has(mime)) {
    return NextResponse.json(
      { error: 'Unsupported format. Please upload an MP4, WebM, or MOV video.' },
      { status: 400 }
    );
  }

  try {
    const arrBuf = await rawFile.arrayBuffer();
    const safeName = (rawFile.name || 'uploaded-asl.mp4').replace(/[^\w.\-]/g, '_');
    const contentType = mime.startsWith('video/') ? mime : 'video/mp4';
    const staged = await uploadVideoBuffer(arrBuf, safeName, contentType, MAX_BYTES);
    return NextResponse.json(
      { ...staged, fileName: rawFile.name, rateLimitRemaining: limit.remaining },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to upload ASL video.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
