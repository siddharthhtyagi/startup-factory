// turns board threads into sticky notes for the founder's task board. pure, so it is easy to test
import { parseStrategy } from './strategy-view';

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
/** #41 product asked customer development, then its next task waited for the answers */
export type QuestionLoop = { planId: string; asked: number; answered: number; resumed: 'waiting' | 'resumed' | 'done' };
/** one profile on the roster, and what it holds on the Board right now (#54) */
export type Agent = { name: string; team: Team; jobs: string[]; task: { id: string; title: string; ref: string | null; job: string } | null };
export type BoardView = { ref: string | null; idea: string | null; notes: Note[]; handoffs: Handoff[]; loops: QuestionLoop[]; agents: Agent[] };

const TEAM_OF_CHANNEL: Record<string, Team> = {
  'customer-development': 'customer',
  'product-development': 'product',
  verification: 'verification',
  decisions: 'founder',
};

// the board records who posted a task, not who did it, so the worker comes from its capability
const WORKER: Record<string, string> = {
  'competitor-research': 'competitor-analyst',
  'social-research': 'social-listener',
  'risk-research': 'devils-advocate',
  'market-research': 'researcher-1',
  'product-strategy': 'product-strategist',
  'builder-reply': 'engineer-1',
  'customer-question': 'researcher-2',
  'customer-research': 'researcher-1',
  'customer-critique': 'customer-critic-1',
  'product-scan': 'engineer-1',
  'product-plan': 'engineer-1',
  'idea-build': 'engineer-1',
  engineering: 'engineer-1',
  'product-critique': 'product-critic-1',
  verification: 'verifier-1',
  strategy: 'strategist-1',
};

// one profile can hold several jobs (engineer-1 scans, plans, chats and builds), so the UI names the job it is on
export const JOB: Record<string, string> = {
  'competitor-research': 'researching competitors',
  'social-research': 'listening to customers online',
  'risk-research': 'arguing why it could fail',
  'market-research': 'sizing the market',
  'product-strategy': 'shaping the product strategy',
  'builder-reply': 'chatting with you about the build',
  'customer-question': 'answering product questions',
  'customer-research': 'writing customer hypotheses',
  'customer-critique': 'critiquing the customer findings',
  'product-scan': 'scanning the product',
  'product-plan': 'planning the first version',
  'idea-build': 'building the first version',
  engineering: 'writing code',
  'product-critique': 'reviewing the code',
  verification: 'running the tests',
  strategy: 'writing the strategy',
};
const jobsOf = (name: string) => Object.entries(WORKER).filter(([, n]) => n === name).map(([cap]) => JOB[cap] ?? cap);

const TEAM_OF_PROFILE: Record<string, Team> = {
  'researcher-1': 'customer',
  'researcher-2': 'customer',
  'competitor-analyst': 'customer',
  'social-listener': 'customer',
  'devils-advocate': 'customer',
  'product-strategist': 'product',
  'customer-critic-1': 'customer',
  'engineer-1': 'product',
  'product-critic-1': 'product',
  'verifier-1': 'verification',
  'strategist-1': 'customer',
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

// raw API/tool errors are for logs; the founder gets one plain sentence (#39)
export function humanError(reason: string | null | undefined): string {
  const r = (reason ?? "").trim();
  if (!r) return "The agent stopped without saying why. It will be retried.";
  if (/longer than \d+ characters/i.test(r)) return "The agent wrote a reply too long for the Board. It was fixed and re-run.";
  if (/timed? ?out|ETIMEDOUT|ECONNRESET|fetch failed|network/i.test(r)) return "A network call timed out. The agent will retry.";
  if (/rate.?limit|429/i.test(r)) return "The model was rate-limited. The agent will retry.";
  if (/no (READY )?issue|no engineering issue/i.test(r)) return "The agent could not find the feature it was asked to build. It was re-queued.";
  const first = r.replace(/^(Error|Invalid request):\s*/i, "").split(/(?<=\.)\s|\n/)[0];
  return first.length > 140 ? `${first.slice(0, 137)}…` : first;
}

function column(t: BoardTask): Column {
  if (t.channel === 'decisions') return t.state === 'completed' || t.state === 'cancelled' ? 'done' : 'you';
  if (t.state === 'blocked' || t.state === 'failed') return 'you'; // stopped work needs a look
  if (t.state === 'claimed') return 'doing';
  if (t.state === 'completed' || t.state === 'cancelled') return 'done';
  return 'todo';
}

// a strategy decision reads as its recommendation, not the whole rationale (#42)
function strategyTitle(text: string) {
  const s = parseStrategy(text);
  return s ? `Strategy for ${s.hypothesisId}: ${s.label.toLowerCase()}` : null;
}

/** noise the founder should not see: cancelled tasks, and failures a later run of the same task already fixed */
export function visible(tasks: BoardTask[]): BoardTask[] {
  const live = tasks.filter((t) => t.state !== 'cancelled');
  const key = (t: BoardTask) => `${t.channel}|${t.labels.capability ?? ''}|${titleOf(t.text)}`;
  return live.filter(
    (t) => !['failed', 'blocked'].includes(t.state) || !live.some((u) => u !== t && key(u) === key(t) && u.state === 'completed' && u.createdAt > t.createdAt),
  );
}

export function toNote(t: BoardTask): Note {
  const team = TEAM_OF_CHANNEL[t.channel] ?? 'customer';
  const creatorTeam = t.createdBy === 'orchestrator' ? 'orchestrator' : t.createdBy ? TEAM_OF_PROFILE[t.createdBy] : undefined;
  const worked = t.state === 'claimed' || ['completed', 'failed'].includes(t.state);
  return {
    id: t.id,
    team,
    column: column(t),
    title: strategyTitle(t.text) ?? titleOf(t.text),
    capability: t.channel === 'decisions' && t.labels.capability !== 'founder-question' ? 'founder' : (t.labels.capability ?? ''),
    body: cleanBody(t.text),
    agent: t.claimedBy ?? (worked ? (WORKER[t.labels.capability ?? ''] ?? null) : null),
    from: creatorTeam && creatorTeam !== 'orchestrator' && creatorTeam !== team ? creatorTeam : null,
    state: t.state,
    result: t.state === 'failed' ? `Failed: ${humanError(t.reason)}` : t.state === 'blocked' ? `Blocked: ${t.blocked ?? ''}` : t.result,
    createdAt: t.createdAt,
  };
}

/** every finished task, grouped by the idea it belongs to, newest idea first */
export function doneByIdea(tasks: BoardTask[]): { ref: string; idea: string; notes: Note[] }[] {
  const groups = new Map<string, BoardTask[]>();
  for (const t of tasks) {
    const ref = refOf(t.text);
    if (!ref || t.state !== 'completed') continue;
    groups.set(ref, [...(groups.get(ref) ?? []), t]);
  }
  const ideaText = (ref: string) => tasks.map((t) => (refOf(t.text) === ref ? ideaOf(t.text) : null)).find(Boolean) ?? ref;
  return [...groups.entries()]
    .map(([ref, ts]) => ({ ref, idea: ideaText(ref), notes: ts.map(toNote).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) }))
    .sort((a, b) => (b.notes.at(-1)?.createdAt ?? '').localeCompare(a.notes.at(-1)?.createdAt ?? ''));
}

/** one idea and every task that grew out of it. no ref means a fresh, empty board */
export function boardView(tasks: BoardTask[], ref: string | null): BoardView {
  if (!ref) return { ref: null, idea: null, notes: [], handoffs: [], loops: [], agents: agents(tasks) };
  // builder-reply tasks are the engineer chat's plumbing; the chat shows them
  const mine = visible(tasks.filter((t) => refOf(t.text) === ref && t.labels.capability !== 'builder-reply'));
  const notes = mine.map(toNote).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const first = mine.filter((t) => ideaOf(t.text)).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
  const handoffs = notes
    .filter((n): n is Note & { from: Team | 'orchestrator' } => !!n.from && n.from !== 'orchestrator')
    .map((n) => ({ id: n.id, from: n.from, to: n.team, title: n.title, createdAt: n.createdAt }));
  return { ref, idea: first ? ideaOf(first.text) : null, notes, handoffs, loops: questionLoops(mine), agents: agents(tasks) };
}

const reOf = (text: string) => text.match(/^RE: (\S+)/m)?.[1] ?? null;

/** each product-plan task and the questions it waited for (they share the asking task's RE) */
export function questionLoops(tasks: BoardTask[]): QuestionLoop[] {
  return tasks
    .filter((t) => t.labels.capability === 'product-plan')
    .map((plan) => {
      const qs = tasks.filter((t) => t.labels.capability === 'customer-question' && reOf(t.text) === reOf(plan.text));
      const resumed: QuestionLoop['resumed'] = plan.state === 'completed' ? 'done' : ['claimed', 'failed', 'blocked'].includes(plan.state) ? 'resumed' : 'waiting';
      return { planId: plan.id, asked: qs.length, answered: qs.filter((q) => q.state === 'completed').length, resumed };
    });
}


/** every profile a worker runs as, working first. a profile is working only if it holds a live claim on the Board */
export function agents(tasks: BoardTask[]): Agent[] {
  const names = [...new Set([...Object.values(WORKER), ...tasks.map((t) => (t.state === 'claimed' ? t.claimedBy : null)).filter((n): n is string => !!n)])];
  return names
    .map((name) => {
      const t = tasks.find((x) => x.state === 'claimed' && x.claimedBy === name);
      return { name, team: TEAM_OF_PROFILE[name] ?? 'customer', jobs: jobsOf(name), task: t ? { id: t.id, title: strategyTitle(t.text) ?? titleOf(t.text), ref: refOf(t.text), job: JOB[t.labels.capability ?? ''] ?? 'working' } : null };
    })
    .sort((a, b) => Number(!!b.task) - Number(!!a.task));
}
