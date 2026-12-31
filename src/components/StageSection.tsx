import type { ReactNode } from 'react';

interface StageSectionProps {
  id: string;
  title: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** One hairline-separated block of the inspection stage, addressable from the section nav. */
export function StageSection({ id, title, aside, className = '', children }: StageSectionProps) {
  return (
    <section
      id={`section-${id}`}
      aria-labelledby={`heading-${id}`}
      className={`scroll-mt-11 border-b border-slate-200 px-4 py-4 last:border-b-0 lg:px-6 lg:py-5 print:py-2.5 ${className}`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5">
        <h3 id={`heading-${id}`} tabIndex={-1} className="text-[15px] font-semibold text-slate-950">
          {title}
        </h3>
        {aside && <div className="text-[13px] text-slate-600">{aside}</div>}
      </div>
      {children}
    </section>
  );
}
