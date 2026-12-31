'use client';

import { useEffect, useState, type SyntheticEvent } from 'react';
import { AlertTriangle, ArrowDown, RefreshCw, UserCheck, VideoOff } from 'lucide-react';
import { VERDICT_META, VerdictIcon } from './verdict';
import type { IterationEntry } from '@/lib/types';

function Meter({
  label,
  value,
  display,
  barClass,
  displayClass,
  gapTo,
}: {
  label: string;
  value: number;
  display: React.ReactNode;
  barClass: string;
  displayClass: string;
  /** Upper end of the hatched span, when confidence outruns fidelity. */
  gapTo?: number;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <span className="pb-0.5 text-[13px] font-medium text-slate-700">{label}</span>
        <span className={`font-bold leading-none tabular-nums ${displayClass}`}>{display}</span>
      </div>
      <div aria-hidden="true" className="relative mt-1.5 h-2 overflow-hidden rounded bg-slate-200">
        {typeof gapTo === 'number' && gapTo > clamped && (
          <span className="gap-hatch absolute inset-y-0 left-0 rounded" style={{ width: `${Math.min(100, gapTo)}%` }} />
        )}
        <span
          className={`absolute inset-y-0 left-0 rounded border-r-2 border-white ${barClass}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

interface HeroInspectionProps {
  entry: IterationEntry;
  history: IterationEntry[];
  onSelectVersion: (version: number) => void;
  caption: string;
  fixCount: number;
  onTimeUpdate: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onVideoEnded: () => void;
  onJump: (sectionId: string) => void;
  onRegenerate: (text: string) => void;
}

export function HeroInspection({
  entry,
  history,
  onSelectVersion,
  caption,
  fixCount,
  onTimeUpdate,
  onVideoEnded,
  onJump,
  onRegenerate,
}: HeroInspectionProps) {
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    setVideoFailed(false);
  }, [entry.videoUrl]);

  const { report } = entry;
  const meta = VERDICT_META[report.verdict];
  const confidence = typeof report.primaryConfidence === 'number' ? report.primaryConfidence * 100 : null;
  const gap = confidence !== null ? Math.round(confidence - report.fidelityScore) : 0;
  const readback = caption || entry.primary.segments[0]?.text || '';
  const passed = report.verdict === 'verified';
  const hasPlayableVideo = Boolean(entry.videoUrl) && !videoFailed;

  return (
    <>
      <div className="grid gap-x-6 gap-y-4 px-4 py-4 @xl:grid-cols-[minmax(0,min(46%,480px))_minmax(0,1fr)] lg:px-6 lg:py-5 print:block print:pt-0">
        {/* ASL video, pinned facts and live caption */}
        <section aria-label="ASL video preview" className="no-print min-w-0">
          <div className="overflow-hidden rounded-lg bg-slate-950">
            <div className="relative aspect-[45/32]">
              {hasPlayableVideo ? (
                <video
                  key={entry.videoUrl}
                  src={entry.videoUrl}
                  controls
                  playsInline
                  preload="metadata"
                  onTimeUpdate={onTimeUpdate}
                  onEnded={onVideoEnded}
                  onError={() => setVideoFailed(true)}
                  className="h-full w-full object-contain"
                >
                  Your browser does not support embedded video playback.
                </video>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-slate-900 px-5 text-center text-xs text-slate-200">
                  <VideoOff className="h-6 w-6 text-slate-400" aria-hidden="true" />
                  <p className="max-w-[34ch] leading-relaxed">
                    Video preview expired or not stored locally — diff, verdict &amp; export report remain intact.
                  </p>
                  <button
                    type="button"
                    onClick={() => onRegenerate(entry.sourceText)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white px-3 text-xs font-semibold text-slate-950 transition-colors hover:bg-slate-200"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Re-generate &amp; Verify
                  </button>
                </div>
              )}

              {hasPlayableVideo && entry.pinnedFacts && entry.pinnedFacts.length > 0 && (
                <ul
                  aria-label="Pinned exact visual facts"
                  className="pointer-events-none absolute left-2 top-2 flex max-w-[46%] flex-col items-start gap-1"
                >
                  {entry.pinnedFacts.map((fact) => (
                    <li
                      key={fact}
                      className="rounded bg-amber-400 px-2 py-0.5 text-xs font-extrabold leading-5 text-slate-950 ring-1 ring-slate-950/30"
                    >
                      {fact}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="flex min-h-10 items-center gap-2 border-t border-slate-700 px-3 py-2 text-[13px] leading-snug text-white">
              <span className="shrink-0 font-medium text-slate-300">IRIS 5 reads</span>
              <span className="min-w-0 font-medium">
                {readback ? <>&ldquo;{readback}&rdquo;</> : 'No signed text detected'}
              </span>
            </p>
          </div>
          <p className="mt-1.5 truncate text-xs text-slate-600">
            {entry.sourceKind === 'uploaded' ? (
              <>
                Uploaded video · {entry.uploadedFileName || 'local clip'}
                {entry.durationSec ? <span className="tabular-nums"> · {entry.durationSec.toFixed(1)}s</span> : null}
              </>
            ) : (
              <>
                <span className="font-mono">slg.3.md</span> · {entry.avatar === 'default-male' ? 'Male' : 'Female'}{' '}
                avatar · MP4
                {entry.durationSec ? <span className="tabular-nums"> · {entry.durationSec.toFixed(1)}s</span> : null}
              </>
            )}
          </p>
        </section>

        {/* Verdict, fidelity and confidence */}
        <section aria-label="Quality assurance verdict" className="print-card flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
            <h2 className={`flex items-center gap-2 text-lg font-bold leading-6 tracking-tight ${meta.text}`}>
              <VerdictIcon verdict={report.verdict} className="h-5 w-5" />
              {meta.headline}
            </h2>
            <div className="flex items-center gap-2 text-[13px] text-slate-600">
              {history.length > 1 ? (
                <div role="group" aria-label="Compare versions" className="no-print flex gap-1">
                  {history.map((item) => {
                    const active = item.version === entry.version;
                    return (
                      <button
                        key={item.version}
                        type="button"
                        aria-pressed={active}
                        aria-label={`v${item.version}, ${VERDICT_META[item.report.verdict].short}, ${item.report.fidelityScore} out of 100`}
                        onClick={() => onSelectVersion(item.version)}
                        className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 tabular-nums transition-colors ${
                          active
                            ? 'border-slate-900 bg-white font-semibold text-slate-950'
                            : 'border-slate-300 bg-white font-medium text-slate-700 hover:border-slate-500'
                        }`}
                      >
                        <VerdictIcon verdict={item.report.verdict} className="h-3.5 w-3.5" />v{item.version}
                      </button>
                    );
                  })}
                </div>
              ) : null}
              <span className={history.length > 1 ? 'hidden print:inline' : 'font-semibold text-slate-900'}>
                v{entry.version}
              </span>
              <span>
                {entry.sourceKind === 'uploaded'
                  ? 'Uploaded audit'
                  : entry.isCachedDemo
                    ? 'Benchmark example'
                    : 'Live run'}
              </span>
            </div>
          </div>

          <div className="mt-3 space-y-3">
            <Meter
              label="Round-trip fidelity"
              value={report.fidelityScore}
              display={
                <>
                  {report.fidelityScore}
                  <span className="text-sm font-medium text-slate-600">/100</span>
                </>
              }
              displayClass={`text-[32px] ${meta.text}`}
              barClass={meta.bar}
              gapTo={report.highConfidenceTrap && confidence !== null ? confidence : undefined}
            />
            <Meter
              label="IRIS 5 confidence"
              value={confidence ?? 0}
              display={confidence !== null ? `${confidence.toFixed(1)}%` : 'N/A'}
              displayClass="text-xl text-slate-900"
              barClass="bg-slate-700"
            />
          </div>

          <p className="mt-3 text-[13px] leading-relaxed text-slate-700">{report.summary}</p>

          {report.highConfidenceTrap && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-[13px] leading-relaxed text-red-950"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <p>
                <strong className="font-semibold">High-Confidence Trap Detected.</strong> IRIS 5 was{' '}
                <span className="font-semibold tabular-nums">{(confidence ?? 0).toFixed(1)}% confident</span> while
                the meaning changed
                {gap > 0 ? (
                  <>
                    , <span className="tabular-nums">{gap}</span> points above fidelity
                  </>
                ) : null}
                . Confidence alone would have published a misleading video.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => onJump(passed || fixCount === 0 ? 'export' : 'fixes')}
            className="no-print mt-3 inline-flex h-9 items-center gap-2 self-start rounded-lg bg-slate-900 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-slate-700"
          >
            {passed || fixCount === 0
              ? 'Go to Export Kit'
              : `See ${fixCount} suggested ${fixCount === 1 ? 'fix' : 'fixes'}`}
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>
      </div>

      {report.safeSplit?.escalateToHuman && (
        <section
          role="alert"
          aria-label="Human interpreter escalation recommended"
          className="print-card flex items-start gap-3 border-t border-red-300 bg-red-50 px-4 py-3 text-[13px] leading-relaxed text-red-950 lg:px-6"
        >
          <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
          <p className="max-w-[110ch]">
            <strong className="block text-sm font-semibold">Escalate to Certified Human ASL Interpreter</strong>
            This notice carries high-stakes safety, allergy, medical, or legal meaning that AI signing cannot
            guarantee. Keep the exact text pinned on screen and have a qualified Deaf translator or certified ASL
            interpreter review the final video before release.
          </p>
        </section>
      )}
    </>
  );
}
