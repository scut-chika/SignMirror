'use client';

import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  Play,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { AslLexEvidence } from './AslLexEvidence';
import { DiffComparison } from './DiffComparison';
import { ExportPanel } from './ExportPanel';
import { FixSuggestions, countFixes } from './FixSuggestions';
import { HeroInspection } from './HeroInspection';
import { StageSection } from './StageSection';
import { VERDICT_META, VerdictIcon } from './verdict';
import type {
  AuditMode,
  IterationEntry,
  PipelineStage,
  RiskFinding,
  RiskSeverity,
  SafeSplitPlan,
  ShowcasePreset,
} from '@/lib/types';

const RUNNING_LABEL: Partial<Record<PipelineStage, string>> = {
  generating: 'Generating ASL video',
  staging: 'Staging video',
  translating: 'Back-translating',
  evaluating: 'Auditing meaning',
};

const UPLOAD_RUNNING_LABEL: Partial<Record<PipelineStage, string>> = {
  generating: 'Uploading video',
  staging: 'Staging video',
  translating: 'Back-translating',
  evaluating: 'Auditing meaning',
};

const SEVERITY: Record<RiskSeverity, { label: string; Icon: LucideIcon; icon: string; ink: string }> = {
  critical: { label: 'Critical', Icon: XCircle, icon: 'text-red-600', ink: 'text-red-800' },
  warning: { label: 'Warning', Icon: AlertTriangle, icon: 'text-amber-600', ink: 'text-amber-800' },
  info: { label: 'Info', Icon: Info, icon: 'text-slate-600', ink: 'text-slate-700' },
};

function FindingList({ findings }: { findings: RiskFinding[] }) {
  return (
    <ul aria-label="Risk findings" className="divide-y divide-slate-200 border-t border-slate-200">
      {findings.map((finding) => {
        const { label, Icon, icon, ink } = SEVERITY[finding.severity];
        return (
          <li key={finding.id} className="flex items-start gap-2.5 py-2.5 text-[13px] leading-relaxed last:pb-0">
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${icon}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <strong className="font-semibold text-slate-950">{finding.title}</strong>
                <span className={`text-xs font-medium ${ink}`}>
                  <span className="sr-only">Severity: </span>
                  {label}
                </span>
              </p>
              <p className="max-w-[80ch] text-slate-700">{finding.detail}</p>
            </div>
            {(finding.sourceSpan || finding.detectedSpan) && (
              <p className="flex max-w-[40%] shrink-0 flex-wrap items-center justify-end gap-1.5 font-mono text-[13px] font-medium text-slate-900 max-sm:hidden">
                <span>{finding.sourceSpan || 'none'}</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span className="sr-only">became</span>
                <span className={ink}>{finding.detectedSpan || 'none'}</span>
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function EmptyStage({
  auditMode,
  isRunning,
  runningLabel,
  elapsedSec,
  presets,
  onSelectPreset,
}: {
  auditMode: AuditMode;
  isRunning: boolean;
  runningLabel: string;
  elapsedSec: number;
  presets: ShowcasePreset[];
  onSelectPreset: (preset: ShowcasePreset) => void;
}) {
  const outcomes =
    auditMode === 'upload'
      ? [
          ['Upload', 'Your local MP4, WebM, or MOV goes straight to Sign-Speak IRIS 5.'],
          ['Drift', 'Blind back-translation is diffed word-by-word against your expected meaning.'],
          ['Fixes', 'Get ASL-LEX 2.0 grounded rewrites or Safe Split visual pins for anything unclear.'],
        ]
      : [
          ['Preflight', 'Instant offline ASL-LEX 2.0 check highlights fragile words as you type.'],
          ['Verdict', 'Round-trip fidelity next to IRIS 5 confidence, exposing overconfident misses.'],
          ['Fixes', 'One-click rewrites and Safe Split pins you can re-verify right away.'],
        ];
  return (
    <section
      aria-label="Inspection stage"
      className="grid items-start gap-x-6 gap-y-4 px-4 py-5 @xl:grid-cols-[minmax(0,min(46%,480px))_minmax(0,1fr)] lg:px-6 lg:py-6"
    >
      <div className="grid aspect-[45/32] place-items-center rounded-lg border border-dashed border-slate-400 bg-slate-50 text-[13px] text-slate-600">
        <span className="flex flex-col items-center gap-2 px-4 text-center">
          {isRunning ? (
            <Loader2 className="h-6 w-6 animate-spin text-slate-900" aria-hidden="true" />
          ) : (
            <Play className="h-6 w-6 text-slate-500" aria-hidden="true" />
          )}
          {isRunning ? (
            <span className="font-medium tabular-nums text-slate-900">
              {runningLabel}, {elapsedSec.toFixed(0)}s
            </span>
          ) : auditMode === 'upload' ? (
            'Your uploaded ASL video previews here'
          ) : (
            'Your ASL video appears here'
          )}
        </span>
      </div>
      <div className="min-w-0">
        <h2 className="text-lg font-bold leading-6 tracking-tight text-slate-950">
          {isRunning
            ? 'Running your round-trip audit'
            : auditMode === 'upload'
              ? 'Audit an existing ASL video'
              : 'Ready to inspect your notice'}
        </h2>
        <p className="mt-1.5 max-w-[60ch] text-sm leading-relaxed text-slate-700">
          {isRunning
            ? 'Results appear here as soon as IRIS 5 finishes translating the clip.'
            : auditMode === 'upload'
              ? 'Attach any recorded ASL video on the left and enter what it should mean. IRIS 5 transcribes it blind so you can verify accuracy before release.'
              : 'Type any English notice on the left for an instant ASL-LEX preflight, then run a live round-trip check against Sign-Speak IRIS 5.'}
        </p>
        <dl className="mt-3 divide-y divide-slate-200 border-t border-slate-200 text-[13px] leading-relaxed">
          {outcomes.map(([term, detail]) => (
            <div key={term} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 py-2">
              <dt className="font-semibold text-slate-950">{term}</dt>
              <dd className="text-slate-700">{detail}</dd>
            </div>
          ))}
        </dl>

        {!isRunning && presets.length > 0 && (
          <div className="mt-4 border-t border-slate-200 pt-3">
            <p className="mb-2 text-xs font-medium text-slate-600">
              Or inspect a real IRIS 5 benchmark:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className="inline-flex h-7 items-center rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 transition-colors hover:border-slate-500 hover:bg-slate-50"
                >
                  {preset.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

interface InspectionStageProps {
  auditMode: AuditMode;
  presets: ShowcasePreset[];
  onSelectPreset: (preset: ShowcasePreset) => void;
  entry: IterationEntry | null;
  history: IterationEntry[];
  sessionId: string | null;
  /** Increments when a live run finishes, to bring the new verdict into view. */
  completedRuns: number;
  stage: PipelineStage;
  isRunning: boolean;
  elapsedSec: number;
  caption: string;
  refereeLabel: string;
  onTimeUpdate: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onVideoEnded: () => void;
  onSelectVersion: (version: number) => void;
  onApplyRewrite: (text: string) => void;
  onRegenerate: (text: string) => void;
  onSafeSplit: (plan: SafeSplitPlan) => void;
}

export function InspectionStage({
  auditMode,
  presets,
  onSelectPreset,
  entry,
  history,
  sessionId,
  completedRuns,
  stage,
  isRunning,
  elapsedSec,
  caption,
  refereeLabel,
  onTimeUpdate,
  onVideoEnded,
  onSelectVersion,
  onApplyRewrite,
  onRegenerate,
  onSafeSplit,
}: InspectionStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  /** Set while a nav jump owns the highlight; released by the next manual scroll. */
  const jumpLockRef = useRef(false);
  const [activeSection, setActiveSection] = useState('diff');
  const [heroHidden, setHeroHidden] = useState(false);

  const hasEntry = entry !== null;

  useEffect(() => {
    const pane = stageRef.current;
    if (!pane || !hasEntry) return;
    let frame = 0;

    const measure = () => {
      frame = 0;
      const nav = navRef.current?.getBoundingClientRect();
      const hero = heroRef.current?.getBoundingClientRect();
      if (!nav || !hero) return;
      setHeroHidden(hero.bottom < nav.top - 160);
      if (jumpLockRef.current) return;

      const scroller = pane.scrollHeight > pane.clientHeight + 1 ? pane : document.documentElement;
      const atEnd =
        scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
      const sections = Array.from(pane.querySelectorAll<HTMLElement>('section[id^="section-"]'));
      const passed = sections.filter((el) => el.getBoundingClientRect().top <= nav.bottom + 48);
      const current = atEnd && scroller === pane ? sections[sections.length - 1] : passed[passed.length - 1];
      setActiveSection((current ?? sections[0])?.id.replace('section-', '') ?? 'diff');
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const release = () => {
      jumpLockRef.current = false;
    };

    pane.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('wheel', release, { passive: true });
    window.addEventListener('touchmove', release, { passive: true });
    window.addEventListener('keydown', release);
    schedule();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      pane.removeEventListener('scroll', schedule);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('wheel', release);
      window.removeEventListener('touchmove', release);
      window.removeEventListener('keydown', release);
    };
  }, [hasEntry]);

  // A different notice starts from its verdict; switching v1/v2 keeps the scroll position for comparison.
  useEffect(() => {
    jumpLockRef.current = false;
    if (stageRef.current) stageRef.current.scrollTop = 0;
  }, [sessionId]);

  useEffect(() => {
    if (completedRuns === 0 || !stageRef.current) return;
    jumpLockRef.current = false;
    stageRef.current.scrollTop = 0;
    if (!window.matchMedia('(min-width: 1024px)').matches) {
      stageRef.current.scrollIntoView({ block: 'start' });
    }
  }, [completedRuns]);

  const jumpTo = useCallback((id: string) => {
    const section = document.getElementById(`section-${id}`);
    if (!section) return;
    jumpLockRef.current = true;
    setActiveSection(id);
    section.scrollIntoView({ block: 'start' });
    document.getElementById(`heading-${id}`)?.focus({ preventScroll: true });
  }, []);

  const runningLabel =
    (auditMode === 'upload' ? UPLOAD_RUNNING_LABEL[stage] : RUNNING_LABEL[stage]) ?? 'Running audit';

  if (!entry) {
    return (
      <div ref={stageRef} className="lab-scroll @container relative min-w-0 bg-white lg:min-h-0 lg:overflow-y-auto">
        <EmptyStage
          auditMode={auditMode}
          isRunning={isRunning}
          runningLabel={runningLabel}
          elapsedSec={elapsedSec}
          presets={presets}
          onSelectPreset={onSelectPreset}
        />
      </div>
    );
  }

  const { report } = entry;
  const verdict = VERDICT_META[report.verdict];
  const fixCount = countFixes(entry);
  // The trap already has its own alert beside the score, so the list covers the remaining risks.
  const findings = report.highConfidenceTrap
    ? report.findings.filter((finding) => finding.id !== 'finding_hc_trap')
    : report.findings;

  const navItems = [
    { id: 'diff', label: 'Diff & Risks', count: findings.length },
    { id: 'fixes', label: 'Fixes', count: fixCount },
    ...(report.aslLex ? [{ id: 'lexicon', label: 'ASL-LEX', count: null }] : []),
    { id: 'export', label: 'Export Kit', count: null },
  ];

  return (
    <div
      ref={stageRef}
      className="lab-scroll print-flow @container relative min-w-0 bg-white lg:min-h-0 lg:overflow-y-auto"
    >
      {/* Certificate heading, print only */}
      <div className="hidden px-4 pb-3 print:block lg:px-6">
        <p className="text-xl font-bold tracking-tight">SignMirror round-trip audit certificate</p>
        <p className="mt-1 text-sm">
          Notice v{entry.version}: &ldquo;{entry.sourceText}&rdquo;
        </p>
        <p className="mt-1 text-xs text-slate-700">
          Evaluated <span suppressHydrationWarning>{report.evaluatedAt.slice(0, 10)}</span> UTC with{' '}
          {report.primaryModel}. Automated QA aid. Does not replace qualified Deaf translators or certified human
          ASL interpreters.
        </p>
      </div>

      <div ref={heroRef}>
        <HeroInspection
          entry={entry}
          history={history}
          onSelectVersion={onSelectVersion}
          caption={caption}
          fixCount={fixCount}
          onTimeUpdate={onTimeUpdate}
          onVideoEnded={onVideoEnded}
          onJump={jumpTo}
          onRegenerate={onRegenerate}
        />
      </div>

      <nav
        ref={navRef}
        aria-label="Inspection sections"
        className="no-print sticky top-0 z-20 flex h-11 items-stretch justify-between gap-4 border-y border-slate-200 bg-white px-2 lg:px-4"
      >
        <ul className="flex min-w-0 items-stretch overflow-x-auto [scrollbar-width:none]">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <li key={item.id} className="flex">
                <a
                  href={`#section-${item.id}`}
                  aria-current={active ? 'true' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    jumpTo(item.id);
                  }}
                  className={`focus-inset relative flex items-center gap-1.5 whitespace-nowrap px-2.5 text-[13px] transition-colors ${
                    active
                      ? 'font-semibold text-slate-950 after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:bg-slate-900'
                      : 'font-medium text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {item.label}
                  {item.count !== null && <span className="tabular-nums text-slate-600">{item.count}</span>}
                </a>
              </li>
            );
          })}
        </ul>

        {isRunning ? (
          <span className="flex shrink-0 items-center gap-2 pr-2 text-[13px] font-medium text-slate-900">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span className="tabular-nums">
              <span className="hidden @2xl:inline">{runningLabel}, </span>
              {elapsedSec.toFixed(0)}s
            </span>
          </span>
        ) : heroHidden ? (
          <span className={`hidden shrink-0 items-center gap-1.5 pr-2 text-[13px] font-semibold @lg:flex ${verdict.text}`}>
            <VerdictIcon verdict={report.verdict} />
            <span className="tabular-nums">
              v{entry.version} {verdict.short}, {report.fidelityScore}/100
            </span>
          </span>
        ) : null}
      </nav>

      <StageSection
        id="diff"
        title="Semantic Diff & Risk Findings"
        className="print-card"
        aside={
          <>
            <span className="font-mono text-xs">{report.primaryModel}</span> · Judge: {refereeLabel}
          </>
        }
      >
        <DiffComparison report={report} />
        <div className="mt-4">
          {findings.length > 0 ? (
            <FindingList findings={findings} />
          ) : (
            !report.highConfidenceTrap && (
              <p className="flex items-start gap-2 border-t border-slate-200 pt-3 text-[13px] leading-relaxed text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                No negation flips, numeric errors, or critical entity drift detected in this round-trip check.
              </p>
            )
          )}
        </div>
      </StageSection>

      <StageSection
        id="fixes"
        title="ASL-Friendly Fixes"
        className="no-print"
        aside={
          report.verdict === 'verified'
            ? 'This version passed. Rewrites are optional.'
            : `Each fix generates a new video and saves it as v${history.length + 1}.`
        }
      >
        <FixSuggestions
          entry={entry}
          isRunning={isRunning}
          onApplyRewrite={onApplyRewrite}
          onSafeSplit={onSafeSplit}
        />
      </StageSection>

      {report.aslLex && (
        <StageSection id="lexicon" title="ASL-LEX 2.0 RAG Evidence" aside={<span className="no-print">Grounds the rewrites above</span>}>
          <AslLexEvidence analysis={report.aslLex} />
        </StageSection>
      )}

      <ExportPanel current={entry} history={history} refereeLabel={refereeLabel} />
    </div>
  );
}
