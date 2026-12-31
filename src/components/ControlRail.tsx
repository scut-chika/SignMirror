'use client';

import { useMemo, useRef, useState, type DragEvent, type ReactNode, type RefObject } from 'react';
import { CheckCircle2, Info, Loader2, Play, RotateCcw, Sparkles, Trash2, Upload, X, XCircle } from 'lucide-react';
import { PipelineStepper } from './PipelineStepper';
import { VERDICT_META, VerdictIcon } from './verdict';
import { analyzeAslLex } from '@/lib/asl-knowledge';
import type {
  AuditMode,
  AuditSession,
  AvatarOption,
  IterationEntry,
  PipelineStage,
  SignSpeakModel,
  Verdict,
} from '@/lib/types';

const MODE_OPTIONS: { value: AuditMode; label: string }[] = [
  { value: 'generate', label: 'Generate & Verify' },
  { value: 'upload', label: 'Audit Video' },
];

const MODEL_OPTIONS: { value: SignSpeakModel; label: string; hint: string }[] = [
  { value: 'iris.5.gaze', label: 'iris.5.gaze', hint: 'Max accuracy' },
  { value: 'iris.5.view', label: 'iris.5.view', hint: 'Balanced' },
  { value: 'iris.5.glance', label: 'iris.5.glance', hint: 'Fastest' },
];

const AVATAR_OPTIONS: { value: AvatarOption; label: string }[] = [
  { value: 'default-female', label: 'Female' },
  { value: 'default-male', label: 'Male' },
];

interface SegmentedProps<T extends string> {
  name: string;
  legend: string;
  value: T;
  options: { value: T; label: string; hint?: string }[];
  disabled: boolean;
  onChange: (value: T) => void;
  mono?: boolean;
}

function Segmented<T extends string>({
  name,
  legend,
  value,
  options,
  disabled,
  onChange,
  mono = false,
}: SegmentedProps<T>) {
  return (
    <fieldset disabled={disabled} className="min-w-0 disabled:opacity-60">
      <legend className="mb-1.5 text-[13px] font-medium text-slate-700">{legend}</legend>
      <div
        className="grid rounded-lg border border-slate-300 bg-white p-0.5"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <label
              key={option.value}
              className={`relative flex min-h-8 flex-col items-center justify-center rounded-md px-1.5 py-1 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-slate-900 ${
                disabled ? 'cursor-not-allowed' : 'cursor-pointer'
              } ${checked ? 'bg-slate-200 text-slate-950' : 'text-slate-700 hover:bg-slate-100'}`}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="absolute inset-0 h-full w-full cursor-[inherit] opacity-0"
              />
              <span
                className={`block max-w-full truncate leading-4 ${mono ? 'font-mono text-xs' : 'text-[13px]'} ${
                  checked ? 'font-semibold' : 'font-medium'
                }`}
              >
                {option.label}
              </span>
              {option.hint && (
                <span className="block max-w-full truncate text-xs leading-4 text-slate-600">{option.hint}</span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function LedgerHeading({
  title,
  meta,
  action,
}: {
  title: string;
  meta: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 pb-1.5 pt-3 lg:px-5">
      <h2 className="text-[13px] font-semibold text-slate-900">{title}</h2>
      <span className="flex items-center gap-2.5 text-xs tabular-nums text-slate-600">
        {action}
        <span>{meta}</span>
      </span>
    </div>
  );
}

interface LedgerRowProps {
  active: boolean;
  disabled?: boolean;
  verdict: Verdict;
  score: number;
  text: string;
  lead: ReactNode;
  meta: string;
  onClick: () => void;
}

function LedgerRow({ active, disabled, verdict, score, text, lead, meta, onClick }: LedgerRowProps) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={active}
        disabled={disabled}
        onClick={onClick}
        className={`focus-inset relative grid w-full grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 lg:px-5 ${
          active
            ? 'bg-white before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-slate-900'
            : 'hover:bg-white'
        }`}
      >
        <VerdictIcon verdict={verdict} className="mt-0.5 h-4 w-4" />
        <span className="min-w-0">
          <span className="block truncate text-[13px] leading-5 text-slate-800">
            <span className="font-semibold text-slate-950">{lead}</span> &ldquo;{text}&rdquo;
          </span>
          <span className="block truncate text-xs leading-4 text-slate-600">
            {VERDICT_META[verdict].short} · {meta}
          </span>
        </span>
        <span className="text-[13px] font-semibold leading-5 tabular-nums text-slate-900">
          {score}
          <span className="font-normal text-slate-600">/100</span>
        </span>
      </button>
    </li>
  );
}

interface ControlRailProps {
  auditMode: AuditMode;
  onAuditModeChange: (mode: AuditMode) => void;
  uploadedFile: File | null;
  onUploadedFileChange: (file: File | null) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  sourceText: string;
  onSourceTextChange: (next: string) => void;
  onClear: () => void;
  primaryModel: SignSpeakModel;
  secondaryModel: SignSpeakModel;
  onPrimaryModelChange: (model: SignSpeakModel) => void;
  avatar: AvatarOption;
  onAvatarChange: (avatar: AvatarOption) => void;
  crossCheckEnabled: boolean;
  onCrossCheckChange: (enabled: boolean) => void;
  isRunning: boolean;
  onRun: () => void;
  errorDetail: string | null;
  stage: PipelineStage;
  statusMessage: string;
  elapsedSec: number;
  failedStepIndex: number | null;
  history: IterationEntry[];
  currentVersion: number | null;
  onSelectVersion: (version: number) => void;
  sessions: AuditSession[];
  activeSessionId: string | null;
  onSelectSession: (session: AuditSession) => void;
  onClearHistory: () => void;
}

const tierName = (model: SignSpeakModel) => model.replace('iris.5.', '');

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ControlRail({
  auditMode,
  onAuditModeChange,
  uploadedFile,
  onUploadedFileChange,
  textareaRef,
  sourceText,
  onSourceTextChange,
  onClear,
  primaryModel,
  secondaryModel,
  onPrimaryModelChange,
  avatar,
  onAvatarChange,
  crossCheckEnabled,
  onCrossCheckChange,
  isRunning,
  onRun,
  errorDetail,
  stage,
  statusMessage,
  elapsedSec,
  failedStepIndex,
  history,
  currentVersion,
  onSelectVersion,
  sessions,
  activeSessionId,
  onSelectSession,
  onClearHistory,
}: ControlRailProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isRewriting, setIsRewriting] = useState(false);
  const [rewriteError, setRewriteError] = useState<string | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<{
    previousText: string;
    appliedText: string;
    rationale: string;
    source: 'gemini' | 'heuristic';
  } | null>(null);

  // Free, zero-latency local ASL-LEX 2.0 preflight check as the user types.
  const preflight = useMemo(() => {
    const trimmed = sourceText.trim();
    if (trimmed.length < 3) return null;
    return analyzeAslLex(trimmed);
  }, [sourceText]);

  const flaggedPreflightTokens = useMemo(() => {
    if (!preflight) return [];
    return preflight.tokens.filter((t) => t.status !== 'in_lexicon').slice(0, 4);
  }, [preflight]);

  const canRewrite =
    auditMode === 'generate' &&
    !isRunning &&
    !isRewriting &&
    sourceText.trim().length >= 3 &&
    flaggedPreflightTokens.length > 0;

  const handlePreflightRewrite = async () => {
    const current = sourceText.trim();
    if (!current || isRewriting || isRunning) return;
    setIsRewriting(true);
    setRewriteError(null);
    try {
      const res = await fetch('/api/preflight-rewrite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceText: current }),
      });
      const data = (await res.json()) as {
        rewrittenText?: string;
        rationale?: string;
        source?: 'gemini' | 'heuristic';
        error?: string;
      };
      if (!res.ok || !data.rewrittenText) {
        throw new Error(data.error || 'Could not rewrite notice right now.');
      }
      if (data.rewrittenText.trim().toLowerCase() !== current.toLowerCase()) {
        setUndoSnapshot({
          previousText: sourceText,
          appliedText: data.rewrittenText,
          rationale: data.rationale || 'Simplified using ASL-LEX 2.0 core vocabulary.',
          source: data.source === 'gemini' ? 'gemini' : 'heuristic',
        });
        onSourceTextChange(data.rewrittenText);
      } else {
        setRewriteError(data.rationale || 'Already concise — ready to verify.');
      }
    } catch (err) {
      setRewriteError(err instanceof Error ? err.message : 'Rewrite failed.');
    } finally {
      setIsRewriting(false);
    }
  };

  const showUndoBanner =
    undoSnapshot !== null && sourceText === undoSnapshot.appliedText && !isRunning;

  const canRun =
    !isRunning &&
    sourceText.trim().length >= 3 &&
    (auditMode === 'generate' || uploadedFile !== null);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isRunning) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) onUploadedFileChange(dropped);
  };

  return (
    <aside
      aria-label="Notice controls and audit history"
      className="no-print flex min-w-0 flex-col border-slate-200 bg-slate-50 max-lg:border-b lg:min-h-0 lg:border-r"
    >
      <div className="lab-scroll relative flex-1 lg:min-h-0 lg:overflow-y-auto">
        <section
          aria-label="Notice input and verification settings"
          className="space-y-3 border-b border-slate-200 px-4 pb-4 pt-3 lg:px-5"
        >
          <Segmented
            name="audit-mode"
            legend="Workflow mode"
            value={auditMode}
            options={MODE_OPTIONS}
            disabled={isRunning}
            onChange={(nextMode) => {
              setUndoSnapshot(null);
              setRewriteError(null);
              onAuditModeChange(nextMode);
            }}
          />

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label htmlFor="notice-input" className="text-[13px] font-semibold text-slate-900">
                {auditMode === 'upload' ? 'Expected English meaning' : 'English notice'}
              </label>
              <span className="flex items-center gap-3">
                {sourceText.length > 0 && !isRunning && (
                  <button
                    type="button"
                    onClick={() => {
                      setUndoSnapshot(null);
                      setRewriteError(null);
                      onClear();
                    }}
                    className="-my-1 rounded px-1.5 py-1 text-[13px] font-medium text-slate-700 underline decoration-slate-400 underline-offset-2 hover:text-slate-950 hover:decoration-slate-900"
                  >
                    Clear
                  </button>
                )}
                <span className="text-xs tabular-nums text-slate-600">{sourceText.length}/500</span>
              </span>
            </div>
            <textarea
              ref={textareaRef}
              id="notice-input"
              rows={3}
              maxLength={500}
              value={sourceText}
              onChange={(e) => onSourceTextChange(e.target.value)}
              disabled={isRunning || isRewriting}
              placeholder={
                auditMode === 'upload'
                  ? 'What should this ASL video say in English?'
                  : 'Enter any English notice, instruction, or announcement'
              }
              className="lab-scroll block w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-[15px] leading-6 text-slate-900 transition-colors placeholder:text-slate-500 hover:border-slate-400 focus:border-slate-900 disabled:opacity-60 lg:[@media(max-height:800px)]:h-[68px] lg:[@media(min-height:940px)]:h-32"
            />

            {/* Grammarly-style instant local ASL-LEX preflight (0 API cost) */}
            {preflight && (
              <div
                aria-live="polite"
                className="mt-2 flex flex-wrap items-center gap-1.5 text-xs leading-snug"
              >
                {flaggedPreflightTokens.length === 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span>
                      <strong className="font-semibold">ASL preflight:</strong>{' '}
                      <span className="tabular-nums">{preflight.coverageRatio}%</span> in ASL-LEX 2.0
                    </span>
                  </span>
                ) : (
                  <>
                    <span className="font-medium text-slate-700 tabular-nums">
                      Preflight {preflight.coverageRatio}%:
                    </span>
                    {flaggedPreflightTokens.map((tok, idx) => {
                      const cls =
                        tok.status === 'fingerspelling_hazard'
                          ? 'bg-amber-50 text-amber-900 ring-amber-300'
                          : 'bg-red-50 text-red-900 ring-red-300';
                      const label =
                        tok.status === 'fingerspelling_hazard'
                          ? 'fingerspell'
                          : tok.status === 'empirical_hazard'
                            ? 'drift risk'
                            : 'not in core';
                      return (
                        <span
                          key={`${tok.word}_${idx}`}
                          title={tok.note}
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs ring-1 ${cls}`}
                        >
                          <strong className="font-semibold">{tok.word}</strong>
                          <span className="opacity-80">{label}</span>
                        </span>
                      );
                    })}
                    {preflight.tokens.filter((t) => t.status !== 'in_lexicon').length > 4 && (
                      <span className="text-slate-600">
                        +{preflight.tokens.filter((t) => t.status !== 'in_lexicon').length - 4} more
                      </span>
                    )}
                    {auditMode === 'generate' && (
                      <button
                        type="button"
                        disabled={!canRewrite}
                        onClick={handlePreflightRewrite}
                        className="ml-auto inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 transition-colors hover:border-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isRewriting ? (
                          <Loader2 className="h-3 w-3 animate-spin text-slate-700" aria-hidden="true" />
                        ) : (
                          <Sparkles className="h-3 w-3 text-slate-700" aria-hidden="true" />
                        )}
                        <span>{isRewriting ? 'Rewriting…' : 'Rewrite for ASL'}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {showUndoBanner && undoSnapshot && (
              <div
                aria-live="polite"
                className="mt-1.5 flex items-start justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs leading-snug text-emerald-950"
              >
                <span className="min-w-0">
                  <strong className="font-semibold">
                    {undoSnapshot.source === 'gemini' ? 'Rewritten with Gemini' : 'Rewritten'}:
                  </strong>{' '}
                  {undoSnapshot.rationale}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onSourceTextChange(undoSnapshot.previousText);
                    setUndoSnapshot(null);
                    setRewriteError(null);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-semibold text-emerald-900 underline decoration-emerald-500 underline-offset-2 hover:bg-emerald-100"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Undo
                </button>
              </div>
            )}

            {rewriteError && !showUndoBanner && (
              <p role="status" className="mt-1.5 text-xs text-slate-600">
                {rewriteError}
              </p>
            )}
          </div>

          {auditMode === 'upload' && (
            <div>
              <span className="mb-1.5 block text-[13px] font-semibold text-slate-900">
                ASL video file
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp4,.webm,.mov,.m4v,video/mp4,video/webm,video/quicktime"
                disabled={isRunning || isRewriting}
                onChange={(e) => onUploadedFileChange(e.target.files?.[0] ?? null)}
                className="sr-only"
                aria-label="Choose an ASL video file"
              />
              {uploadedFile ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-[13px]">
                  <span className="min-w-0 truncate text-slate-900">
                    <strong className="font-semibold">{uploadedFile.name}</strong>{' '}
                    <span className="text-xs tabular-nums text-slate-600">
                      ({formatFileSize(uploadedFile.size)})
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={isRunning || isRewriting}
                    onClick={() => {
                      onUploadedFileChange(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950 disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </button>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={isRunning ? -1 : 0}
                  onClick={() => !isRunning && fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (!isRunning && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDrop}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-slate-400 bg-white px-3 py-3 text-[13px] transition-colors hover:border-slate-700 hover:bg-slate-50 ${
                    isRunning ? 'cursor-not-allowed opacity-60' : ''
                  }`}
                >
                  <Upload className="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-900">
                      Drop MP4, WebM, or MOV, or click to browse
                    </span>
                    <span className="block text-xs text-slate-600">
                      Max 25 MB. Sent directly to Sign-Speak IRIS 5 for blind back-translation.
                    </span>
                  </span>
                </div>
              )}
            </div>
          )}

          <Segmented
            name="iris-model"
            legend="IRIS 5 model"
            value={primaryModel}
            options={MODEL_OPTIONS}
            disabled={isRunning}
            onChange={onPrimaryModelChange}
            mono
          />

          <div
            className={`grid gap-3 ${
              auditMode === 'generate' ? 'sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : ''
            }`}
          >
            {auditMode === 'generate' && (
              <Segmented
                name="asl-avatar"
                legend="ASL avatar"
                value={avatar}
                options={AVATAR_OPTIONS}
                disabled={isRunning || isRewriting}
                onChange={onAvatarChange}
              />
            )}

            <div className="min-w-0">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-700" id="cross-check-label">
                Dual-Model Cross-Check
              </span>
              <label
                className={`flex h-[38px] items-center gap-2.5 rounded-lg border border-slate-300 bg-white px-2.5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-slate-900 ${
                  isRunning ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:border-slate-400'
                }`}
              >
                <span className="relative inline-flex h-[18px] w-8 shrink-0">
                  <input
                    type="checkbox"
                    role="switch"
                    aria-labelledby="cross-check-label"
                    aria-describedby="cross-check-detail"
                    checked={crossCheckEnabled}
                    disabled={isRunning || isRewriting}
                    onChange={(e) => onCrossCheckChange(e.target.checked)}
                    className="peer absolute inset-0 h-full w-full cursor-[inherit] opacity-0"
                  />
                  <span
                    aria-hidden="true"
                    className="h-full w-full rounded-full bg-slate-500 transition-colors peer-checked:bg-slate-900"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-transform peer-checked:translate-x-3.5"
                  />
                </span>
                <span
                  id="cross-check-detail"
                  className="min-w-0 truncate text-[13px] text-slate-700"
                  title={`Runs ${primaryModel} and ${secondaryModel} in parallel to catch model disagreement`}
                >
                  <span className="font-semibold text-slate-900">{crossCheckEnabled ? 'On' : 'Off'}</span>
                  {crossCheckEnabled ? ', with ' : ', adds '}
                  <span className="font-mono text-xs">{tierName(secondaryModel)}</span>
                </span>
              </label>
            </div>
          </div>

          <button
            type="button"
            disabled={!canRun}
            onClick={onRun}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-[15px] font-semibold text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-500"
          >
            {isRunning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {auditMode === 'upload' ? 'Auditing uploaded video…' : 'Running round-trip audit…'}
              </>
            ) : auditMode === 'upload' ? (
              <>
                <Upload className="h-4 w-4" aria-hidden="true" />
                Audit Uploaded Video
              </>
            ) : (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                Run Live Verification
              </>
            )}
          </button>

          {errorDetail && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-[13px] leading-snug text-red-900"
            >
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span className="min-w-0 break-words">
                <strong className="font-semibold">Error:</strong> {errorDetail}
              </span>
            </div>
          )}

          <PipelineStepper
            mode={auditMode}
            stage={stage}
            statusMessage={statusMessage}
            elapsedSec={elapsedSec}
            failedStepIndex={failedStepIndex}
            translateDetail={
              crossCheckEnabled ? `${tierName(primaryModel)} + ${tierName(secondaryModel)}` : 'IRIS 5'
            }
          />
        </section>

        {history.length > 1 && (
          <section aria-label="Current notice rewrite iterations" className="border-b border-slate-200 pb-1">
            <LedgerHeading title="Current Notice Iterations" meta={`${history.length} versions`} />
            <ul className="divide-y divide-slate-200">
              {history.map((item) => (
                <LedgerRow
                  key={item.version}
                  active={item.version === currentVersion}
                  verdict={item.report.verdict}
                  score={item.report.fidelityScore}
                  text={item.sourceText}
                  lead={`v${item.version}`}
                  meta={`${
                    item.sourceKind === 'uploaded'
                      ? 'Uploaded'
                      : item.isCachedDemo
                        ? 'Example'
                        : 'Live run'
                  }${item.isSafeSplit ? ' · Safe Split' : ''}`}
                  onClick={() => onSelectVersion(item.version)}
                />
              ))}
            </ul>
          </section>
        )}

        <section aria-label="Recent audited notices saved in this browser" className="pb-2">
          <LedgerHeading
            title="Recent Audits"
            meta={sessions.length > 0 ? `${sessions.length} saved` : 'Local'}
            action={
              sessions.length > 0 && !isRunning ? (
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Clear all
                </button>
              ) : undefined
            }
          />
          {sessions.length > 0 ? (
            <ul className="divide-y divide-slate-200">
              {sessions.map((session) => {
                const latest = session.iterations[session.iterations.length - 1];
                if (!latest) return null;
                const runs =
                  session.iterations.length > 1
                    ? `${session.iterations.length} runs`
                    : latest.sourceKind === 'uploaded'
                      ? 'Uploaded'
                      : latest.isCachedDemo
                        ? 'Example'
                        : 'Live';
                return (
                  <LedgerRow
                    key={session.id}
                    active={session.id === activeSessionId}
                    disabled={isRunning || isRewriting}
                    verdict={latest.report.verdict}
                    score={latest.report.fidelityScore}
                    text={latest.sourceText}
                    lead={session.isCustom ? 'Custom' : 'Example'}
                    meta={runs}
                    onClick={() => onSelectSession(session)}
                  />
                );
              })}
            </ul>
          ) : (
            <p className="px-4 pb-2 text-[13px] text-slate-600 lg:px-5">
              Saved locally in this browser across reloads.
            </p>
          )}
        </section>
      </div>

      <p className="flex shrink-0 items-start gap-2 border-t border-slate-200 bg-white px-4 py-2.5 text-xs leading-[1.5] text-slate-700 lg:px-5">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
        <span>
          AI signing can still be wrong. SignMirror does{' '}
          <strong className="font-semibold text-slate-900">
            not replace qualified Deaf translators or certified ASL interpreters
          </strong>
          .
        </span>
      </p>
    </aside>
  );
}
