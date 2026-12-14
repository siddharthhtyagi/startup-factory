import { describe, expect, it } from 'vitest';
import { onStrategy, strategyTasks } from './strategy';
import type { Action } from './actions';

const stale: Action = { kind: 'decisionRequest', id: 'stale:I-1:H-1:v3', text: 'x', subject: { issueId: 'I-1', hypothesisId: 'H-1' } };
const rec = {
  recommendation: 'PROPOSE_PIVOT', rationale: 'The pain moved from reviewed-state to false alarms.',
  supportingEvidenceIds: ['E-B1', 'E-B2'], contradictingEvidenceIds: ['E-A1'],
  alternatives: ['Keep the filter, add alarm tuning'], affectedIssues: ['I-1'], nextExperiment: 'Interview 3 shift leads about alarm noise.',
};

describe('strategy loop (#42)', () => {
  it('a stale decision gets exactly one strategist task, for strategist-1', () => {
    const t = strategyTasks([stale, { kind: 'decisionRequest', id: 'research:H-1:v1', text: 'y', subject: { hypothesisId: 'H-1' } }], 'rev');
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ id: 'strategy:I-1:H-1:v3', forProfile: 'strategist-1', labels: { capability: 'strategy' } });
  });
  it('a valid recommendation becomes a founder decision and nothing else (advice only)', () => {
    const out = onStrategy({ taskId: 'T1', hypothesisId: 'H-1', rec, knownEvidenceIds: ['E-A1', 'E-B1', 'E-B2'] });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: 'decisionRequest' });
    expect((out[0] as { text: string }).text).toMatch(/PROPOSE_PIVOT[\s\S]*For: E-B1, E-B2\. Against: E-A1/);
  });
  it('rejects invented evidence ids, one-sided citations and invalid shapes', () => {
    expect(onStrategy({ taskId: 'T1', hypothesisId: 'H-1', rec, knownEvidenceIds: ['E-A1'] })[0]).toMatchObject({ kind: 'reject' });
    expect(onStrategy({ taskId: 'T1', hypothesisId: 'H-1', rec: { ...rec, contradictingEvidenceIds: [] }, knownEvidenceIds: ['E-A1', 'E-B1', 'E-B2'] })[0]).toMatchObject({ kind: 'reject' });
    expect(onStrategy({ taskId: 'T1', hypothesisId: 'H-1', rec: { ...rec, recommendation: 'GIVE_UP' }, knownEvidenceIds: [] })[0]).toMatchObject({ kind: 'reject' });
  });
});

import type { EngineeringIssue, Hypothesis } from '../domain/schemas';
import { DEFAULT_TARGET } from '../target';
import { onMergeCheck } from './merge';
import { onProductReview } from './rules';
import { ADVICE_TRIGGERS, advisoryOnly, withAdvice } from './strategy';

describe('coordinator advisor (#66)', () => {
  const SHA = 'c'.repeat(40);
  const h1: Hypothesis = { id: 'H-1', version: 1, claim: 'c', segment: 's', supportingEvidenceIds: ['E-A1', 'E-A2'], contradictingEvidenceIds: [], status: 'SUPPORTED', author: 'researcher-1' };
  const h1v2 = { ...h1, version: 2, status: 'CONTRADICTED' as const };
  const issue: EngineeringIssue = {
    id: 'I-1', type: 'FEATURE', title: 'Filter', acceptanceCriteria: ['x'], authorizedBy: { hypothesisId: 'H-1', version: 1 },
    status: 'AWAITING_APPROVAL', attempt: 0, candidateSha: SHA,
  };
  const mergeInput = {
    issue, hypotheses: [h1, h1v2], changedPaths: ['demo-product/a.ts'], target: DEFAULT_TARGET,
    verdict: { sha: SHA, overall: 'VERIFIED' as const, customer_validation: 'PENDING' as const, exitCode: 0, criteria: [], reasons: [], summary_for_founder: '' },
    critic: { required: true, review: { sha: SHA, decision: 'APPROVE' as const } },
  };
  const known = ['E-A1', 'E-B1', 'E-B2'];

  it('conflicts beyond stale blocks ask for advice: merge refusals and repeated failures', () => {
    expect(ADVICE_TRIGGERS.map((t) => t.prefix)).toEqual(['stale:', 'merge-refused:', 'dead-letter:']);
    const refused = onMergeCheck(mergeInput);
    const [t] = withAdvice(refused.actions, 'rev').filter((a) => a.kind === 'createTask');
    expect(t).toMatchObject({ id: `strategy:merge-refused:I-1:${SHA}`, forProfile: 'strategist-1' });
    expect(t.kind === 'createTask' && t.text).toContain(`DECISION: merge-refused:I-1:${SHA}`);

    // three failed product reviews -> dead letter -> advice
    const review = { issueId: 'I-1', sha: SHA, decision: 'REJECT' as const, criteria: [], scopeViolations: [], risks: [], critic: 'product-critic-1' as const };
    const dead = withAdvice(onProductReview({ issue: { ...issue, status: 'REVIEWING', attempt: 2 }, review, knowledgeRevision: 'rev' }), 'rev');
    expect(dead.find((a) => a.kind === 'createTask')).toMatchObject({ id: 'strategy:dead-letter:I-1', text: expect.stringContaining('I-1 kept failing') });
  });

  it('one strategist task per hypothesis and issue in a batch', () => {
    const a: Action = { kind: 'decisionRequest', id: 'stale:I-1:H-1:v2', text: '', subject: { issueId: 'I-1', hypothesisId: 'H-1' } };
    const b: Action = { ...a, id: 'merge-refused:I-1:x' };
    expect(strategyTasks([a, b], 'rev')).toHaveLength(1);
  });

  it('the advice is attached to the decision it is about, and a pivot is never applied automatically', () => {
    const [d] = onStrategy({ taskId: 'T1', hypothesisId: 'H-1', rec, knownEvidenceIds: known, aboutDecision: 'stale:I-1:H-1:v3' });
    expect(d.kind === 'decisionRequest' && d.text).toContain('advice on decision stale:I-1:H-1:v3: PROPOSE_PIVOT');
    expect(d.kind === 'decisionRequest' && d.text).toContain('a pivot is never applied automatically');
  });

  it.each(['PERSEVERE', 'INVESTIGATE', 'ADJUST_ROADMAP', 'PROPOSE_PIVOT'])('advice cannot change a merge or block outcome (%s)', (recommendation) => {
    const before = onMergeCheck(mergeInput);
    expect(before).toMatchObject({ merge: false, state: 'merge_refused_stale' });

    const advice = onStrategy({ taskId: 'T1', hypothesisId: 'H-1', rec: { ...rec, recommendation }, knownEvidenceIds: known });
    // only a founder decision: no issue update, unblock, cancel, new task or merge
    expect(advice.map((a) => a.kind)).toEqual(['decisionRequest']);

    // the coordinator's inputs are untouched, so re-running the gate gives the same answer
    expect(onMergeCheck(mergeInput)).toEqual(before);
  });

  it('advisoryOnly refuses anything that would change state', () => {
    expect(() => advisoryOnly([{ kind: 'unblockTask', taskId: 'x' }])).toThrow(/advice tried to unblockTask/);
    expect(() => advisoryOnly([{ kind: 'mergeCandidate', issueId: 'I-1', sha: SHA, into: 'product', gates: [] }])).toThrow(/mergeCandidate/);
    expect(advisoryOnly([{ kind: 'reject', subject: 'x', reason: 'y' }])).toHaveLength(1);
  });
});
