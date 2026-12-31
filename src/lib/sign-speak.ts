import crypto from 'node:crypto';
import type {
  AvatarOption,
  GenerationResult,
  SignSpeakModel,
  TimedSegment,
  TranslationResult,
} from './types';

const API_ORIGIN = 'https://api.sign-speak.com';
const BASE_URL = `${API_ORIGIN}/v1`;

function getApiKey(): string {
  const key = process.env.SIGN_SPEAK_API_KEY?.trim();
  if (!key) {
    throw new Error('SIGN_SPEAK_API_KEY is not configured on the server.');
  }
  return key;
}

export function isSignSpeakConfigured(): boolean {
  return Boolean(process.env.SIGN_SPEAK_API_KEY?.trim());
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    Authorization: `Bearer ${getApiKey()}`,
    ...extra,
  };
}

function normalizeJobStatus(raw: unknown): 'queued' | 'in_progress' | 'completed' | 'failed' {
  const s = String(raw ?? '').toLowerCase();
  if (['completed', 'succeeded', 'ready', 'done'].includes(s)) return 'completed';
  if (['failed', 'rejected', 'error', 'cancelled', 'canceled'].includes(s)) return 'failed';
  if (['in_progress', 'processing', 'running'].includes(s)) return 'in_progress';
  return 'queued';
}

function extractErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  if (typeof obj.message === 'string' && obj.message.trim()) return obj.message;
  if (typeof obj.error === 'string' && obj.error.trim()) return obj.error;
  if (obj.error && typeof obj.error === 'object') {
    const nested = obj.error as Record<string, unknown>;
    if (typeof nested.message === 'string' && nested.message.trim()) return nested.message;
    if (typeof nested.code === 'string' && nested.code.trim()) return nested.code;
  }
  return null;
}

function normalizeGeneration(raw: Record<string, unknown>): GenerationResult {
  const output = (raw.output && typeof raw.output === 'object'
    ? raw.output
    : {}) as Record<string, unknown>;

  const videoUrlCandidates = [
    output.url,
    output.download_url,
    output.file_url,
    raw.download_url,
    raw.url,
  ].filter(
    (u): u is string =>
      typeof u === 'string' &&
      /^https?:\/\//i.test(u) &&
      !u.includes('/v1/sign/generations/')
  );

  const durationRaw = output.duration_sec ?? (raw.usage as Record<string, unknown> | undefined)?.input_seconds;

  return {
    id: String(raw.id ?? ''),
    model: String(raw.model ?? 'slg.3.md'),
    avatar: String(raw.avatar ?? 'default-female'),
    status: normalizeJobStatus(raw.status),
    videoUrl: videoUrlCandidates[0] ?? null,
    fileId: typeof output.file_id === 'string' ? output.file_id : null,
    durationSec: typeof durationRaw === 'number' ? durationRaw : null,
    size: typeof raw.size === 'string' ? raw.size : null,
    error: extractErrorMessage(raw.error ?? raw),
  };
}

function normalizeTranslation(raw: Record<string, unknown>): TranslationResult {
  const rawSegments = Array.isArray(raw.segments) ? raw.segments : [];
  const segments: TimedSegment[] = rawSegments.map((seg, idx) => {
    const s = (seg && typeof seg === 'object' ? seg : {}) as Record<string, unknown>;
    return {
      id: typeof s.id === 'string' ? s.id : `seg_${idx}`,
      start: typeof s.start === 'number' ? s.start : 0,
      end: typeof s.end === 'number' ? s.end : 0,
      text: typeof s.text === 'string' ? s.text : '',
    };
  });

  const usage = (raw.usage && typeof raw.usage === 'object'
    ? raw.usage
    : {}) as Record<string, unknown>;

  return {
    id: String(raw.id ?? ''),
    model: (String(raw.model ?? 'iris.5.glance') as SignSpeakModel),
    status: normalizeJobStatus(raw.status),
    text: typeof raw.text === 'string' ? raw.text : null,
    confidence: typeof raw.confidence === 'number' ? raw.confidence : null,
    language: typeof raw.language === 'string' ? raw.language : null,
    signLanguage: typeof raw.sign_language === 'string' ? raw.sign_language : null,
    segments,
    inputSeconds: typeof usage.input_seconds === 'number' ? usage.input_seconds : null,
    error: extractErrorMessage(raw.error ?? raw),
  };
}

async function parseErrorResponse(res: Response, label: string): Promise<Error> {
  let message = `${label} failed with HTTP ${res.status}`;
  try {
    const json = await res.json();
    const extracted = extractErrorMessage(json);
    if (extracted) message = `${label}: ${extracted}`;
  } catch {
    const text = await res.text().catch(() => '');
    if (text) message = `${label} (${res.status}): ${text.slice(0, 200)}`;
  }
  return new Error(message);
}

export function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'api.sign-speak.com' ||
      host.endsWith('.sign-speak.com') ||
      host.endsWith('.amazonaws.com')
    );
  } catch {
    return false;
  }
}

export async function createGeneration(params: {
  text: string;
  avatar?: AvatarOption;
  background?: 'original' | 'solid';
  backgroundColor?: string;
}): Promise<GenerationResult> {
  const payload: Record<string, unknown> = {
    model: 'slg.3.md',
    input: { text: params.text },
  };
  if (params.avatar) payload.avatar = params.avatar;
  if (params.background) payload.background = params.background;
  if (params.backgroundColor) payload.background_color = params.backgroundColor;

  const res = await fetch(`${BASE_URL}/sign/generations`, {
    method: 'POST',
    headers: authHeaders({
      'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID(),
    }),
    body: JSON.stringify(payload),
    cache: 'no-store',
  });

  if (!res.ok && res.status !== 202) {
    throw await parseErrorResponse(res, 'Sign generation');
  }
  const data = (await res.json()) as Record<string, unknown>;
  return normalizeGeneration(data);
}

export async function getGeneration(id: string): Promise<GenerationResult> {
  const res = await fetch(`${BASE_URL}/sign/generations/${encodeURIComponent(id)}`, {
    headers: authHeaders(),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, 'Fetch generation');
  }
  const data = (await res.json()) as Record<string, unknown>;
  return normalizeGeneration(data);
}

export async function uploadVideoBuffer(
  arrBuf: ArrayBuffer,
  filename = 'signmirror-input.mp4',
  contentType = 'video/mp4',
  maxBytes = 25 * 1024 * 1024
): Promise<{ fileId: string; status: string; bytes: number }> {
  if (arrBuf.byteLength === 0) {
    throw new Error('Uploaded video file is empty.');
  }
  if (arrBuf.byteLength > maxBytes) {
    throw new Error(`Video exceeds ${Math.round(maxBytes / (1024 * 1024))} MB upload limit.`);
  }

  // IMPORTANT: Sign-Speak requires `purpose` BEFORE `file` in multipart form data.
  const form = new FormData();
  form.append('purpose', 'input');
  form.append('file', new Blob([arrBuf], { type: contentType || 'video/mp4' }), filename);

  const upRes = await fetch(`${BASE_URL}/files`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
    cache: 'no-store',
  });
  if (!upRes.ok && upRes.status !== 202) {
    throw await parseErrorResponse(upRes, 'File upload');
  }
  const data = (await upRes.json()) as Record<string, unknown>;
  return {
    fileId: String(data.id ?? data.file_id ?? ''),
    status: String(data.status ?? 'processing'),
    bytes: arrBuf.byteLength,
  };
}

export async function uploadVideoFromUrl(
  videoUrl: string,
  filename = 'signmirror-input.mp4'
): Promise<{ fileId: string; status: string; bytes: number }> {
  if (!isAllowedMediaUrl(videoUrl)) {
    throw new Error('Video URL host is not in the permitted Sign-Speak/S3 allowlist.');
  }

  const videoRes = await fetch(videoUrl, {
    headers: videoUrl.startsWith(API_ORIGIN) ? authHeaders() : {},
    cache: 'no-store',
  });
  if (!videoRes.ok) {
    throw new Error(`Failed to fetch generated ASL video (HTTP ${videoRes.status}).`);
  }

  const arrBuf = await videoRes.arrayBuffer();
  return uploadVideoBuffer(arrBuf, filename, 'video/mp4', 35 * 1024 * 1024);
}

export async function getFileStatus(id: string): Promise<{
  id: string;
  status: 'queued' | 'in_progress' | 'completed' | 'failed';
  rawStatus: string;
  durationSec: number | null;
  error: string | null;
}> {
  const res = await fetch(`${BASE_URL}/files/${encodeURIComponent(id)}`, {
    headers: authHeaders(),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, 'Check file status');
  }
  const data = (await res.json()) as Record<string, unknown>;
  const rawStatus = String(data.status ?? 'unknown');
  return {
    id: String(data.id ?? id),
    status: normalizeJobStatus(rawStatus),
    rawStatus,
    durationSec: typeof data.duration_sec === 'number' ? data.duration_sec : null,
    error: extractErrorMessage(data.error ?? data),
  };
}

export async function createTranslation(params: {
  fileId: string;
  model: SignSpeakModel;
}): Promise<TranslationResult> {
  const res = await fetch(`${BASE_URL}/sign/translations`, {
    method: 'POST',
    headers: authHeaders({
      'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID(),
    }),
    body: JSON.stringify({
      model: params.model,
      input: { file_id: params.fileId },
    }),
    cache: 'no-store',
  });

  if (!res.ok && res.status !== 202) {
    throw await parseErrorResponse(res, `IRIS 5 translation (${params.model})`);
  }
  const data = (await res.json()) as Record<string, unknown>;
  return normalizeTranslation(data);
}

export async function getTranslation(id: string): Promise<TranslationResult> {
  const res = await fetch(`${BASE_URL}/sign/translations/${encodeURIComponent(id)}`, {
    headers: authHeaders(),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw await parseErrorResponse(res, 'Fetch translation');
  }
  const data = (await res.json()) as Record<string, unknown>;
  return normalizeTranslation(data);
}
