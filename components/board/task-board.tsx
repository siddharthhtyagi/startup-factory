'use client';

import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import type { BoardView } from '@/lib/dashboard/notes';
import { cn } from '@/lib/utils';
import { NoteDrawer } from './note-drawer';
import { StickyNote } from './sticky-note';
import { COLUMNS, TEAM } from './theme';

export function TaskBoard({ view }: { view: BoardView }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = view.notes.find((n) => n.id === openId) ?? null;
  const working = new Set(view.notes.filter((n) => n.column === 'doing').map((n) => n.team));

  return (
    <div className="space-y-6">
      {/* the two teams and what they handed each other */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-black/5 bg-white/70 p-3 backdrop-blur">
        {(['customer', 'product'] as const).map((team, i) => (
          <div key={team} className="flex items-center gap-3">
            {i === 1 && <SyncArrows count={view.handoffs.length} />}
            <span className={cn('inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium', TEAM[team].chip)}>
              {working.has(team) && <span className="size-2 animate-pulse rounded-full bg-current" />}
              {TEAM[team].label}
            </span>
          </div>
        ))}
        <div className="ml-auto flex min-w-0 flex-1 justify-end gap-2 overflow-x-auto">
          <AnimatePresence initial={false}>
            {view.handoffs.slice(-3).map((h) => (
              <motion.button
                key={h.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => setOpenId(h.id)}
                className="inline-flex max-w-80 shrink-0 items-center gap-1.5 rounded-full border bg-white px-3 py-1 text-xs whitespace-nowrap text-zinc-600 hover:border-zinc-400"
              >
                <span className="font-medium">{TEAM[h.from].label}</span>
                <ArrowRight className="size-3" />
                <span className="font-medium">{TEAM[h.to].label}</span>
                <span className="truncate text-zinc-400">{h.title}</span>
              </motion.button>
            ))}
          </AnimatePresence>
        </div>
      </div>

      <AgentsNow agents={view.agents} ref_={view.ref} onOpen={setOpenId} />

      <LayoutGroup>
        <div className="grid gap-4 md:grid-cols-3">
          {COLUMNS.map((col) => {
            const notes = view.notes.filter((n) => n.column === col.id);
            return (
              <section key={col.id} className={cn('min-h-80 rounded-2xl p-3', col.id === 'you' && notes.length ? 'bg-rose-50/80 ring-1 ring-rose-200' : 'bg-black/[0.035]')}>
                <header className="mb-4 flex items-baseline justify-between px-1">
                  <h2 className="text-sm font-semibold text-zinc-800">{col.label}</h2>
                  <span className="text-xs tabular-nums text-zinc-400">{notes.length}</span>
                </header>
                <p className="-mt-3 mb-4 px-1 text-[11px] text-zinc-400">{col.hint}</p>
                <div className="space-y-5 px-1 pt-2">
                  <AnimatePresence mode="popLayout">
                    {notes.map((n) =>
                      n.id === openId ? (
                        // keeps the note's spot while it is zoomed in
                        <div key={n.id} className="h-36 rounded-[3px] border-2 border-dashed border-black/10" />
                      ) : (
                        <StickyNote key={n.id} note={n} onOpen={() => setOpenId(n.id)} />
                      ),
                    )}
                  </AnimatePresence>
                </div>
              </section>
            );
          })}
        </div>
      </LayoutGroup>

      <NoteDrawer note={open} onClose={() => setOpenId(null)} />
    </div>
  );
}

function SyncArrows({ count }: { count: number }) {
  return (
    <span className="inline-flex flex-col items-center text-zinc-400" title={`${count} handoffs between the teams`}>
      <ArrowRight className="size-3.5" />
      <ArrowRight className="size-3.5 rotate-180" />
    </span>
  );
}

// #54 who holds a claim on the Board right now, across every idea. idle profiles stay visible so the roster reads as a team
function AgentsNow({ agents, ref_, onOpen }: { agents: BoardView['agents']; ref_: string | null; onOpen: (id: string) => void }) {
  const busy = agents.filter((a) => a.task).length;
  return (
    <div className="rounded-2xl border border-black/5 bg-white/70 p-3 backdrop-blur">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-sm font-semibold text-zinc-800">Agents working now</h2>
        <span className="text-xs text-zinc-500 tabular-nums">
          {busy} of {agents.length} holding a claim on the Board
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {agents.map((a) => {
          const here = a.task && a.task.ref === ref_;
          const Tag = here ? 'button' : 'div';
          return (
            <Tag
              key={a.name}
              {...(here ? { type: 'button' as const, onClick: () => onOpen(a.task!.id) } : {})}
              title={a.task ? `${a.name}: ${a.task.title}${a.task.ref && !here ? ` (idea ${a.task.ref})` : ''}` : `${a.name} is idle`}
              className={cn(
                'inline-flex max-w-72 items-center gap-2 rounded-full px-2.5 py-1 text-xs',
                a.task ? cn(TEAM[a.team].chip, here && 'hover:ring-2 hover:ring-black/10') : 'bg-zinc-100 text-zinc-400',
              )}
            >
              <span className={cn('size-2 shrink-0 rounded-full', a.task ? 'animate-pulse bg-current' : 'bg-zinc-300')} />
              <span className="font-[family-name:var(--font-hand)] text-base leading-none">{a.name}</span>
              {a.task && <span className="truncate opacity-80">{here ? a.task.title : `on another idea`}</span>}
            </Tag>
          );
        })}
      </div>
    </div>
  );
}
