import type { Team } from '@/lib/dashboard/notes';

// paper colors for the sticky notes, one per team
export const TEAM: Record<Team | 'orchestrator', { label: string; paper: string; ink: string; chip: string }> = {
  customer: { label: 'Customer dev', paper: 'bg-[#fff1a8]', ink: 'text-amber-900', chip: 'bg-amber-200/70 text-amber-900' },
  product: { label: 'Product dev', paper: 'bg-[#cfe8ff]', ink: 'text-sky-950', chip: 'bg-sky-200/80 text-sky-900' },
  verification: { label: 'Verification', paper: 'bg-[#d4f5dc]', ink: 'text-emerald-950', chip: 'bg-emerald-200/80 text-emerald-900' },
  founder: { label: 'Founder', paper: 'bg-[#ffd8d2]', ink: 'text-rose-950', chip: 'bg-rose-200/80 text-rose-900' },
  orchestrator: { label: 'Orchestrator', paper: 'bg-white', ink: 'text-zinc-900', chip: 'bg-zinc-200 text-zinc-800' },
};

export const COLUMNS = [
  { id: 'todo', label: 'Up next', hint: 'Posted to the Board, waiting for a free agent' },
  { id: 'doing', label: 'Agent on it', hint: 'Claimed. The agent signed the note' },
  { id: 'done', label: 'Done', hint: 'Finished, result on the note' },
  { id: 'you', label: 'Needs you', hint: 'Decisions and blocked work' },
] as const;

// a stable small tilt per note so the board looks hand placed
export function tilt(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  return ((Math.abs(h) % 7) - 3) * 0.6;
}
