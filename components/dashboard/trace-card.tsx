import type { HypothesisTrace, Stage } from '@/lib/dashboard/trace';
import { cn } from '@/lib/utils';

const STATUS: Record<HypothesisTrace['status'], { label: string; tone: string }> = {
  VERIFIED: { label: 'Verified', tone: 'bg-emerald-100 text-emerald-800 ring-emerald-200' },
  SUPPORTED: { label: 'Supported', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  IN_PROGRESS: { label: 'In progress', tone: 'bg-sky-50 text-sky-700 ring-sky-200' },
  BLOCKED_STALE: { label: 'Blocked: stale evidence', tone: 'bg-red-100 text-red-800 ring-red-200' },
  HELD: { label: 'Held for evidence', tone: 'bg-amber-50 text-amber-800 ring-amber-200' },
  REJECTED: { label: 'Rejected', tone: 'bg-zinc-100 text-zinc-600 ring-zinc-200' },
  PROPOSED: { label: 'Proposed', tone: 'bg-zinc-50 text-zinc-600 ring-zinc-200' },
};

const DOT: Record<Stage['state'], string> = {
  done: 'bg-emerald-500 border-emerald-500',
  active: 'bg-sky-500 border-sky-500 animate-pulse',
  waiting: 'bg-white border-zinc-300',
  held: 'bg-red-500 border-red-500',
  failed: 'bg-zinc-400 border-zinc-400',
  none: 'bg-transparent border-dashed border-zinc-300',
};

export function TraceCard({ trace }: { trace: HypothesisTrace }) {
  const s = STATUS[trace.status];
  return (
    <article className={cn('rounded-xl border bg-white p-5 shadow-xs', trace.status === 'BLOCKED_STALE' && 'border-red-300')}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs text-zinc-500">
            {trace.id} v{trace.version}
            {trace.issueId && <> · {trace.issueId}</>}
          </p>
          <p className="mt-1 text-[15px] leading-snug text-zinc-900">{trace.claim}</p>
        </div>
        <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ring-1', s.tone)}>{s.label}</span>
      </header>

      <ol className="mt-5 grid grid-cols-5 gap-2">
        {trace.stages.map((stage, i) => (
          <li key={stage.label} className="relative">
            {i > 0 && <span className="absolute top-[7px] right-1/2 left-[-50%] h-px bg-zinc-200" aria-hidden />}
            <div className="relative flex flex-col items-center text-center">
              <span className={cn('size-3.5 rounded-full border-2', DOT[stage.state])} />
              <span className="mt-2 text-xs font-medium text-zinc-800">{stage.label}</span>
              {stage.detail && <span className="mt-0.5 line-clamp-1 font-mono text-[11px] text-zinc-500">{stage.detail}</span>}
              {stage.by && <span className="text-[11px] text-zinc-400">{stage.by}</span>}
            </div>
          </li>
        ))}
      </ol>

      {trace.rationale && (
        <details className="mt-4 group">
          <summary className="cursor-pointer text-xs text-zinc-500 select-none hover:text-zinc-800">Why the critic said {trace.verdict ?? 'this'}</summary>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600">{trace.rationale}</p>
        </details>
      )}
    </article>
  );
}
