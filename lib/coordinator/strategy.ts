// #42 Strategy loop. When a stale block is raised, the coordinator asks strategist-1 how to respond.
// The strategist only advises: its output becomes a founder decision. It never changes strategy,
// unblocks work or edits issues by itself.
import { StrategyRecommendation, type SfTaskMeta } from '../domain/schemas';
import type { Action, CreateTask } from './actions';

/**
 * #66 Conflicts the coordinator asks the strategist about. Each is a founder decision the
 * coordinator already raised; the advice is attached to it, never acted on.
 */
export const ADVICE_TRIGGERS: { prefix: string; why: string }[] = [
  { prefix: 'stale:', why: 'was superseded' }, // new evidence contradicted the hypothesis (#42)
  { prefix: 'merge-refused:', why: 'blocked a merge' }, // the auto-merger refused a candidate (#45)
  { prefix: 'dead-letter:', why: 'kept failing' }, // repeated review/verification failures (#52)
];

/** One strategy task per conflict decision, and at most one per hypothesis and issue in a batch. */
export function strategyTasks(actions: Action[], knowledgeRevision: string): CreateTask[] {
  const seen = new Set<string>();
  return actions.flatMap((a): CreateTask[] => {
    if (a.kind !== 'decisionRequest' || !a.subject.hypothesisId) return [];
    const trigger = ADVICE_TRIGGERS.find((t) => a.id.startsWith(t.prefix));
    if (!trigger) return [];
    const key = `${a.subject.hypothesisId}|${a.subject.issueId ?? ''}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const meta: SfTaskMeta = {
      domain: 'customer',
      taskType: 'STRATEGY_EVALUATION',
      capability: 'strategy',
      knowledgePaths: ['workspace/customer-development/'],
      knowledgeRevision,
      authorizationRef: undefined,
      attempt: 0,
    };
    // stale ids keep their #42 form so existing boards don't get a second task
    const id = trigger.prefix === 'stale:' ? `strategy:${a.id.slice('stale:'.length)}` : `strategy:${a.id}`;
    const what = trigger.prefix === 'stale:' ? `${a.subject.hypothesisId} was superseded` : `${a.subject.issueId ?? a.subject.hypothesisId} ${trigger.why}`;
    return [{
      kind: 'createTask',
      id,
      channel: 'customer-development',
      text: `Strategy: ${what}${trigger.prefix === 'stale:' && a.subject.issueId ? ` and ${a.subject.issueId} is blocked` : ''}. Recommend how the founder should respond.\nHYPOTHESIS: ${a.subject.hypothesisId}${a.subject.issueId ? `\nISSUE: ${a.subject.issueId}` : ''}\nDECISION: ${a.id}`,
      labels: { capability: 'strategy', step: 'strategy' },
      forProfile: 'strategist-1',
      meta,
    }];
  });
}

/** The actions plus a strategist task for each conflict decision among them. */
export const withAdvice = (actions: Action[], knowledgeRevision: string): Action[] => [...actions, ...strategyTasks(actions, knowledgeRevision)];

/** Advice may only ask the founder or be refused. Anything else would let a model change state. */
export const ADVISORY_KINDS = new Set<Action['kind']>(['decisionRequest', 'reject']);
export function advisoryOnly(actions: Action[]): Action[] {
  const bad = actions.filter((a) => !ADVISORY_KINDS.has(a.kind));
  if (bad.length) throw new Error(`strategy advice tried to ${bad.map((a) => a.kind).join(', ')}; advice can only reach the founder`);
  return actions;
}

/** The strategist's validated output becomes a founder decision, never a state change. */
export function onStrategy(input: { taskId: string; hypothesisId: string; rec: unknown; knownEvidenceIds: string[]; aboutDecision?: string }): Action[] {
  return advisoryOnly(strategyDecision(input));
}

function strategyDecision(input: { taskId: string; hypothesisId: string; rec: unknown; knownEvidenceIds: string[]; aboutDecision?: string }): Action[] {
  const parsed = StrategyRecommendation.safeParse(input.rec);
  if (!parsed.success) return [{ kind: 'reject', subject: input.taskId, reason: `invalid strategy recommendation: ${parsed.error.issues[0]?.message}` }];
  const r = parsed.data;
  const known = new Set(input.knownEvidenceIds);
  const unknown = [...r.supportingEvidenceIds, ...r.contradictingEvidenceIds].filter((id) => !known.has(id));
  if (unknown.length) return [{ kind: 'reject', subject: input.taskId, reason: `cites unknown evidence: ${unknown.join(', ')}` }];
  if (!r.supportingEvidenceIds.length || !r.contradictingEvidenceIds.length) {
    return [{ kind: 'reject', subject: input.taskId, reason: 'a recommendation must cite evidence on both sides' }];
  }
  return [{
    kind: 'decisionRequest',
    id: `strategy-rec:${input.taskId}`,
    subject: { hypothesisId: input.hypothesisId, issueId: r.affectedIssues[0] },
    text:
      `Strategy for ${input.hypothesisId} (strategist-1)${input.aboutDecision ? `, advice on decision ${input.aboutDecision}` : ''}: ${r.recommendation}. ${r.rationale}\n` +
      `For: ${r.supportingEvidenceIds.join(', ')}. Against: ${r.contradictingEvidenceIds.join(', ')}.\n` +
      (r.alternatives.length ? `Alternatives: ${r.alternatives.join(' | ')}.\n` : '') +
      (r.affectedIssues.length ? `Affects: ${r.affectedIssues.join(', ')}.\n` : '') +
      `Next experiment: ${r.nextExperiment}\nThis is advice only. Nothing changes until you decide` +
      (r.recommendation === 'PROPOSE_PIVOT' ? ': a pivot is never applied automatically.' : '.'),
  }];
}
