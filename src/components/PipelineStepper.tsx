'use client';

import { CheckCircle2, Circle, Loader2, XCircle } from 'lucide-react';
import type { AuditMode, PipelineStage } from '@/lib/types';

interface StepDef {
  id: Exclude<PipelineStage, 'idle' | 'completed' | 'error'>;
  label: string;
  detail: string;
}

const GENERATE_STEPS: StepDef[] = [
  { id: 'generating', label: 'Generate', detail: 'slg.3.md' },
  { id: 'staging', label: 'Stage', detail: '/v1/files' },
  { id: 'translating', label: 'Back-translate', detail: 'IRIS 5' },
  { id: 'evaluating', label: 'Audit', detail: 'Referee' },
];

const UPLOAD_STEPS: StepDef[] = [
  { id: 'generating', label: 'Upload', detail: 'local file' },
  { id: 'staging', label: 'Stage', detail: '/v1/files' },
  { id: 'translating', label: 'Back-translate', detail: 'IRIS 5' },
  { id: 'evaluating', label: 'Audit', detail: 'Referee' },
];

const ORDER: Record<PipelineStage, number> = {
  idle: -1,
  generating: 0,
  staging: 1,
  translating: 2,
  evaluating: 3,
  completed: 4,
  error: -2,
};

interface PipelineStepperProps {
  mode?: AuditMode;
  stage: PipelineStage;
  statusMessage: string;
  elapsedSec: number;
  failedStepIndex?: number | null;
  /** Short tier names used in step 3, e.g. "gaze + glance". */
  translateDetail: string;
}

export function PipelineStepper({
  mode = 'generate',
  stage,
  statusMessage,
  elapsedSec,
  failedStepIndex = null,
  translateDetail,
}: PipelineStepperProps) {
  const STEPS = mode === 'upload' ? UPLOAD_STEPS : GENERATE_STEPS;
  const activeIdx = ORDER[stage];
  const failedStep = failedStepIndex !== null ? STEPS[failedStepIndex] : undefined;

  return (
    <div role="group" aria-label="Round-trip verification pipeline">
      <ol className="grid grid-cols-[1fr_1fr_1.4fr_0.8fr]">
        {STEPS.map((step, idx) => {
          const isFailed = stage === 'error' && failedStepIndex === idx;
          const isDone =
            stage === 'completed' ||
            activeIdx > idx ||
            (stage === 'error' && failedStepIndex !== null && idx < failedStepIndex);
          const isActive = activeIdx === idx;
          const stateLabel = isFailed
            ? 'failed'
            : isDone
              ? 'done'
              : isActive
                ? 'in progress'
                : 'not started';

          return (
            <li key={step.id} aria-current={isActive ? 'step' : undefined} className="relative min-w-0 pr-2">
              {idx < STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-5 right-1 top-[7.5px] h-px ${isDone ? 'bg-emerald-500' : 'bg-slate-300'}`}
                />
              )}
              {isFailed ? (
                <XCircle className="h-4 w-4 text-red-600" aria-hidden="true" />
              ) : isDone ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              ) : isActive ? (
                <Loader2 className="h-4 w-4 animate-spin text-slate-900" aria-hidden="true" />
              ) : (
                <Circle className="h-4 w-4 text-slate-400" aria-hidden="true" />
              )}
              <span
                className={`mt-1 block truncate text-[13px] leading-4 ${
                  isFailed
                    ? 'font-semibold text-red-800'
                    : isActive
                      ? 'font-semibold text-slate-900'
                      : 'font-medium text-slate-700'
                }`}
              >
                {step.label}
                <span className="sr-only">: {stateLabel}</span>
              </span>
              <span className="block truncate font-mono text-xs leading-4 text-slate-600">
                {step.id === 'translating' ? translateDetail : step.detail}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-2.5 flex items-start justify-between gap-4 text-[13px] leading-[1.45]">
        <p
          role="status"
          aria-live="polite"
          className={stage === 'error' ? 'font-medium text-red-800' : 'text-slate-700'}
        >
          {stage === 'error'
            ? `Stopped at "${failedStep?.label ?? 'Generate'}". Fix the issue and run again.`
            : statusMessage}
        </p>
        <span className="shrink-0 font-medium tabular-nums text-slate-700">
          {stage === 'idle'
            ? mode === 'upload'
              ? '~15–20s'
              : '~20–25s'
            : stage === 'completed'
              ? `Took ${elapsedSec.toFixed(1)}s`
              : `${elapsedSec.toFixed(1)}s`}
        </span>
      </div>
    </div>
  );
}
