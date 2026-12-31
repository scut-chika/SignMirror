import { AlertTriangle, CheckCircle2, XCircle, type LucideIcon } from 'lucide-react';
import type { Verdict } from '@/lib/types';

interface VerdictMeta {
  /** Full headline used on the inspection stage. */
  headline: string;
  /** One-word label used in dense rows. */
  short: string;
  Icon: LucideIcon;
  text: string;
  icon: string;
  bar: string;
}

export const VERDICT_META: Record<Verdict, VerdictMeta> = {
  verified: {
    headline: 'Verified pass',
    short: 'Verified',
    Icon: CheckCircle2,
    text: 'text-emerald-800',
    icon: 'text-emerald-600',
    bar: 'bg-emerald-600',
  },
  needs_review: {
    headline: 'Needs review',
    short: 'Needs review',
    Icon: AlertTriangle,
    text: 'text-amber-800',
    icon: 'text-amber-600',
    bar: 'bg-amber-500',
  },
  failed: {
    headline: 'Failed — do not publish',
    short: 'Failed',
    Icon: XCircle,
    text: 'text-red-700',
    icon: 'text-red-600',
    bar: 'bg-red-600',
  },
};

export function VerdictIcon({ verdict, className = 'h-4 w-4' }: { verdict: Verdict; className?: string }) {
  const { Icon, icon } = VERDICT_META[verdict];
  return <Icon className={`shrink-0 ${icon} ${className}`} aria-hidden="true" />;
}
