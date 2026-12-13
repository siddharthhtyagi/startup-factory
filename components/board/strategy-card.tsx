'use client';

import { useState } from 'react';
import { Compass, ExternalLink, FlaskConical, Quote, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { Evidence } from '@/lib/dashboard/evidence';
import type { StrategyView } from '@/lib/dashboard/strategy-view';
import { cn } from '@/lib/utils';

const TONE: Record<string, string> = {
  PERSEVERE: 'bg-emerald-100 text-emerald-900 ring-emerald-200',
  INVESTIGATE: 'bg-sky-100 text-sky-900 ring-sky-200',
  ADJUST_ROADMAP: 'bg-amber-100 text-amber-900 ring-amber-200',
  PROPOSE_PIVOT: 'bg-rose-100 text-rose-900 ring-rose-200',
};

export function RecommendationBadge({ s, className }: { s: StrategyView; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1', TONE[s.recommendation] ?? 'bg-zinc-100 text-zinc-800 ring-zinc-200', className)}>
      <Compass className="size-3" />
      {s.label}
    </span>
  );
}

// each evidence id opens the actual quote, who said it, and a link when it came from the web
function Ids({ ids }: { ids: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [cache, setCache] = useState<Record<string, Evidence | string>>({});
  async function toggle(id: string) {
    setOpen(open === id ? null : id);
    if (cache[id]) return;
    const res = await fetch(`/api/evidence/${id}`);
    const body = await res.json().catch(() => ({ error: 'could not load' }));
    setCache((c) => ({ ...c, [id]: res.ok ? (body as Evidence) : (body.error as string) }));
  }
  const e = open ? cache[open] : null;
  return (
    <div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => toggle(id)}
            className={cn('rounded px-1.5 py-0.5 font-mono text-[11px] ring-1 transition', open === id ? 'bg-zinc-900 text-white ring-zinc-900' : 'bg-white text-zinc-700 ring-zinc-200 hover:ring-zinc-400')}
          >
            {id}
          </button>
        ))}
      </div>
      {open && (
        <div className="mt-2 rounded-md bg-white p-3 text-sm shadow-sm ring-1 ring-black/5">
          {!e ? (
            <p className="text-xs text-zinc-400">Loading {open}…</p>
          ) : typeof e === 'string' ? (
            <p className="text-xs text-zinc-500">{e}</p>
          ) : (
            <>
              <p className="flex gap-1.5 leading-relaxed text-zinc-800">
                <Quote className="mt-1 size-3 shrink-0 text-zinc-400" />
                <span>{e.quote}</span>
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-500">
                <span className="font-medium text-zinc-700 capitalize">{e.who}</span>
                {e.segment && <span>· {e.segment}</span>}
                {e.synthetic && <span className="rounded bg-amber-100 px-1 text-amber-800">synthetic demo data</span>}
                {e.url && (
                  <a href={e.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-sky-700 hover:underline">
                    open source <ExternalLink className="size-3" />
                  </a>
                )}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** strategist-1's advice, laid out so the founder can weigh both sides before deciding */
export function StrategyCard({ s }: { s: StrategyView }) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">strategist-1 recommends</h3>
        <RecommendationBadge s={s} />
      </div>
      <Rationale text={s.rationale} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-emerald-50 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
            <ThumbsUp className="size-3.5" /> Evidence for
          </p>
          <Ids ids={s.forIds} />
        </div>
        <div className="rounded-lg bg-rose-50 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-900">
            <ThumbsDown className="size-3.5" /> Evidence against
          </p>
          <Ids ids={s.againstIds} />
        </div>
      </div>
      {s.alternatives.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-zinc-500">Alternatives</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-zinc-700">
            {s.alternatives.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      {s.next && (
        <p className="flex gap-2 rounded-lg bg-zinc-50 p-3 text-sm text-zinc-800">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-zinc-500" />
          <span>
            <span className="font-semibold">Next experiment: </span>
            {s.next}
          </span>
        </p>
      )}
      <p className="text-xs text-zinc-500">Advice only. Nothing changes until you decide.</p>
    </section>
  );
}

// the first two sentences lead; the rest is there for whoever wants the whole argument
function Rationale({ text }: { text: string }) {
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g)?.map((x) => x.trim()) ?? [text];
  const lead = sentences.slice(0, 2).join(' ');
  const rest = sentences.slice(2);
  return (
    <div>
      <p className="text-[15px] leading-relaxed font-medium text-zinc-900">{lead}</p>
      {rest.length > 0 && (
        <details className="group mt-2">
          <summary className="cursor-pointer text-xs font-medium text-zinc-500 select-none hover:text-zinc-800">
            <span className="group-open:hidden">Read the full reasoning ({rest.length} more sentences)</span>
            <span className="hidden group-open:inline">Hide the full reasoning</span>
          </summary>
          <div className="mt-2 space-y-2 border-l-2 border-zinc-200 pl-3 text-sm leading-relaxed text-zinc-700">
            {rest.map((r, i) => (
              <p key={i}>{r}</p>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
