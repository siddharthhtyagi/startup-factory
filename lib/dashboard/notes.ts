// turns board threads into sticky notes for the founder's task board. pure, so it is easy to test
export type BoardTask = {
  id: string;
  channel: string;
  text: string;
  labels: Record<string, string>;
  state: string; // ready | waiting | claimed | blocked | completed | failed | cancelled
  result: string | null;
  reason: string | null;
  blocked: string | null;
  claimedBy: string | null; // profile holding it right now
  createdBy: string | null; // profile that posted it
  createdAt: string;
};

export type Team = 'customer' | 'product' | 'verification' | 'founder';
export type Column = 'todo' | 'doing' | 'done' | 'you';
export type Note = {
  id: string;
  team: Team;
  column: Column;
  title: string;
  body: string;
  capability: string;
  agent: string | null;
  from: Team | 'orchestrator' | null; // set when another team handed this over
  state: string;
  result: string | null;
  createdAt: string;
};
export type Handoff = { id: string; from: Team | 'orchestrator'; to: Team; title: string; createdAt: string };
export type BoardView = { ref: string | null; idea: string | null; notes: Note[]; handoffs: Handoff[] };

const TEAM_OF_CHANNEL: Record<string, Team> = {
  'customer-development': 'customer',
  'product-development': 'product',
  verification: 'verification',
  decisions: 'founder',
};

// the board records who posted a task, not who did it, so the worker comes from its capability
const WORKER: Record<string, string> = {
  'market-research': 'researcher-1',
  'customer-question': 'researcher-1',
  'customer-research': 'researcher-1',
  'customer-critique': 'customer-critic-1',
  'product-scan': 'engineer-1',
  engineering: 'engineer-1',
  verification: 'verifier-1',
};

const TEAM_OF_PROFILE: Record<string, Team> = {
  'researcher-1': 'customer',
  'customer-critic-1': 'customer',
  'engineer-1': 'product',
  'verifier-1': 'verification',
};

const REF = /^REF: (\S+)/m;
export const refOf = (text: string) => text.match(REF)?.[1] ?? null;
const ideaOf = (text: string) => text.match(/\nIDEA: ([\s\S]*?)(?=\nRE: |\nREF: |\n\n```|$)/)?.[1]?.trim() ?? null;

// the human part of a task, without data fences or bookkeeping lines
export const cleanBody = (text: string) =>
  text
    .replace(/```[\s\S]*?```/g, '')
    .replace(/^(REF|RE|IDEA): .*$/gm, '')
    .trim();
export const titleOf = (text: string) => cleanBody(text).split('\n')[0] ?? '';

function column(t: BoardTask): Column {
  if (t.channel === 'decisions') return t.state === 'completed' || t.state === 'cancelled' ? 'done' : 'you';
  if (t.state === 'blocked') return 'you';
  if (t.state === 'claimed') return 'doing';
  if (['completed', 'failed', 'cancelled'].includes(t.state)) return 'done';
  return 'todo';
}

export function toNote(t: BoardTask): Note {
  const team = TEAM_OF_CHANNEL[t.channel] ?? 'customer';
  const creatorTeam = t.createdBy === 'orchestrator' ? 'orchestrator' : t.createdBy ? TEAM_OF_PROFILE[t.createdBy] : undefined;
  const worked = t.state === 'claimed' || ['completed', 'failed'].includes(t.state);
  return {
    id: t.id,
    team,
    column: column(t),
    title: titleOf(t.text),
    capability: t.channel === 'decisions' ? 'founder' : (t.labels.capability ?? ''),
    body: cleanBody(t.text),
    agent: t.claimedBy ?? (worked ? (WORKER[t.labels.capability ?? ''] ?? null) : null),
    from: creatorTeam && creatorTeam !== 'orchestrator' && creatorTeam !== team ? creatorTeam : null,
    state: t.state,
    result: t.state === 'failed' ? `Failed: ${t.reason ?? 'unknown'}` : t.state === 'blocked' ? `Blocked: ${t.blocked ?? ''}` : t.result,
    createdAt: t.createdAt,
  };
}

/** the newest idea and every task that grew out of it */
export function boardView(tasks: BoardTask[], all = false): BoardView {
  const tagged = tasks.filter((t) => refOf(t.text));
  const newest = tagged.reduce<BoardTask | null>((a, b) => (!a || b.createdAt > a.createdAt ? b : a), null);
  const ref = newest ? refOf(newest.text) : null;
  const mine = all || !ref ? tasks : tasks.filter((t) => refOf(t.text) === ref);
  const notes = mine.map(toNote).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const first = mine.filter((t) => ideaOf(t.text)).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  const handoffs = notes
    .filter((n): n is Note & { from: Team | 'orchestrator' } => !!n.from && n.from !== 'orchestrator')
    .map((n) => ({ id: n.id, from: n.from, to: n.team, title: n.title, createdAt: n.createdAt }));
  return { ref, idea: first ? ideaOf(first.text) : null, notes, handoffs };
}
