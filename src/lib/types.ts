export type SignSpeakModel = 'iris.5.glance' | 'iris.5.view' | 'iris.5.gaze';

export type AuditMode = 'generate' | 'upload';

export type AvatarOption = 'default-female' | 'default-male';

export type PipelineStage =
  | 'idle'
  | 'generating'
  | 'staging'
  | 'translating'
  | 'evaluating'
  | 'completed'
  | 'error';

export type Verdict = 'verified' | 'needs_review' | 'failed';

export type RiskCategory =
  | 'negation'
  | 'number_time'
  | 'entity'
  | 'cross_model_conflict'
  | 'omission'
  | 'confidence';

export type RiskSeverity = 'critical' | 'warning' | 'info';

export type DiffTokenKind = 'match' | 'missing' | 'substituted' | 'added';

export interface WordDiffToken {
  kind: DiffTokenKind;
  source?: string;
  target?: string;
}

export interface TimedSegment {
  id: string;
  start: number;
  end: number;
  text: string;
}

export interface TranslationResult {
  id: string;
  model: SignSpeakModel;
  status: 'queued' | 'in_progress' | 'completed' | 'failed';
  text: string | null;
  confidence: number | null;
  language?: string | null;
  signLanguage?: string | null;
  segments: TimedSegment[];
  inputSeconds?: number | null;
  error?: string | null;
}

export interface GenerationResult {
  id: string;
  model: string;
  avatar: string;
  status: 'queued' | 'in_progress' | 'completed' | 'failed';
  videoUrl: string | null;
  fileId: string | null;
  durationSec: number | null;
  size: string | null;
  error: string | null;
}

export interface RiskFinding {
  id: string;
  category: RiskCategory;
  severity: RiskSeverity;
  title: string;
  detail: string;
  sourceSpan?: string;
  detectedSpan?: string;
}

export interface RewriteCandidate {
  id: string;
  label: string;
  text: string;
  rationale: string;
  expectedImpact: string;
}

export type AslLexStatus =
  | 'in_lexicon'
  | 'missing'
  | 'fingerspelling_hazard'
  | 'empirical_hazard';

export interface AslLexTokenEvidence {
  word: string;
  lemma: string;
  status: AslLexStatus;
  frequency?: number;
  iconicity?: number;
  neighborhoodDensity?: number;
  note?: string;
  suggestedAlternatives?: string[];
}

export interface AslLexAnalysis {
  lexiconAttribution: string;
  lexiconLicense: string;
  lexiconSize: number;
  coverageRatio: number; // 0-100 among non-hazard content words
  tokens: AslLexTokenEvidence[];
  missingWords: string[];
  fingerspellingHazards: string[];
  empiricalWarnings: string[];
  suggestedPinnedFacts: string[];
}

export interface SafeSplitPlan {
  recommended: boolean;
  reason: string;
  pinnedFacts: string[];
  signableCoreText: string;
  escalateToHuman: boolean;
}

export interface AuditReport {
  sourceText: string;
  backTranslation: string;
  primaryModel: SignSpeakModel;
  primaryConfidence: number | null;
  crossCheckModel?: SignSpeakModel | null;
  crossCheckTranslation?: string | null;
  crossCheckConfidence?: number | null;
  crossModelAgreement?: number | null;
  fidelityScore: number; // 0-100
  verdict: Verdict;
  highConfidenceTrap: boolean;
  summary: string;
  evaluatorSource: 'gemini' | 'openai' | 'heuristic';
  diffTokens: WordDiffToken[];
  crossModelDiffTokens?: WordDiffToken[];
  findings: RiskFinding[];
  rewrites: RewriteCandidate[];
  aslLex?: AslLexAnalysis;
  safeSplit?: SafeSplitPlan;
  evaluatedAt: string;
}

export interface IterationEntry {
  version: number;
  sourceText: string;
  avatar: AvatarOption;
  videoUrl: string;
  durationSec: number | null;
  primary: TranslationResult;
  crossCheck?: TranslationResult | null;
  report: AuditReport;
  elapsedMs: number;
  isCachedDemo?: boolean;
  sourceKind?: 'generated' | 'uploaded' | 'cached';
  uploadedFileName?: string;
  isSafeSplit?: boolean;
  pinnedFacts?: string[];
  createdAt: string;
}

export interface AuditSession {
  id: string;
  label: string;
  isCustom: boolean;
  presetId: string | null;
  iterations: IterationEntry[];
  activeVersion: number;
  updatedAt: string;
}

export interface CachedIterationSeed {
  sourceText: string;
  videoUrl: string;
  durationSec: number;
  primary: TranslationResult;
  crossCheck?: TranslationResult | null;
  elapsedMs: number;
  note: string;
  isSafeSplit?: boolean;
  pinnedFacts?: string[];
}

export interface ShowcasePreset {
  id: string;
  badge: string;
  category: string;
  title: string;
  description: string;
  sourceText: string;
  avatar: AvatarOption;
  cachedRun?: {
    videoUrl: string;
    durationSec: number;
    primary: TranslationResult;
    elapsedMs: number;
    note: string;
  };
  cachedIterations?: CachedIterationSeed[];
  initialActiveVersion?: number;
}

export interface HealthInfo {
  signSpeakConfigured: boolean;
  llmProvider: 'gemini' | 'openai' | 'heuristic';
  llmProviderLabel?: string;
  aslLexCount?: number;
  supportedModels: SignSpeakModel[];
}
