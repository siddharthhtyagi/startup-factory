'use client';

import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { BoardView } from '@/lib/dashboard/notes';
import { cn } from '@/lib/utils';
import { AgentBot } from './agent-bot';
import { NoteDrawer } from './note-drawer';
import { StickyNote } from './sticky-note';
import { COLUMNS, TEAM } from './theme';

export function TaskBoard({ view }: { view: BoardView }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = view.notes.find((n) => n.id === openId) ?? null;
  // agents whose claimed task is a note on this board: they sit on that note instead of at home
  const onNote = new Map(view.agents.filter((a) => a.task && view.notes.some((n) => n.id === a.task!.id && n.id !== openId)).map((a) => [a.task!.id, a]));

  return (
    <div className="space-y-6">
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
      <AgentsNow agents={view.agents} away={new Set([...onNote.values()].map((a) => a.name))} onOpen={setOpenId} />

        <div className="grid gap-4 md:grid-cols-3">
          {COLUMNS.map((col) => {
            const notes = view.notes.filter((n) => n.column === col.id);
            return (
              <section key={col.id} className={cn('min-h-40 rounded-2xl p-3 md:min-h-80', col.id === 'you' && 'order-first md:order-none', col.id === 'you' && notes.length ? 'bg-rose-50/80 ring-1 ring-rose-200' : 'bg-black/[0.035]')}>
                <header className="mb-4 flex items-baseline justify-between px-1">
                  <h2 className="text-sm font-semibold text-zinc-800">{col.label}</h2>
                  <span className="text-xs tabular-nums text-zinc-400">{notes.length}</span>
                </header>
                <p className="-mt-3 mb-4 px-1 text-[11px] text-zinc-400">{col.hint}</p>
                <div className="space-y-5 px-1 pt-2">
                  <AnimatePresence mode="popLayout">
                    {notes.slice(-SHOW).reverse().map((n) =>
                      n.id === openId ? (
                        // keeps the note's spot while it is zoomed in
                        <div key={n.id} className="h-36 rounded-[3px] border-2 border-dashed border-black/10" />
                      ) : (
                        <StickyNote key={n.id} note={n} onOpen={() => setOpenId(n.id)} bot={onNote.get(n.id)} />
                      ),
                    )}
                  </AnimatePresence>
                </div>
                {notes.length > SHOW && <Stacks notes={notes.slice(0, -SHOW)} onOpen={setOpenId} />}
              </section>
            );
          })}
        </div>
      </LayoutGroup>

      <NoteDrawer note={open} onClose={() => setOpenId(null)} />
    </div>
  );
}

// #54 the agents' resting spots. an agent working on this idea flies off to its note and comes back when done;
// one busy on another idea stays home but shows it is working
function AgentsNow({ agents, away, onOpen }: { agents: BoardView['agents']; away: Set<string>; onOpen: (id: string) => void }) {
  const busy = agents.filter((a) => a.task).length;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-black/5 bg-white/70 px-4 py-3 backdrop-blur">
      <div className="mr-auto">
        <h2 className="text-sm font-semibold text-zinc-800">Agents</h2>
        <p className="text-xs text-zinc-500 tabular-nums">
          {busy ? `${busy} working · ${agents.length - busy} resting` : `All ${agents.length} resting. Pitch an idea to wake them.`}
        </p>
      </div>
      <ul className="flex flex-wrap gap-2">
        {agents.map((a) => (
          <li key={a.name} className="relative size-9 rounded-full border border-dashed border-zinc-300" title={a.task ? `${a.name} · ${a.task.job}: ${a.task.title}` : `${a.name} is resting. Can do: ${a.jobs.join(', ')}`}>
            {away.has(a.name) ? null : a.task ? (
              <button type="button" onClick={() => onOpen(a.task!.id)} className="block rounded-full" aria-label={`${a.name} is working`}>
                <AgentBot name={a.name} team={a.team} working />
              </button>
            ) : (
              <AgentBot name={a.name} team={a.team} />
            )}
          </li>
        ))}
      </ul>
      {busy > 0 && (
        <ul className="flex w-full flex-wrap gap-1.5">
          {agents
            .filter((a) => a.task)
            .map((a) => (
              <li key={a.name}>
                <button type="button" onClick={() => onOpen(a.task!.id)} className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs text-zinc-700 hover:bg-zinc-200">
                  <span className="font-medium">{a.name}</span> · {a.task!.job}
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

// past SHOW notes a column keeps its newest notes full size and piles the rest into one stack per team,
// so 100+ notes still read at a glance. opening a stack lists its notes as one-line slips
const SHOW = 6;

function Stacks({ notes, onOpen }: { notes: BoardView['notes']; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const teams = [...new Set(notes.map((n) => n.team))];
  return (
    <div className="mt-6 space-y-3 px-1">
      <p className="text-[11px] text-zinc-400">{notes.length} older notes</p>
      <div className="flex flex-wrap gap-4">
        {teams.map((team) => {
          const pile = notes.filter((n) => n.team === team);
          return (
            <button key={team} type="button" onClick={() => setOpen(open === team ? null : team)} className="group relative h-16 w-28 text-left" title={`Show the ${pile.length} older ${TEAM[team].label} notes`}>
              {[2, 1, 0].map((i) => (
                <span
                  key={i}
                  aria-hidden
                  className={cn('absolute inset-0 rounded-[3px] shadow-[0_1px_1px_rgba(0,0,0,0.08),0_4px_10px_-6px_rgba(0,0,0,0.35)] transition-transform', TEAM[team].paper)}
                  style={{ transform: `translate(${i * 3}px, ${i * -3}px) rotate(${(i - 1) * 2}deg)` }}
                />
              ))}
              <span className={cn('relative flex h-full flex-col justify-center px-3 group-hover:-translate-y-0.5', TEAM[team].ink)}>
                <span className="font-[family-name:var(--font-hand)] text-2xl leading-none">+{pile.length}</span>
                <span className="text-[10px] font-semibold tracking-wider uppercase opacity-70">{TEAM[team].label}</span>
              </span>
            </button>
          );
        })}
      </div>
      <AnimatePresence>
        {open && (
          <motion.ul
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="max-h-80 space-y-1 overflow-y-auto rounded-lg bg-white/60 p-1.5"
          >
            {notes
              .filter((n) => n.team === open)
              .reverse()
              .map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => onOpen(n.id)} className={cn('flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:brightness-95', TEAM[n.team].paper, TEAM[n.team].ink)}>
                    <span className="min-w-0 flex-1 truncate font-[family-name:var(--font-hand)] text-[15px]">{n.title}</span>
                    {n.agent && <span className="shrink-0 opacity-60">{n.agent}</span>}
                    <span className="shrink-0 opacity-50">{n.state}</span>
                  </button>
                </li>
              ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
