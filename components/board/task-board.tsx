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

      {/* #41 product asked → customer answered → product resumed, straight from Board task states */}
      {view.loops.map((l) => (
        <button
          key={l.planId}
          onClick={() => setOpenId(l.planId)}
          className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-black/5 bg-white/70 px-3 py-2 text-xs text-zinc-600 hover:border-zinc-300"
        >
          <span className={cn('rounded-full px-2 py-0.5 font-medium', TEAM.product.chip)}>Product asked {l.asked}</span>
          <ArrowRight className="size-3" />
          <span className={cn('rounded-full px-2 py-0.5 font-medium', TEAM.customer.chip)}>
            Customer answered {l.answered}/{l.asked}
          </span>
          <ArrowRight className="size-3" />
          <span className={cn('rounded-full px-2 py-0.5 font-medium', l.resumed === 'waiting' ? 'bg-zinc-100 text-zinc-500' : TEAM.product.chip)}>
            {l.resumed === 'waiting' ? 'Product task waiting for the answers' : l.resumed === 'done' ? 'Product task resumed and done' : 'Product task resumed'}
          </span>
        </button>
      ))}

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
