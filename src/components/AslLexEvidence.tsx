'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import type { AslLexAnalysis, AslLexStatus, AslLexTokenEvidence } from '@/lib/types';

const STATUS: Record<AslLexStatus, { label: string; Icon: LucideIcon; icon: string; ink: string }> = {
  in_lexicon: { label: 'Look-alike risk', Icon: Info, icon: 'text-slate-600', ink: 'text-slate-700' },
  missing: { label: 'Not in lexicon', Icon: XCircle, icon: 'text-red-600', ink: 'text-red-800' },
  fingerspelling_hazard: {
    label: 'Fingerspelling hazard',
    Icon: AlertTriangle,
    icon: 'text-amber-600',
    ink: 'text-amber-800',
  },
  empirical_hazard: { label: 'Known hazard', Icon: XCircle, icon: 'text-red-600', ink: 'text-red-800' },
};

const metric = (value: number | undefined) => (typeof value === 'number' ? value : 'n/a');

const needsRow = (token: AslLexTokenEvidence) =>
  token.status !== 'in_lexicon' || Boolean(token.note) || Boolean(token.suggestedAlternatives?.length);

function Coverage({ ratio }: { ratio: number }) {
  const [Icon, ink] =
    ratio >= 85
      ? [CheckCircle2, 'text-emerald-800']
      : ratio >= 65
        ? [AlertTriangle, 'text-amber-800']
        : [XCircle, 'text-red-700'];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-semibold tabular-nums ${ink}`}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      {ratio}% lexicon coverage
    </span>
  );
}

export function AslLexEvidence({ analysis }: { analysis: AslLexAnalysis }) {
  const flagged = analysis.tokens.filter(needsRow);
  const clear = analysis.tokens.filter((token) => !needsRow(token));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Coverage ratio={analysis.coverageRatio} />
        <p className="text-xs text-slate-600">
          Source: {analysis.lexiconAttribution} ({analysis.lexiconLicense}),{' '}
          <span className="tabular-nums">{analysis.lexiconSize.toLocaleString('en-US')}</span> signs
        </p>
      </div>

      {flagged.length > 0 && (
        <ul className="divide-y divide-slate-200 border-y border-slate-200">
          {flagged.map((token, idx) => {
            const { label, Icon, icon, ink } = STATUS[token.status];
            return (
              <li
                key={`${token.word}_${idx}`}
                className="grid gap-x-4 gap-y-0.5 py-2 text-[13px] leading-relaxed sm:grid-cols-[11.5rem_minmax(0,1fr)]"
              >
                <div className="flex items-start gap-2">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${icon}`} aria-hidden="true" />
                  <span className="min-w-0">
                    <strong className="block font-semibold text-slate-950">{token.word}</strong>
                    <span className={`block text-xs font-medium ${ink}`}>{label}</span>
                  </span>
                </div>
                <p className="max-w-[75ch] text-slate-700 max-sm:pl-6">
                  {token.note}
                  {token.suggestedAlternatives && token.suggestedAlternatives.length > 0 && (
                    <>
                      {' '}
                      <span className="font-semibold text-slate-950">
                        Prefer: {token.suggestedAlternatives.join(' / ')}.
                      </span>
                    </>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {clear.length > 0 && (
        <div className="text-[13px]">
          <p className="mb-1.5 flex items-center gap-2 font-medium text-slate-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Found in lexicon
          </p>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 pl-6">
            {clear.map((token, idx) => (
              <li key={`${token.word}_${idx}`} className="whitespace-nowrap">
                <span className="font-semibold text-slate-900">{token.word}</span>{' '}
                <span className="tabular-nums text-slate-600">
                  F {metric(token.frequency)} · I {metric(token.iconicity)} · ND{' '}
                  {metric(token.neighborhoodDensity)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 pl-6 text-xs text-slate-600">
            F: sign frequency. I: iconicity. ND: neighborhood density, the number of similar-looking signs.
          </p>
        </div>
      )}
    </div>
  );
}
