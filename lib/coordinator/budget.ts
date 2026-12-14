// #68 Budgets, duplicate and loop detection. Every task an agent's work would create passes
// through guardTasks before it reaches the Board. Pure and deterministic: no LLM, no I/O.
import type { Action, CreateTask } from './actions';

export type Limits = {
  /** Tasks created by workers for one idea. */
  maxTasksPerIdea: number;
  /** Agent-proposed hops below a founder or seeded task. */
  maxDepth: number;
  /** Estimated cost units (see COST) per idea, and across all ideas per UTC day. */
  maxCostPerIdea: number;
  maxCostPerDay: number;
  /** Text similarity (0..1) above which a new task is merged into an open one. */
  similarity: number;
};

export const DEFAULT_LIMITS: Limits = { maxTasksPerIdea: 25, maxDepth: 3, maxCostPerIdea: 60, maxCostPerDay: 300, similarity: 0.6 };

/**
 * Estimated cost per task, in units (roughly one model session = 1). These are estimates set
 * here, not measured tokens: the Droid SDK result isn't metered yet.
 */
export const COST: Record<string, number> = {
  engineering: 5,
  verification: 3,
  'product-critique': 2,
  'competitor-research': 3,
  'social-research': 3,
  'risk-research': 2,
  'market-research': 2,
};
export const costOf = (capability: string) => COST[capability] ?? 1;

/** The coordinator's fixed lifecycle steps. They follow a rule, not a proposal, so they add no depth. */
export const LIFECYCLE = new Set(['customer-critique', 'engineering', 'product-critique', 'verification', 'strategy']);

export type Ledger = {
  ideas: Record<string, { tasks: number; cost: number }>;
  days: Record<string, number>;
  /** depth of each task this guard let through, by its task id */
  depth: Record<string, number>;
  /** fingerprints of refused proposals: a repeat is refused as a loop */
  refused: string[];
};
export const emptyLedger = (): Ledger => ({ ideas: {}, days: {}, depth: {}, refused: [] });

export type OpenTask = { id: string; capability: string; text: string; ref?: string; hypothesis?: string };

export type Guarded = {
  actions: Action[];
  ledger: Ledger;
  outcomes: { id: string; outcome: 'created' | 'merged' | 'refused'; reason?: string; into?: string }[];
};

const STOP = new Set('a an and are as at be by can do does for from has have how i in is it its of on or our the their them they this to was we what when which who why will with you your'.split(' '));

/** Words of the task's human text (first paragraph, no data fences or bookkeeping lines). */
export function words(text: string): Set<string> {
  const body = text.replace(/```[\s\S]*?```/g, '').replace(/^(REF|RE|IDEA|HYPOTHESIS): .*$/gm, '').trim().split(/\n\s*\n/)[0] ?? '';
  return new Set(
    body
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1 && !STOP.has(w))
      .map((w) => w.replace(/(ing|ed|es|s)$/, '')),
  );
}

export function similarity(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / (x.size + y.size - shared);
}

const hypothesisKey = (t: CreateTask) => (t.meta.authorizationRef ? `${t.meta.authorizationRef.hypothesisId}v${t.meta.authorizationRef.version}` : undefined);

/** Same capability and same words (order-free): what makes two proposals "the same" for loop detection. */
export const fingerprint = (t: { capability: string; text: string }) => `${t.capability}|${[...words(t.text)].sort().join(' ')}`;

/**
 * Near-duplicate of an open task for the same idea: same capability and either the same
 * authorizing hypothesis version (structured key) or similar text.
 */
export function findDuplicate(t: CreateTask, open: OpenTask[], ref: string | undefined, limits: Limits): OpenTask | undefined {
  const key = hypothesisKey(t);
  return open.find(
    (o) =>
      o.capability === t.labels.capability &&
      o.ref === ref &&
      // when both name an authorizing hypothesis version, that key alone decides (v1 vs v2 are different work)
      (key !== undefined && o.hypothesis !== undefined ? o.hypothesis === key : similarity(o.text, t.text) >= limits.similarity),
  );
}

export function guardTasks(input: {
  actions: Action[];
  /** the idea the tasks belong to (REF), if any */
  ref?: string;
  /** the Board task whose work produced these actions; excluded from duplicate checks */
  parentTaskId?: string;
  openTasks: OpenTask[];
  ledger: Ledger;
  today: string; // YYYY-MM-DD, UTC
  limits?: Limits;
}): Guarded {
  const limits = input.limits ?? DEFAULT_LIMITS;
  const ledger: Ledger = structuredClone(input.ledger);
  const idea = input.ref ?? '(no idea)';
  const parentDepth = input.parentTaskId ? (ledger.depth[input.parentTaskId] ?? 0) : 0;
  const open = input.openTasks.filter((o) => o.id !== input.parentTaskId);
  const outcomes: Guarded['outcomes'] = [];
  const actions: Action[] = [];

  for (const a of input.actions) {
    if (a.kind !== 'createTask') {
      actions.push(a);
      continue;
    }
    const spent = ledger.ideas[idea] ?? { tasks: 0, cost: 0 };
    const cost = costOf(a.labels.capability);
    const depth = input.parentTaskId ? parentDepth + (LIFECYCLE.has(a.labels.capability) ? 0 : 1) : 0;
    const fp = fingerprint({ capability: a.labels.capability, text: a.text });

    const refuse = (reason: string) => {
      if (!ledger.refused.includes(fp)) ledger.refused.push(fp);
      outcomes.push({ id: a.id, outcome: 'refused', reason });
      actions.push({ kind: 'reject', subject: a.id, reason });
    };

    // loop first: a proposal the guard refused before is refused again, whatever the budget says now
    if (ledger.refused.includes(fp)) { refuse('repeats a refused proposal'); continue; }

    const dup = findDuplicate(a, open, input.ref, limits);
    if (dup) {
      outcomes.push({ id: a.id, outcome: 'merged', into: dup.id });
      actions.push({ kind: 'noteOnTask', taskId: dup.id, text: `Merged a near-duplicate proposal into this task:\n${a.text.split('\n\n')[0]}` });
      continue;
    }

    if (depth > limits.maxDepth) { refuse(`depth ${depth} exceeds limit ${limits.maxDepth}`); continue; }
    if (spent.tasks + 1 > limits.maxTasksPerIdea) { refuse(`idea budget: ${limits.maxTasksPerIdea} tasks already created`); continue; }
    if (spent.cost + cost > limits.maxCostPerIdea) { refuse(`idea budget: cost ${spent.cost} + ${cost} exceeds ${limits.maxCostPerIdea}`); continue; }
    const day = ledger.days[input.today] ?? 0;
    if (day + cost > limits.maxCostPerDay) { refuse(`daily budget: cost ${day} + ${cost} exceeds ${limits.maxCostPerDay}`); continue; }

    ledger.ideas[idea] = { tasks: spent.tasks + 1, cost: spent.cost + cost };
    ledger.days[input.today] = day + cost;
    ledger.depth[a.id] = depth;
    // later tasks in the same batch see this one as open
    open.push({ id: a.id, capability: a.labels.capability, text: a.text, ref: input.ref, hypothesis: hypothesisKey(a) });
    outcomes.push({ id: a.id, outcome: 'created' });
    actions.push(a);
  }
  return { actions, ledger, outcomes };
}

/** Limits from the environment, falling back to the defaults. Bad values are refused loudly. */
export function limitsFromEnv(env: Record<string, string | undefined>): Limits {
  const num = (name: string, fallback: number) => {
    const raw = env[name];
    if (raw === undefined || raw === '') return fallback;
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) throw new Error(`${name} must be a positive number, got "${raw}"`);
    return n;
  };
  return {
    maxTasksPerIdea: num('SF_MAX_TASKS_PER_IDEA', DEFAULT_LIMITS.maxTasksPerIdea),
    maxDepth: num('SF_MAX_DEPTH', DEFAULT_LIMITS.maxDepth),
    maxCostPerIdea: num('SF_MAX_COST_PER_IDEA', DEFAULT_LIMITS.maxCostPerIdea),
    maxCostPerDay: num('SF_MAX_COST_PER_DAY', DEFAULT_LIMITS.maxCostPerDay),
    similarity: num('SF_DUPLICATE_SIMILARITY', DEFAULT_LIMITS.similarity),
  };
}
