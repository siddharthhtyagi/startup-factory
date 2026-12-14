'use client';

import { motion } from 'motion/react';
import { Bot } from 'lucide-react';
import type { Team } from '@/lib/dashboard/notes';
import { cn } from '@/lib/utils';
import { TEAM } from './theme';

/** one agent. the same layoutId lives either in its resting spot or on the note it is working,
 * so when the Board says it claimed a task it flies to the note, and flies home when it is done */
export function AgentBot({ name, team, working, size = 'md' }: { name: string; team: Team; working?: boolean; size?: 'sm' | 'md' }) {
  return (
    <motion.span
      layoutId={`agent-${name}`}
      transition={{ type: 'spring', stiffness: 140, damping: 18, mass: 0.9 }}
      title={name}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full shadow-sm ring-2 ring-white',
        size === 'sm' ? 'size-7' : 'size-9',
        working ? TEAM[team].chip : 'bg-zinc-100 text-zinc-400',
      )}
    >
      <motion.span animate={working ? { rotate: [0, -12, 12, 0] } : { rotate: 0 }} transition={working ? { repeat: Infinity, duration: 1.6 } : {}}>
        <Bot className={size === 'sm' ? 'size-4' : 'size-5'} />
      </motion.span>
      {working && <span className="absolute -right-0.5 -top-0.5 size-2.5 animate-pulse rounded-full bg-emerald-500 ring-2 ring-white" />}
    </motion.span>
  );
}
