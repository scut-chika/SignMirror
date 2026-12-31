'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileText,
  FlaskConical,
  GitCompareArrows,
  Info,
  Layers,
  Plus,
  Radio,
  ShieldCheck,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import type { ShowcasePreset } from '@/lib/types';

const SCENARIO_ICONS: Record<string, LucideIcon> = {
  'pharmacy-trap': GitCompareArrows,
  'airport-gate': Layers,
  'school-allergy': UserCheck,
  'community-water': Radio,
};

interface TopBandProps {
  presets: ShowcasePreset[];
  selectedPresetId: string;
  hasActiveContent: boolean;
  isRunning: boolean;
  showBoundaries: boolean;
  onToggleBoundaries: () => void;
  onSelectCustom: () => void;
  onSelectPreset: (preset: ShowcasePreset) => void;
}

export function TopBand({
  presets,
  selectedPresetId,
  hasActiveContent,
  isRunning,
  showBoundaries,
  onToggleBoundaries,
  onSelectCustom,
  onSelectPreset,
}: TopBandProps) {
  const [examplesOpen, setExamplesOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!examplesOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setExamplesOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExamplesOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [examplesOpen]);

  return (
    <div className="no-print shrink-0">
      <header className="border-b border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 lg:h-12 lg:flex-nowrap lg:px-5 lg:py-0">
          <div className="flex shrink-0 items-center gap-2.5">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white"
              aria-hidden="true"
            >
              <ShieldCheck className="h-4 w-4" />
            </span>
            <span className="text-[15px] font-bold tracking-tight text-slate-900">SignMirror</span>
          </div>

          <span className="hidden h-5 w-px shrink-0 bg-slate-200 lg:block" aria-hidden="true" />

          <h1 className="order-3 basis-full text-[13px] font-medium text-slate-600 lg:order-none lg:min-w-0 lg:basis-auto lg:truncate">
            Verify AI-generated and recorded ASL videos before publishing.
          </h1>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {hasActiveContent && (
              <button
                type="button"
                disabled={isRunning}
                onClick={onSelectCustom}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-[13px] font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span className="max-sm:hidden">New Audit</span>
              </button>
            )}

            <div ref={menuRef} className="relative">
              <button
                type="button"
                disabled={isRunning}
                aria-expanded={examplesOpen}
                aria-haspopup="menu"
                aria-controls="examples-menu"
                onClick={() => setExamplesOpen((v) => !v)}
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  examplesOpen
                    ? 'border-slate-900 bg-slate-100 text-slate-950'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <FlaskConical className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span>Examples</span>
                {examplesOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                )}
              </button>

              {examplesOpen && (
                <div
                  id="examples-menu"
                  role="menu"
                  aria-label="Real IRIS 5 benchmark examples"
                  className="absolute right-0 top-[calc(100%+6px)] z-40 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg"
                >
                  <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2">
                    <p className="text-xs font-semibold text-slate-900">IRIS 5 Benchmark Examples</p>
                    <p className="text-xs text-slate-600">
                      Load a recorded sample run to see how round-trip QA catches drift.
                    </p>
                  </div>
                  <ul className="divide-y divide-slate-200">
                    {presets.map((preset) => {
                      const Icon = SCENARIO_ICONS[preset.id] ?? FileText;
                      const selected = preset.id === selectedPresetId;
                      return (
                        <li key={preset.id} role="none">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setExamplesOpen(false);
                              onSelectPreset(preset);
                            }}
                            className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors ${
                              selected ? 'bg-slate-100' : 'hover:bg-slate-50'
                            }`}
                          >
                            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center justify-between gap-2">
                                <span className="truncate text-[13px] font-semibold text-slate-900">
                                  {preset.title}
                                </span>
                                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200">
                                  {preset.badge}
                                </span>
                              </span>
                              <span className="mt-0.5 block text-xs leading-snug text-slate-600">
                                {preset.description}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleBoundaries}
              aria-expanded={showBoundaries}
              aria-controls="deaf-community-note"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-[13px] font-medium text-slate-800 transition-colors hover:bg-slate-50"
            >
              <Info className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              <span className="max-md:hidden">Deaf-Community Note</span>
              {showBoundaries ? (
                <ChevronUp className="h-3.5 w-3.5 text-slate-600 max-md:hidden" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-slate-600 max-md:hidden" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div
          id="deaf-community-note"
          hidden={!showBoundaries}
          className="border-t border-slate-200 bg-slate-50 px-4 py-3 lg:px-5"
        >
          <p className="max-w-[110ch] text-[13px] leading-relaxed text-slate-700">
            <strong className="font-semibold text-slate-900">Scope and accessibility boundary.</strong>{' '}
            AI-generated sign language can still introduce grammatical errors, awkward pacing, or critical
            noun drift, even at high model confidence. SignMirror is a pre-publish safety net that catches
            obvious errors and simplifies English into clearer phrasing. It does{' '}
            <strong className="font-semibold text-slate-900">
              not replace qualified Deaf translators or certified human ASL interpreters
            </strong>{' '}
            for high-stakes medical, legal, or emergency communications.
          </p>
        </div>
      </header>
    </div>
  );
}
