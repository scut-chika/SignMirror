'use client';

import { Layers, RefreshCw } from 'lucide-react';
import type { IterationEntry, SafeSplitPlan } from '@/lib/types';

interface FixSuggestionsProps {
  entry: IterationEntry;
  isRunning: boolean;
  onApplyRewrite: (text: string) => void;
  onSafeSplit: (plan: SafeSplitPlan) => void;
}

export function countFixes(entry: IterationEntry) {
  const safeSplit = entry.report.safeSplit?.recommended && !entry.isSafeSplit ? 1 : 0;
  return entry.report.rewrites.length + safeSplit;
}

export function FixSuggestions({ entry, isRunning, onApplyRewrite, onSafeSplit }: FixSuggestionsProps) {
  const { rewrites, safeSplit } = entry.report;
  const plan = safeSplit?.recommended && !entry.isSafeSplit ? safeSplit : null;

  if (!plan && rewrites.length === 0) {
    return <p className="text-[13px] text-slate-700">No rewrites suggested for this version.</p>;
  }

  return (
    <div className="space-y-1">
      {plan && (
        <section
          aria-label="Safe Split Mode recommendation"
          className="rounded-lg bg-slate-100 px-4 py-3.5"
        >
          <div className="flex flex-col gap-3 @lg:flex-row @lg:items-start @lg:justify-between @lg:gap-6">
            <div className="min-w-0">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-950">
                <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                Safe Split Mode, recommended
              </h4>
              <p className="mt-1 max-w-[72ch] text-[13px] leading-relaxed text-slate-700">{plan.reason}</p>
            </div>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => onSafeSplit(plan)}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-500"
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Generate Safe Split &amp; Verify
            </button>
          </div>

          <dl className="mt-3 grid gap-x-6 gap-y-3 border-t border-slate-300 pt-3 text-[13px] @lg:grid-cols-2">
            <div>
              <dt className="mb-1.5 text-xs font-medium text-slate-700">Pinned on screen as exact text</dt>
              <dd className="flex flex-wrap gap-1.5">
                {plan.pinnedFacts.map((fact) => (
                  <span
                    key={fact}
                    className="rounded bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-950"
                  >
                    {fact}
                  </span>
                ))}
              </dd>
            </div>
            <div>
              <dt className="mb-1 text-xs font-medium text-slate-700">Signed by the avatar, no fingerspelling</dt>
              <dd className="font-medium leading-snug text-slate-950">&ldquo;{plan.signableCoreText}&rdquo;</dd>
            </div>
          </dl>
        </section>
      )}

      {rewrites.length > 0 && (
        <ul aria-label="ASL-friendly rewrites" className="divide-y divide-slate-200">
          {rewrites.map((rewrite) => (
            <li
              key={rewrite.id}
              className="flex flex-col gap-3 py-3.5 last:pb-0 @lg:flex-row @lg:items-center @lg:justify-between @lg:gap-6"
            >
              <div className="min-w-0">
                <p className="text-[15px] font-semibold leading-snug text-slate-950">
                  &ldquo;{rewrite.text}&rdquo;
                </p>
                <p className="mt-1 max-w-[75ch] text-[13px] leading-relaxed text-slate-700">
                  <span className="font-semibold text-slate-900">{rewrite.label}.</span> {rewrite.rationale}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">Expected: {rewrite.expectedImpact}</p>
              </div>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => onApplyRewrite(rewrite.text)}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-900 bg-white px-3.5 text-[13px] font-semibold text-slate-950 transition-colors hover:bg-slate-900 hover:text-white disabled:cursor-not-allowed disabled:border-slate-400 disabled:bg-white disabled:text-slate-500"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Apply &amp; Re-Verify
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
