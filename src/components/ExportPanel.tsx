'use client';

import { useState } from 'react';
import { Check, Code2, Download, FileJson, Printer } from 'lucide-react';
import { StageSection } from './StageSection';
import { VERDICT_META } from './verdict';
import type { IterationEntry, Verdict } from '@/lib/types';

/** Badge ink meets WCAG AA on white, and the glyph always matches the verdict. */
const BADGE_STYLE: Record<Verdict, { color: string; glyph: string }> = {
  verified: { color: '#047857', glyph: '&#10003;' },
  needs_review: { color: '#B45309', glyph: '!' },
  failed: { color: '#DC2626', glyph: '&#10007;' },
};

const secondaryButton =
  'inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-[13px] font-semibold text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50';

interface ExportPanelProps {
  current: IterationEntry;
  history: IterationEntry[];
  refereeLabel: string;
}

export function ExportPanel({ current, history, refereeLabel }: ExportPanelProps) {
  const [mode, setMode] = useState<'compact' | 'detailed'>('compact');
  const [copiedBadge, setCopiedBadge] = useState<'html' | 'md' | null>(null);
  const [copyBlocked, setCopyBlocked] = useState(false);

  const badgeLabel =
    current.report.verdict === 'verified'
      ? `SignMirror Verified · ${current.report.fidelityScore}/100`
      : current.report.verdict === 'needs_review'
        ? `SignMirror Review · ${current.report.fidelityScore}/100`
        : `SignMirror Flagged · ${current.report.fidelityScore}/100`;

  const { color: badgeColor, glyph: badgeGlyph } = BADGE_STYLE[current.report.verdict];
  const BadgeIcon = VERDICT_META[current.report.verdict].Icon;

  const htmlSnippet = `<span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;border:1px solid ${badgeColor};color:${badgeColor};font:600 12px/1 system-ui,sans-serif;">${badgeGlyph} ${badgeLabel} (${current.report.primaryModel})</span>`;
  const mdSnippet = `[![${badgeLabel}](https://img.shields.io/badge/SignMirror-${current.report.fidelityScore}%2F100-${badgeColor.slice(1)})](#)`;

  const handleCopy = async (kind: 'html' | 'md', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyBlocked(false);
      setCopiedBadge(kind);
      setTimeout(() => setCopiedBadge(null), 1800);
    } catch {
      setCopyBlocked(true);
    }
  };

  const handleDownloadJson = () => {
    const payload = {
      tool: 'SignMirror',
      exportedAt: new Date().toISOString(),
      activeVersion: current.version,
      disclaimer:
        'Automated round-trip QA aid. Does not replace qualified Deaf translators or certified human ASL interpreters.',
      audit: current.report,
      iterations: history.map((item) => ({
        version: item.version,
        sourceText: item.sourceText,
        backTranslation: item.report.backTranslation,
        primaryModel: item.report.primaryModel,
        primaryConfidence: item.report.primaryConfidence,
        crossCheckModel: item.report.crossCheckModel,
        crossCheckTranslation: item.report.crossCheckTranslation,
        fidelityScore: item.report.fidelityScore,
        verdict: item.report.verdict,
        highConfidenceTrap: item.report.highConfidenceTrap,
        isSafeSplit: item.isSafeSplit ?? false,
        pinnedFacts: item.pinnedFacts ?? [],
        aslLexCoverage: item.report.aslLex?.coverageRatio ?? null,
        escalateToHuman: item.report.safeSplit?.escalateToHuman ?? false,
        createdAt: item.createdAt,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `signmirror-audit-v${current.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <StageSection
      id="export"
      title="Export Kit"
      className={mode === 'detailed' ? 'print-card' : 'no-print'}
      aside={
        <div
          role="group"
          aria-label="Export detail level"
          className="no-print inline-flex rounded-lg border border-slate-300 bg-white p-0.5"
        >
          {(['compact', 'detailed'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={mode === option}
              onClick={() => setMode(option)}
              className={`rounded-md px-3 py-1 text-[13px] capitalize transition-colors ${
                mode === option
                  ? 'bg-slate-200 font-semibold text-slate-950'
                  : 'font-medium text-slate-700 hover:bg-slate-100'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="no-print flex flex-wrap items-center gap-2">
          {current.videoUrl ? (
            <a
              href={current.videoUrl}
              download={`signmirror-asl-v${current.version}.mp4`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download MP4
            </a>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-slate-100 px-3.5 text-[13px] font-medium text-slate-600"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Video expired — re-run to download
            </span>
          )}

          <button type="button" onClick={() => handleCopy('html', htmlSnippet)} className={secondaryButton}>
            {copiedBadge === 'html' ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedBadge === 'html' ? 'Copied HTML badge' : 'Copy HTML badge'}
          </button>

          {mode === 'detailed' && (
            <>
              <button type="button" onClick={handleDownloadJson} className={secondaryButton}>
                <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                Export audit JSON
              </button>
              <button type="button" onClick={() => window.print()} className={secondaryButton}>
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print certificate
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5 text-xs text-slate-600">
          Badge preview
          <span
            className="inline-flex items-center gap-1.5 rounded-full border bg-white px-2.5 py-1 text-xs font-semibold"
            style={{ borderColor: badgeColor, color: badgeColor }}
          >
            <BadgeIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {badgeLabel}
          </span>
        </div>
      </div>

      <p role="status" className={copyBlocked ? 'mt-2 text-[13px] text-red-800' : 'sr-only'}>
        {copyBlocked
          ? 'Your browser blocked clipboard access. Allow it for this site, then copy again.'
          : copiedBadge
            ? 'Badge copied to clipboard.'
            : ''}
      </p>

      {mode === 'detailed' && (
        <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
          <div className="no-print">
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <span className="text-[13px] font-medium text-slate-800">Markdown badge</span>
              <button
                type="button"
                onClick={() => handleCopy('md', mdSnippet)}
                className="rounded px-1.5 py-1 text-[13px] font-medium text-slate-700 underline decoration-slate-400 underline-offset-2 hover:text-slate-950 hover:decoration-slate-900"
              >
                {copiedBadge === 'md' ? 'Copied' : 'Copy Markdown'}
              </button>
            </div>
            <pre
              tabIndex={0}
              aria-label="Markdown badge snippet"
              className="lab-scroll overflow-x-auto rounded-lg bg-slate-900 px-3 py-2.5 font-mono text-xs leading-relaxed text-slate-100"
            >
              {mdSnippet}
            </pre>
          </div>

          <dl className="grid gap-x-8 gap-y-3 text-[13px] leading-relaxed @lg:grid-cols-2">
            <div>
              <dt className="font-medium text-slate-600">Models</dt>
              <dd className="font-mono text-xs leading-6 text-slate-900">
                slg.3.md → {current.report.primaryModel}
                {current.report.crossCheckModel ? ` + ${current.report.crossCheckModel}` : ''}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-600">Judge</dt>
              <dd className="text-slate-900">
                {refereeLabel}
                {current.report.aslLex ? `, ${current.report.aslLex.coverageRatio}% ASL-LEX coverage` : ''}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-600">Iterations</dt>
              <dd className="tabular-nums text-slate-900">
                {history.length} recorded, viewing v{current.version} (
                {current.isCachedDemo ? 'real cached run' : 'live API run'})
              </dd>
            </div>
            {current.pinnedFacts && current.pinnedFacts.length > 0 && (
              <div>
                <dt className="font-medium text-slate-600">Pinned facts</dt>
                <dd className="text-slate-900">{current.pinnedFacts.join(' · ')}</dd>
              </div>
            )}
          </dl>
        </div>
      )}
    </StageSection>
  );
}
