'use client';

import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Note } from '@/lib/dashboard/notes';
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
  const progress = steps.filter((s) => s.text.startsWith('▸'));
  const messages = steps.filter((s) => !s.text.startsWith('▸'));

  return (
    <AnimatePresence>
      {note && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-zinc-950/25 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            role="dialog"
            aria-label={note.title}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col overflow-y-auto bg-[#fbfaf7] shadow-2xl"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 32 }}
          >
            <div className={cn('relative p-6 pb-5', TEAM[note.team].paper, TEAM[note.team].ink)}>
              <button onClick={onClose} className="absolute top-4 right-4 rounded-full p-1.5 hover:bg-black/5" aria-label="Close">
                <X className="size-4" />
              </button>
              <p className="text-[11px] font-semibold tracking-wider uppercase opacity-70">
                {TEAM[note.team].label}
                {note.from && <> · from {TEAM[note.from].label}</>}
              </p>
              <h2 className="mt-2 pr-8 font-[family-name:var(--font-hand)] text-3xl leading-tight">{note.title}</h2>
              <p className="mt-3 text-sm opacity-80">
                {STATE[note.state] ?? note.state}
                {note.agent && (
                  <>
                    {' · '}
                    <span className="font-[family-name:var(--font-hand)] text-lg">{note.agent}</span>
                  </>
                )}
              </p>
            </div>

            <div className="space-y-6 p-6">
              <section>
                <h3 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">What the agent is doing</h3>
                {progress.length ? (
                  <ol className="mt-3 space-y-0">
                    {progress.map((s, i) => {
                      const current = live && i === progress.length - 1;
                      return (
                        <motion.li key={s.id} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="relative flex gap-3 pb-4 last:pb-0">
                          {i < progress.length - 1 && <span className="absolute top-3 left-[5px] h-full w-px bg-zinc-200" />}
                          <span className={cn('relative mt-1.5 size-[11px] shrink-0 rounded-full border-2', current ? 'animate-pulse border-sky-500 bg-sky-500' : 'border-zinc-900 bg-zinc-900')} />
                          <div className="min-w-0">
                            <p className="text-sm leading-snug break-words text-zinc-800">{s.text.replace(/^▸\s*/, '')}</p>
                            <p className="text-[11px] text-zinc-400">{new Date(s.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</p>
                          </div>
                        </motion.li>
                      );
                    })}
                  </ol>
                ) : (
                  <p className="mt-3 text-sm text-zinc-500">{note.column === 'todo' ? 'No agent has picked this up yet.' : 'No steps recorded.'}</p>
                )}
              </section>

              {note.result && (
                <section>
                  <h3 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">Result</h3>
                  <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-zinc-800">{note.result}</p>
                </section>
              )}

              {messages.map((m) => (
                <section key={m.id} className="rounded-lg border bg-white p-4">
                  <p className="text-[11px] text-zinc-400">{m.by ?? 'agent'} wrote</p>
                  <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-zinc-700">{m.text.replace(/\*\*/g, '')}</p>
                </section>
              ))}

              <section>
                <h3 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">The task</h3>
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-zinc-600">{note.body}</p>
              </section>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
