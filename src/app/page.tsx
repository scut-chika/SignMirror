import { SignMirrorApp } from '@/components/SignMirrorApp';
import { getAslLexCount } from '@/lib/asl-knowledge';
import { getConfiguredLlmLabel, getConfiguredLlmProvider } from '@/lib/evaluator';
import { SHOWCASE_PRESETS } from '@/lib/showcase-cases';
import { isSignSpeakConfigured } from '@/lib/sign-speak';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const initialHealth = {
    signSpeakConfigured: isSignSpeakConfigured(),
    llmProvider: getConfiguredLlmProvider(),
    llmProviderLabel: getConfiguredLlmLabel(),
    aslLexCount: getAslLexCount(),
    supportedModels: ['iris.5.glance', 'iris.5.view', 'iris.5.gaze'] as const,
  };

  return (
    <SignMirrorApp
      presets={SHOWCASE_PRESETS}
      initialHealth={{
        signSpeakConfigured: initialHealth.signSpeakConfigured,
        llmProvider: initialHealth.llmProvider,
        llmProviderLabel: initialHealth.llmProviderLabel,
        aslLexCount: initialHealth.aslLexCount,
        supportedModels: [...initialHealth.supportedModels],
      }}
    />
  );
}
