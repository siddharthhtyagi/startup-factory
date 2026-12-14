'use client';

import { useState } from 'react';
import { Compass, ExternalLink, FlaskConical, Quote, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { Evidence } from '@/lib/dashboard/evidence';
import { useEvidence } from './evidence-context';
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

// a person's face for an evidence record: initials in a soft circle, stable color per role
const HUES = ['bg-amber-200 text-amber-900', 'bg-sky-200 text-sky-900', 'bg-violet-200 text-violet-900', 'bg-emerald-200 text-emerald-900', 'bg-rose-200 text-rose-900'];
function hue(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return HUES[Math.abs(h) % HUES.length];
}
export function Avatar({ e, size = 'sm' }: { e: Evidence; size?: 'sm' | 'md' }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', hue(e.role), size === 'sm' ? 'size-5 text-[9px]' : 'size-8 text-xs')}>
      {e.initials}
    </span>
  );
}

// each piece of evidence is a person you can open: what they said, who they are, where it came from
function Ids({ ids }: { ids: string[] }) {
  const all = useEvidence();
  const [open, setOpen] = useState<string | null>(null);
  const e = open ? all[open] : null;
  return (
    <div>
      <div className="mt-2 flex flex-col gap-1.5">
        {ids.map((id) => {
          const p = all[id];
          return (
            <button
              key={id}
              type="button"
              onClick={() => setOpen(open === id ? null : id)}
              className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition', open === id ? 'bg-white shadow-sm ring-1 ring-black/10' : 'hover:bg-white/70')}
            >
              {p ? <Avatar e={p} /> : <span className="size-5 shrink-0 rounded-full bg-zinc-200" />}
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-zinc-800">{p?.role ?? id}</span>
                <span className="block truncate text-zinc-500">{p ? `“${p.quote}”` : 'not in the knowledge repo yet'}</span>
              </span>
            </button>
          );
        })}
      </div>
      {e && (
        <div className="mt-2 rounded-lg bg-white p-3 text-sm shadow-sm ring-1 ring-black/5">
          <div className="flex items-center gap-2">
            <Avatar e={e} size="md" />
            <div className="min-w-0">
              <p className="font-medium text-zinc-900">{e.role}</p>
              <p className="text-[11px] text-zinc-500">
                {[e.who !== e.role.toLowerCase() ? e.who : null, e.segment, e.collected].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
          <p className="mt-2 flex gap-1.5 leading-relaxed text-zinc-800">
            <Quote className="mt-1 size-3 shrink-0 text-zinc-400" />
            <span>{e.quote}</span>
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
            <span className="font-mono">{e.id}</span>
            {e.synthetic && <span className="rounded bg-amber-100 px-1 text-amber-800">synthetic demo data</span>}
            {e.url && (
              <a href={e.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-sky-700 hover:underline">
                open the original <ExternalLink className="size-3" />
              </a>
            )}
          </p>
        </div>
      )}
    </div>
  );
}

// prose that cites E-ids reads with names: "E-B4" becomes "Store manager (E-B4)" with the quote on hover
export function Cited({ text }: { text: string }) {
  const all = useEvidence();
  return (
    <>
      {text.split(/\b(E-[\w]+\d)\b/).map((part, i) => {
        const e = all[part];
        if (!e) return <span key={i}>{part}</span>;
        return (
          <span key={i} title={`“${e.quote}”`} className="cursor-help rounded bg-zinc-100 px-1 text-zinc-900 decoration-dotted underline-offset-2 hover:underline">
            {e.role}
          </span>
        );
      })}
    </>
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
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div className="min-w-0 rounded-lg bg-emerald-50 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
            <ThumbsUp className="size-3.5" /> Who backs it
          </p>
          <Ids ids={s.forIds} />
        </div>
        <div className="min-w-0 rounded-lg bg-rose-50 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-900">
            <ThumbsDown className="size-3.5" /> Who pushes back
          </p>
          <Ids ids={s.againstIds} />
        </div>
      </div>
      {s.alternatives.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-zinc-500">Alternatives</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-zinc-700">
            {s.alternatives.map((a) => (
              <li key={a}>
                <Cited text={a} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {s.next && (
        <p className="flex gap-2 rounded-lg bg-zinc-50 p-3 text-sm text-zinc-800">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-zinc-500" />
          <span>
            <span className="font-semibold">Next experiment: </span>
            <Cited text={s.next} />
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
      <p className="text-[15px] leading-relaxed font-medium text-zinc-900"><Cited text={lead} /></p>
      {rest.length > 0 && (
        <details className="group mt-2">
          <summary className="cursor-pointer text-xs font-medium text-zinc-500 select-none hover:text-zinc-800">
            <span className="group-open:hidden">Read the full reasoning ({rest.length} more sentences)</span>
            <span className="hidden group-open:inline">Hide the full reasoning</span>
          </summary>
          <div className="mt-2 space-y-2 border-l-2 border-zinc-200 pl-3 text-sm leading-relaxed text-zinc-700">
            {rest.map((r, i) => (
              <p key={i}>
                <Cited text={r} />
              </p>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
