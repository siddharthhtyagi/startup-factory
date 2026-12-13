import { describe, expect, it } from 'vitest';
import type { EngineeringIssue, Hypothesis } from '../domain/schemas';
import type { Action } from './actions';
import { onVerification } from './rules';
import { findStaleIssues, onFounderDecision, onHypothesisSuperseded } from './stale';

const SHA = 'c'.repeat(40);
const h1v1: Hypothesis = {
  id: 'H-1', version: 1, claim: 'Store managers lose time re-reading reviewed incidents', segment: 'store managers',
  supportingEvidenceIds: ['E-A1'], contradictingEvidenceIds: [], status: 'SUPPORTED', author: 'researcher-1',
};
const h1v2: Hypothesis = { ...h1v1, version: 2, status: 'CONTRADICTED', contradictingEvidenceIds: ['E-B1', 'E-B2'] };
const h2v1: Hypothesis = { ...h1v1, id: 'H-2', claim: 'Managers want weekly summaries' };

const issue = (id: string, over: Partial<EngineeringIssue> = {}): EngineeringIssue => ({
  id, type: 'FEATURE', title: `feature ${id}`, acceptanceCriteria: ['ac'], authorizedBy: { hypothesisId: 'H-1', version: 1 },
  status: 'AWAITING_APPROVAL', attempt: 0, candidateSha: SHA, ...over,
});
const verified = issue('I-1'); // tests already passed
const inFlight = issue('I-2', { status: 'VERIFYING' });
const unrelated = issue('I-3', { authorizedBy: { hypothesisId: 'H-2', version: 1 } });
const bug = issue('I-4', { type: 'BUG', authorizedBy: undefined });
const done = issue('I-5', { status: 'APPROVED' });
const all = [verified, inFlight, unrelated, bug, done];
const openTaskIds = { 'I-1': ['T-verify-1'], 'I-2': ['T-verify-2'], 'I-3': ['T-verify-3'], 'I-4': ['T-eng-4'] };
const touched = (actions: Action[]) =>
  new Set(actions.flatMap((a) => (a.kind === 'upsertIssue' ? [a.issue.id] : a.kind === 'blockTask' ? [a.taskId] : [])));

describe('stale authorization (#13)', () => {
  it('stale blocks merge: a verified candidate authorized by H-1 v1 is BLOCKED when v2 is CONTRADICTED', () => {
    const out = onHypothesisSuperseded({ newer: h1v2, issues: all, openTaskIds });
    expect(out).toContainEqual({ kind: 'blockTask', taskId: 'T-verify-1', reason: 'authorization stale: H-1 v1 superseded by v2' });
    const up = out.find((a) => a.kind === 'upsertIssue' && a.issue.id === 'I-1');
    expect(up).toMatchObject({ issue: { status: 'BLOCKED', blockedFrom: 'AWAITING_APPROVAL', blockedReason: 'authorization stale: H-1 v1 superseded by v2' } });
    expect(out.find((a) => a.kind === 'decisionRequest' && a.subject.issueId === 'I-1')).toMatchObject({ text: expect.stringContaining('already passed tests') });
  });

  it('also blocks in-flight candidates of the same hypothesis', () => {
    expect(touched(onHypothesisSuperseded({ newer: h1v2, issues: all, openTaskIds }))).toContain('I-2');
  });

  it('unrelated work unaffected: other hypotheses, bugs and settled issues are untouched', () => {
    const t = touched(onHypothesisSuperseded({ newer: h1v2, issues: all, openTaskIds }));
    for (const id of ['I-3', 'T-verify-3', 'I-4', 'T-eng-4', 'I-5']) expect(t.has(id)).toBe(false);
    expect(findStaleIssues(h1v2, all).map((i) => i.id)).toEqual(['I-1', 'I-2']);
  });

  it('any judged newer version invalidates (REVISE, SUPPORTED); a PROPOSED one does not yet', () => {
    expect(findStaleIssues({ ...h1v2, status: 'REVISE' }, all)).toHaveLength(2);
    expect(findStaleIssues({ ...h1v2, status: 'SUPPORTED' }, all)).toHaveLength(2);
    expect(onHypothesisSuperseded({ newer: { ...h1v2, status: 'PROPOSED' }, issues: all, openTaskIds })).toEqual([]);
  });

  it('is idempotent: re-running on already-BLOCKED issues adds nothing', () => {
    const blocked = all.map((i) => (i.id === 'I-1' || i.id === 'I-2' ? { ...i, status: 'BLOCKED' as const } : i));
    expect(onHypothesisSuperseded({ newer: h1v2, issues: blocked, openTaskIds })).toEqual([]);
  });

  it('a verification that lands after v2 is blocked too (passed tests, stale authorization)', () => {
    const out = onVerification({ issue: inFlight, result: { sha: SHA, command: 'npx vitest run tests/acceptance', exitCode: 0, output: 'ok', timestamp: '2026-12-13T21:30:00Z' }, hypotheses: [h1v1, h1v2], knowledgeRevision: SHA });
    expect(out[0]).toMatchObject({ issue: { status: 'BLOCKED', blockedFrom: 'AWAITING_APPROVAL' } });
  });

  describe('founder decision', () => {
    const blocked = { ...verified, status: 'BLOCKED' as const, blockedFrom: 'AWAITING_APPROVAL' as const, blockedReason: 'authorization stale: H-1 v1 superseded by v2' };

    it('approve re-authorizes at v2 and restores the candidate to AWAITING_APPROVAL', () => {
      const out = onFounderDecision({ issue: blocked, decision: 'approve', hypotheses: [h1v1, h1v2, h2v1], openTaskIds: ['T-verify-1'] });
      expect(out).toEqual([
        { kind: 'unblockTask', taskId: 'T-verify-1' },
        { kind: 'upsertIssue', issue: expect.objectContaining({ status: 'AWAITING_APPROVAL', authorizedBy: { hypothesisId: 'H-1', version: 2 }, blockedReason: undefined }) },
      ]);
    });

    it('reject cancels its tasks and marks the issue REJECTED', () => {
      const out = onFounderDecision({ issue: blocked, decision: 'reject', hypotheses: [h1v1, h1v2], openTaskIds: ['T-verify-1'], note: 'alerts are wrong, not hard to filter' });
      expect(out[0]).toMatchObject({ kind: 'cancelTask', taskId: 'T-verify-1' });
      expect(out[1]).toMatchObject({ issue: { status: 'REJECTED', blockedReason: expect.stringContaining('alerts are wrong') } });
    });

    it('refuses to decide on an issue that is not blocked', () => {
      expect(onFounderDecision({ issue: verified, decision: 'approve', hypotheses: [h1v2], openTaskIds: [] })[0]).toMatchObject({ kind: 'reject' });
    });
  });
});
