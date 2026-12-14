'use client';

import { parseStrategy } from '@/lib/dashboard/strategy-view';
import { StrategyCard } from './strategy-card';
import { BuildPanel } from './build-panel';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ExternalLink, FileCode, GitCompare, Search, X } from 'lucide-react';
import { hasProof, linkParts, liveLines, proofOf, type LiveLine, type Proof } from '@/lib/dashboard/proof';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Note } from '@/lib/dashboard/notes';
import { progress, type StageStatus } from '@/lib/dashboard/progress';
import { cn } from '@/lib/utils';
import { TEAM } from './theme';

type Step = { id: string; text: string; at: string; by: string | null };

const STATE: Record<string, string> = {
  ready: 'Waiting for an agent',
  waiting: 'Waiting on another task',
  claimed: 'An agent is working on it',
  completed: 'Done',
  failed: 'Failed',
  blocked: 'Blocked, needs you',
  cancelled: 'Cancelled',
};

export function NoteDrawer({ note, onClose }: { note: Note | null; onClose: () => void }) {
  const [loaded, setLoaded] = useState<{ id: string; steps: Step[] } | null>(null);
  const id = note?.id;
  const live = note?.column === 'doing';
  const strategy = note ? parseStrategy(note.body) : null; // #42 strategist advice gets its own layout

  // poll while the agent is still working, so new steps appear as they happen
  useEffect(() => {
    if (!id) return;
    let stop = false;
    const load = () =>
      fetch(`/api/tasks/${encodeURIComponent(id)}`)
        .then((r) => r.json())
        .then((d: { steps?: Step[] }) => !stop && setLoaded({ id, steps: d.steps ?? [] }))
        .catch(() => {});
    load();
    const t = live ? setInterval(load, 2500) : undefined;
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [id, live]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const steps = loaded && loaded.id === id ? loaded.steps : [];
  const messages = steps.filter((s) => !s.text.startsWith('▸'));
  const p = progress(note?.capability ?? '', note?.state ?? 'ready', steps);

  return (
    <AnimatePresence>
      {note && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-8">
          <motion.div className="absolute inset-0 bg-zinc-950/30 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          {/* same layoutId as the note on the board, so the note itself zooms up to fill the screen */}
          <motion.article
            layoutId={note.id}
            role="dialog"
            aria-label={note.title}
            className={cn('relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[4px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.5)]', TEAM[note.team].paper, TEAM[note.team].ink)}
            transition={{ type: 'spring', stiffness: 280, damping: 30 }}
          >
            <span aria-hidden className="absolute -top-1 left-1/2 z-10 h-7 w-28 -translate-x-1/2 rotate-[-2deg] bg-white/55 shadow-sm" />
            <motion.div className="overflow-y-auto" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.18 } }} exit={{ opacity: 0, transition: { duration: 0.08 } }}>
            <div className="relative px-8 pt-10 pb-5">
              <button onClick={onClose} className="absolute top-5 right-5 rounded-full p-1.5 hover:bg-black/5" aria-label="Close">
                <X className="size-4" />
              </button>
              <p className="text-[11px] font-semibold tracking-wider uppercase opacity-70">
                {TEAM[note.team].label}
                {note.from && <> · from {TEAM[note.from].label}</>}
              </p>
              <h2 className="mt-2 pr-8 font-[family-name:var(--font-hand)] text-3xl leading-tight sm:text-4xl">{note.title}</h2>
              <p className="mt-3 text-sm opacity-80">
                {note.team === 'founder' && note.state === 'ready' ? 'Waiting for your decision' : (STATE[note.state] ?? note.state)}
                {note.agent && (
                  <>
                    {' · '}
                    <span className="font-[family-name:var(--font-hand)] text-xl">{note.agent}</span>
                  </>
                )}
              </p>
            </div>

            <div className="mx-2 mb-2 min-w-0 space-y-6 rounded-[3px] bg-white/70 p-4 text-zinc-900 sm:mx-4 sm:mb-4 sm:p-6">
              {strategy && <StrategyCard s={strategy} />}
              {note.column === 'you' && <FounderActions note={note} onDone={onClose} />}

              {note.result && <BuildPanel result={note.result} />}
              <ProofOfWork p={proofOf(steps.map((x) => x.text), note.result ?? '')} />

              <section>
                <div className="flex items-baseline justify-between">
                  <h3 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">Progress</h3>
                  <span className="text-xs tabular-nums text-zinc-500">
                    {p.done} of {p.total} done
                  </span>
                </div>
                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-zinc-200/80">
                  <motion.div
                    className={cn('h-full rounded-full', note.state === 'failed' ? 'bg-rose-500' : p.percent === 100 ? 'bg-emerald-500' : 'bg-zinc-900')}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(p.percent, live ? 4 : 0)}%` }}
                    transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                  />
                </div>

                <ol className="mt-5">
                  {p.stages.map((st, i) => (
                    <li key={st.label} className="relative flex gap-3 pb-4 last:pb-0">
                      {i < p.stages.length - 1 && (
                        <span className={cn('absolute top-5 left-[9px] h-[calc(100%-12px)] w-px', st.status === 'done' ? 'bg-zinc-900' : 'bg-zinc-200')} />
                      )}
                      <StageDot status={st.status} />
                      <div className="min-w-0 flex-1">
                        <p className={cn('text-sm leading-5', st.status === 'left' ? 'text-zinc-400' : 'text-zinc-900', st.status === 'current' && 'font-medium')}>
                          {st.label}
                          {st.status === 'current' && <span className="ml-2 text-xs font-normal text-sky-600">in progress</span>}
                          {st.status === 'failed' && <span className="ml-2 text-xs font-normal text-rose-600">stopped here</span>}
                        </p>
                        {liveLines(st.details).map((l, j) => (
                          <motion.p key={j} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-1 truncate text-xs text-zinc-500">
                            <Detail line={l} />
                          </motion.p>
                        ))}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>

              {note.result && (
                <section>
                  <h3 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">Result</h3>
                  <p className="mt-2 text-sm leading-relaxed whitespace-pre-line break-words text-zinc-800"><Linked text={note.result} /></p>
                </section>
              )}

              {messages.map((m) => (
                <section key={m.id} className="rounded-lg border bg-white p-4">
                  <p className="text-[11px] text-zinc-400">{m.by ?? 'agent'} wrote</p>
                  <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-zinc-700">{m.text.replace(/\*\*/g, '')}</p>
                </section>
              ))}

              {!strategy && <section>
                <h3 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">The task</h3>
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-zinc-600">{note.body}</p>
              </section>}
            </div>
            </motion.div>
          </motion.article>
        </div>
      )}
    </AnimatePresence>
  );
}

function StageDot({ status }: { status: StageStatus }) {
  if (status === 'done')
    return (
      <span className="relative mt-0.5 flex size-[19px] shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white">
        <Check className="size-3" strokeWidth={3} />
      </span>
    );
  if (status === 'current')
    return (
      <span className="relative mt-0.5 flex size-[19px] shrink-0 items-center justify-center">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-sky-400 opacity-40" />
        <span className="relative size-[19px] rounded-full border-[5px] border-sky-500 bg-white" />
      </span>
    );
  if (status === 'failed') return <span className="relative mt-0.5 size-[19px] shrink-0 rounded-full bg-rose-500" />;
  return <span className="relative mt-0.5 size-[19px] shrink-0 rounded-full border-2 border-zinc-300 bg-white" />;
}

// what the founder can do about a note in "Needs you"
function FounderActions({ note, onDone }: { note: Note; onDone: () => void }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const decision = note.team === 'founder';
  const question = note.capability === 'founder-question';
  const options: { action: string; label: string; primary?: boolean; hint: string }[] =
    question
      ? [{ action: 'answer', label: 'Answer', primary: true, hint: 'Every agent working on this idea reads your answer.' }]
      : note.state === 'failed'
      ? [{ action: 'retry', label: 'Retry', primary: true, hint: 'Puts it back in Up next. A free agent picks it up again.' }]
      : decision
        ? [
            { action: 'approve', label: 'Approve', primary: true, hint: 'Agree with what the agents propose.' },
            { action: 'reject', label: 'Reject', hint: 'Say no, and tell them why below.' },
          ]
        : [
            { action: 'unblock', label: 'Continue', primary: true, hint: 'Sends your note and puts the task back in Up next.' },
            { action: 'drop', label: 'Drop it', hint: 'Cancel this work for good.' },
          ];

  async function act(action: string) {
    setBusy(action);
    setError(null);
    const res = await fetch(`/api/tasks/${encodeURIComponent(note.id)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, note: text }) });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(null);
    if (!res.ok) return setError(body.error ?? 'That did not work.');
    router.refresh();
    onDone();
  }

  return (
    <section className="rounded-lg border-2 border-dashed border-rose-300 bg-rose-50/70 p-4">
      <h3 className="text-xs font-semibold tracking-wider text-rose-800 uppercase">Your call</h3>
      <p className="mt-1 text-sm text-rose-900">
        {question
          ? 'An agent wants to know this before it goes further. Your answer shapes everything the team does next.'
          : note.state === 'failed'
          ? 'The agent stopped. Read why under Result, then retry.'
          : decision
            ? 'The agents need your decision before they continue.'
            : 'The agent needs your input. Read why under Result, tell it what to do, then continue.'}
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        placeholder={question ? 'Your answer' : decision ? 'Optional: your reasoning, or which pivot you pick' : 'Tell the agent what to do differently, e.g. "focus on US college students" or "skip app store reviews"'}
        className="mt-3 w-full resize-none rounded-md border border-rose-200 bg-white p-2 text-sm outline-none focus:border-rose-400"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.action}
            onClick={() => act(o.action)}
            disabled={!!busy || (question && !text.trim())}
            title={o.hint}
            className={cn('rounded-lg px-4 py-2 text-sm font-medium transition disabled:opacity-50', o.primary ? 'bg-zinc-900 text-white' : 'border border-zinc-300 bg-white text-zinc-800')}
          >
            {busy === o.action ? 'Working…' : o.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-rose-800/80">{error ?? options.map((o) => `${o.label}: ${o.hint}`).join(' ')}</p>
    </section>
  );
}

/** #76 links in a result (the build's compare view) open on GitHub */
function Linked({ text }: { text: string }) {
  return text.split(/(https:\/\/\S+)/).map((part, i) =>
    part.startsWith('https://') ? (
      <a key={i} href={part} target="_blank" rel="noreferrer" className="font-medium text-blue-700 underline underline-offset-2">
        {part.includes('/compare/') ? 'See every line it wrote on GitHub' : part}
      </a>
    ) : (
      part
    ),
  );
}

/** #54 one live progress line: the real query in quotes, or the site being read as a link (never code) */
function Detail({ line }: { line: LiveLine }) {
  if (line.kind === 'text') return <span title={line.text}>{line.text}</span>;
  if (line.kind === 'search') {
    const text = line.queries.map((q) => `"${q}"`).join(' · ');
    return <span title={text}>Searching: <span className="text-zinc-700">{text}</span></span>;
  }
  const { host, path } = linkParts(line.url);
  return (
    <>
      {line.kind === 'read' ? 'Reading ' : 'Found '}
      <a href={line.url} target="_blank" rel="noopener noreferrer" title={line.url} className="text-sky-700 underline-offset-2 hover:underline">
        {host}
        <span className="text-zinc-400">{path}</span>
      </a>
    </>
  );
}

// #54 what the agent actually did, so the founder can check it: searches, the sites it opened, code read and written
function ProofOfWork({ p }: { p: Proof }) {
  if (!hasProof(p)) return null;
  return (
    <section className="space-y-3">
      <h3 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">Proof of work</h3>
      {p.searches.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {p.searches.map((q) => (
            <span key={q} className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-zinc-100 px-2.5 py-1 text-xs text-zinc-700" title={q}>
              <Search className="size-3 shrink-0 opacity-60" />
              {q}
            </span>
          ))}
        </div>
      )}
      {p.sources.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-zinc-500">{p.sources.length} {p.sources.length === 1 ? 'site' : 'sites'} it opened</p>
          <ul className="max-h-48 space-y-1 overflow-y-auto">
            {p.sources.map((u) => {
              const { host, path } = linkParts(u);
              return (
                <li key={u}>
                  <a href={u} target="_blank" rel="noreferrer" className="group flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-xs hover:bg-zinc-100" title={u}>
                    <ExternalLink className="size-3 shrink-0 text-zinc-400 group-hover:text-sky-700" />
                    <span className="shrink-0 font-medium text-zinc-800">{host}</span>
                    <span className="truncate text-zinc-400">{path}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {(p.read.length > 0 || p.wrote.length > 0) && (
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          {[['Code it read', p.read], ['Files it wrote', p.wrote]].map(([label, files]) =>
            (files as string[]).length ? (
              <div key={label as string} className="min-w-0">
                <p className="mb-1 text-xs text-zinc-500">{label as string}</p>
                <ul className="max-h-36 space-y-0.5 overflow-y-auto">
                  {(files as string[]).map((f) => (
                    <li key={f} className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-zinc-700" title={f}>
                      <FileCode className="size-3 shrink-0 text-zinc-400" />
                      <span className="truncate">{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </div>
      )}
      {p.compare && (
        <a href={p.compare} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700">
          <GitCompare className="size-3.5" />
          See every line it changed on GitHub
        </a>
      )}
    </section>
  );
}
