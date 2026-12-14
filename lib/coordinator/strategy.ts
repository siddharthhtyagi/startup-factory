// #42 Strategy loop. When a stale block is raised, the coordinator asks strategist-1 how to respond.
// The strategist only advises: its output becomes a founder decision. It never changes strategy,
// unblocks work or edits issues by itself.
import { StrategyRecommendation, type SfTaskMeta } from '../domain/schemas';
import type { Action, CreateTask } from './actions';

/** One strategy task per stale decision the actions raise (same deterministic id scheme). */
export function strategyTasks(actions: Action[], knowledgeRevision: string): CreateTask[] {
  return actions.flatMap((a): CreateTask[] => {
    if (a.kind !== 'decisionRequest' || !a.id.startsWith('stale:') || !a.subject.hypothesisId) return [];
    const meta: SfTaskMeta = {
      domain: 'customer',
      taskType: 'STRATEGY_EVALUATION',
      capability: 'strategy',
      knowledgePaths: ['workspace/customer-development/'],
      knowledgeRevision,
      authorizationRef: undefined,
      attempt: 0,
    };
    return [{
      kind: 'createTask',
      id: `strategy:${a.id.slice('stale:'.length)}`,
      channel: 'customer-development',
      text: `Strategy: ${a.subject.hypothesisId} was superseded${a.subject.issueId ? ` and ${a.subject.issueId} is blocked` : ''}. Recommend how the founder should respond.\nHYPOTHESIS: ${a.subject.hypothesisId}${a.subject.issueId ? `\nISSUE: ${a.subject.issueId}` : ''}`,
      labels: { capability: 'strategy', step: 'strategy' },
      forProfile: 'strategist-1',
      meta,
    }];
  });
}

/** The strategist's validated output becomes a founder decision, never a state change. */
export function onStrategy(input: { taskId: string; hypothesisId: string; rec: unknown; knownEvidenceIds: string[] }): Action[] {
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
      `Strategy for ${input.hypothesisId} (strategist-1): ${r.recommendation}.\n${r.rationale}\n` +
      `For: ${r.supportingEvidenceIds.join(', ')}. Against: ${r.contradictingEvidenceIds.join(', ')}.\n` +
      (r.alternatives.length ? `Alternatives: ${r.alternatives.join(' | ')}.\n` : '') +
      (r.affectedIssues.length ? `Affects: ${r.affectedIssues.join(', ')}.\n` : '') +
      `Next experiment: ${r.nextExperiment}\nThis is advice only. Nothing changes until you decide.`,
  }];
}
