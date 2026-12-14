'use client';

import { motion } from 'motion/react';
import { ArrowUpRight, Check, PenLine } from 'lucide-react';
import type { Note } from '@/lib/dashboard/notes';
import { parseStrategy } from '@/lib/dashboard/strategy-view';
import { RecommendationBadge } from './strategy-card';
import { AgentBot } from './agent-bot';
import type { Agent } from '@/lib/dashboard/notes';
import { cn } from '@/lib/utils';
import { TEAM, tilt } from './theme';

export function StickyNote({ note, onOpen, bot }: { note: Note; onOpen: () => void; bot?: Agent }) {
  const team = TEAM[note.team];
  const r = tilt(note.id);
  const strategy = parseStrategy(note.body);
  return (
    <motion.button
      layout
      layoutId={note.id}
      type="button"
      onClick={onOpen}
      initial={{ opacity: 0, y: -24, rotate: r - 6, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, rotate: r, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      whileHover={{ rotate: 0, y: -4, scale: 1.02 }}
      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      className={cn(
        'group relative w-full cursor-pointer rounded-[3px] p-4 pt-5 text-left shadow-[0_1px_1px_rgba(0,0,0,0.08),0_8px_18px_-8px_rgba(0,0,0,0.35)] outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/40',
        team.paper,
        team.ink,
      )}
    >
      {bot && (
        <span className="absolute -top-4 -right-3 z-10">
          <AgentBot name={bot.name} team={bot.team} working size="sm" />
        </span>
      )}
      {/* tape */}
      <span aria-hidden className="absolute -top-2.5 left-1/2 h-5 w-16 -translate-x-1/2 rotate-[-2deg] bg-white/55 shadow-sm backdrop-blur-[1px]" />

      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold tracking-wider uppercase opacity-70">
        <span>{team.label}</span>
        {note.from && (
          <span className={cn('inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 normal-case tracking-normal', TEAM[note.from].chip)}>
            from {TEAM[note.from].label}
            <ArrowUpRight className="size-3" />
          </span>
        )}
      </div>

      <p className="mt-2 line-clamp-4 font-[family-name:var(--font-hand)] text-[21px] leading-[1.15]">{note.title}</p>
      {strategy && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <RecommendationBadge s={strategy} />
          <span className="text-[11px] opacity-70">
            {strategy.forIds.length} for · {strategy.againstIds.length} against
          </span>
        </div>
      )}

      {note.result && note.column !== 'doing' && <p className="mt-2 line-clamp-3 text-xs leading-snug opacity-75">{note.result}</p>}

      <div className="mt-3 flex min-h-6 items-center justify-between">
        {note.agent ? (
          <motion.span
            key={note.agent}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            className="inline-flex items-center gap-1.5 font-[family-name:var(--font-hand)] text-lg"
          >
            <PenLine className="size-3.5 opacity-60" />
            {note.agent}
          </motion.span>
        ) : (
          <span className="text-xs italic opacity-50">unclaimed</span>
        )}
        {note.column === 'doing' && (
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-50" />
            <span className="relative inline-flex size-2.5 rounded-full bg-current" />
          </span>
        )}
        {note.column === 'done' && note.state === 'completed' && <Check className="size-4 opacity-70" />}
      </div>
    </motion.button>
  );
}
