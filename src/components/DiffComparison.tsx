'use client';

import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { AuditReport, DiffTokenKind, WordDiffToken } from '@/lib/types';

interface DiffCell {
  kind: DiffTokenKind;
  source: string;
  target: string;
}

/** Merge runs of omitted or added words so each drift reads as one change. */
function toCells(tokens: WordDiffToken[]): DiffCell[] {
  const cells: DiffCell[] = [];
  for (const token of tokens) {
    const prev = cells[cells.length - 1];
    const source = token.source ?? '';
    const target = token.target ?? '';
    if (prev && prev.kind === token.kind && (token.kind === 'missing' || token.kind === 'added')) {
      prev.source = `${prev.source} ${source}`.trim();
      prev.target = `${prev.target} ${target}`.trim();
    } else {
      cells.push({ kind: token.kind, source, target });
    }
  }
  return cells;
}

const CHANGE: Record<Exclude<DiffTokenKind, 'match'>, { label: string; box: string; ink: string }> = {
  substituted: { label: 'Shifted', box: 'bg-red-50 ring-red-300', ink: 'text-red-800' },
  missing: { label: 'Omitted', box: 'bg-amber-50 ring-amber-300', ink: 'text-amber-900' },
  added: { label: 'Added', box: 'bg-sky-50 ring-sky-300', ink: 'text-sky-900' },
};

function describeChange(cell: DiffCell) {
  if (cell.kind === 'substituted') return `"${cell.source}" shifted to "${cell.target}"`;
  if (cell.kind === 'missing') return `"${cell.source}" was omitted`;
  return `"${cell.target}" was added`;
}

function AgreementLabel({ value }: { value: number }) {
  const [Icon, ink, text] =
    value >= 85
      ? [CheckCircle2, 'text-emerald-800', 'Models agree']
      : value >= 65
        ? [AlertTriangle, 'text-amber-800', 'Partial agreement']
        : [XCircle, 'text-red-700', 'Models disagree'];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold tabular-nums ${ink}`}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      {text}, {value}%
    </span>
  );
}

export function DiffComparison({ report }: { report: AuditReport }) {
  const cells = toCells(report.diffTokens);
  const changes = cells.filter((cell) => cell.kind !== 'match');

  return (
    <div>
      {/* Reading-order version for assistive tech; the aligned view below is visual only. */}
      <div className="sr-only">
        <p>Original English: {report.sourceText}</p>
        <p>Blind back-translation: {report.backTranslation || 'No text returned.'}</p>
        <p>
          {changes.length === 0
            ? 'No word-level changes.'
            : `Changes: ${changes.map(describeChange).join('; ')}.`}
        </p>
      </div>

      <div aria-hidden="true" className="flex gap-4">
        <div className="hidden w-[7.5rem] shrink-0 pt-1 text-xs leading-6 text-slate-600 sm:block">
          <div className="font-medium text-slate-800">Original English</div>
          <div>IRIS 5 read back</div>
        </div>
        <div className="flex min-w-0 flex-1 flex-wrap items-start gap-y-2.5">
          {cells.map((cell, idx) => {
            if (cell.kind === 'match') {
              return (
                <span key={idx} className="flex flex-col px-[2.5px] pt-1 text-[15px] leading-6">
                  <span className="font-medium text-slate-900">{cell.source}</span>
                  <span className="text-slate-600">{cell.target}</span>
                </span>
              );
            }
            const change = CHANGE[cell.kind];
            return (
              <span
                key={idx}
                className={`mx-1 flex flex-col rounded-md px-2 pb-1 pt-1 text-[15px] leading-6 ring-1 ring-inset ${change.box}`}
              >
                <span
                  className={`font-semibold ${
                    cell.kind === 'missing' ? `line-through decoration-1 ${change.ink}` : 'text-slate-950'
                  }`}
                >
                  {cell.source || '–'}
                </span>
                <span className={`font-semibold ${change.ink}`}>{cell.target || '–'}</span>
                <span className={`text-xs font-medium leading-4 ${change.ink}`}>{change.label}</span>
              </span>
            );
          })}
        </div>
      </div>

      {report.crossCheckModel && report.crossCheckTranslation ? (
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-slate-200 pt-3 text-[13px] leading-relaxed text-slate-700">
          <p className="min-w-0">
            <strong className="font-semibold text-slate-900">Cross-check</strong>{' '}
            <span className="font-mono text-xs">{report.crossCheckModel}</span> read: &ldquo;
            {report.crossCheckTranslation}&rdquo;
            {typeof report.crossCheckConfidence === 'number' && (
              <span className="tabular-nums"> ({(report.crossCheckConfidence * 100).toFixed(1)}% conf)</span>
            )}
          </p>
          <AgreementLabel value={report.crossModelAgreement ?? 0} />
        </div>
      ) : null}
    </div>
  );
}
