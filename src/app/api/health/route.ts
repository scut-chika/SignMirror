import { NextResponse } from 'next/server';
import { getAslLexCount } from '@/lib/asl-knowledge';
import { getConfiguredLlmLabel, getConfiguredLlmProvider } from '@/lib/evaluator';
import { isSignSpeakConfigured } from '@/lib/sign-speak';
import type { HealthInfo } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const payload: HealthInfo = {
    signSpeakConfigured: isSignSpeakConfigured(),
    llmProvider: getConfiguredLlmProvider(),
    llmProviderLabel: getConfiguredLlmLabel(),
    aslLexCount: getAslLexCount(),
    supportedModels: ['iris.5.glance', 'iris.5.view', 'iris.5.gaze'],
  };
  return NextResponse.json(payload);
}
