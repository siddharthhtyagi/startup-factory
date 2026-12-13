import { describe, expect, it } from 'vitest';
import type { EngineeringIssue, Hypothesis } from '../domain/schemas';
import { DEFAULT_TARGET } from '../target';
import type { VerificationReport } from '../verification/verdict';
import { mergeGates, onMergeCheck, onMerged, type MergeInput } from './merge';
import { MAX_ATTEMPTS } from './rules';

const SHA = 'c'.repeat(40);
const h1: Hypothesis = {
  id: 'H-1', version: 1, claim: 'c', segment: 's', supportingEvidenceIds: ['E-A1', 'E-A2'], contradictingEvidenceIds: [], status: 'SUPPORTED', author: 'researcher-1',
};
const h1v2 = { ...h1, version: 2, status: 'CONTRADICTED' as const, contradictingEvidenceIds: ['E-B1'] };
const issue = (over: Partial<EngineeringIssue> = {}): EngineeringIssue => ({
  id: 'I-1', type: 'FEATURE', title: 'Filter to unreviewed', acceptanceCriteria: ['x'],
  authorizedBy: { hypothesisId: 'H-1', version: 1 }, status: 'AWAITING_APPROVAL', attempt: 0, candidateSha: SHA, ...over,
});
const verified = (over: Partial<VerificationReport> = {}): VerificationReport => ({
  sha: SHA, overall: 'VERIFIED', customer_validation: 'PENDING', exitCode: 0, criteria: [], reasons: [], summary_for_founder: '', ...over,
});
const ok: MergeInput = {
  issue: issue(), hypotheses: [h1], verdict: verified(), critic: { required: false }, changedPaths: ['demo-product/src/incidents.ts'], target: DEFAULT_TARGET,
};
const failedGates = (i: MergeInput) => mergeGates(i).filter((g) => !g.ok).map((g) => g.gate);

describe('auto-merge gate (#45)', () => {
  it('merges a fresh, verified, in-scope candidate into the integration branch, never main', () => {
    const d = onMergeCheck(ok);
    expect(d).toMatchObject({ merge: true, state: 'merged' });
    expect(d.actions).toMatchObject([{ kind: 'mergeCandidate', issueId: 'I-1', sha: SHA, into: 'product' }]);
    expect(d.gates.find((g) => g.gate === 'critic')?.reason).toBe('skipped: no product critic configured');
  });

  // each gate refuses on its own
  it('fresh: a stale candidate that passed every test is refused', () => {
    const d = onMergeCheck({ ...ok, hypotheses: [h1, h1v2] });
    expect(failedGates({ ...ok, hypotheses: [h1, h1v2] })).toEqual(['fresh']);
    expect(d).toMatchObject({ merge: false, state: 'merge_refused_stale' });
    expect(d.actions.map((a) => a.kind)).toEqual(['reject', 'upsertIssue', 'decisionRequest']);
    expect(d.actions[1]).toMatchObject({ issue: { status: 'BLOCKED', blockedReason: 'merge refused: fresh: authorization stale: H-1 v1 superseded by v2' } });
    expect(d.actions[2]).toMatchObject({ kind: 'decisionRequest', text: expect.stringContaining('customer evidence behind it changed') });
  });
  it('critic: required but missing, for another sha, or not APPROVE', () => {
    expect(failedGates({ ...ok, critic: { required: true } })).toEqual(['critic']);
    expect(failedGates({ ...ok, critic: { required: true, review: { sha: 'd'.repeat(40), decision: 'APPROVE' } } })).toEqual(['critic']);
    expect(failedGates({ ...ok, critic: { required: true, review: { sha: SHA, decision: 'REQUEST_CHANGES' } } })).toEqual(['critic']);
    expect(failedGates({ ...ok, critic: { required: true, review: { sha: SHA, decision: 'APPROVE' } } })).toEqual([]);
  });
  it('verified: missing, for another sha, or not VERIFIED', () => {
    expect(failedGates({ ...ok, verdict: undefined })).toEqual(['verified']);
    expect(failedGates({ ...ok, verdict: verified({ sha: 'd'.repeat(40) }) })).toEqual(['verified']);
    expect(failedGates({ ...ok, verdict: verified({ overall: 'INCOMPLETE', reasons: ['no trusted test mapped to: x'] }) })).toEqual(['verified']);
  });
  it('scope: diff outside product_path or empty', () => {
    expect(failedGates({ ...ok, changedPaths: ['demo-product/a.ts', 'tests/acceptance/filter.test.ts'] })).toEqual(['scope']);
    expect(failedGates({ ...ok, changedPaths: [] })).toEqual(['scope']);
  });
  it('attempts: at the cap', () => {
    expect(failedGates({ ...ok, issue: issue({ attempt: MAX_ATTEMPTS }) })).toEqual(['attempts']);
    expect(failedGates({ ...ok, issue: issue({ attempt: MAX_ATTEMPTS - 1 }) })).toEqual([]);
  });

  it('lists every failed gate in the refusal, and a non-stale refusal is plain merge_refused', () => {
    const d = onMergeCheck({ ...ok, verdict: undefined, changedPaths: [] });
    expect(d.state).toBe('merge_refused');
    expect(d.actions[0]).toMatchObject({ reason: `merge refused: verified: no verification for ccccccc; scope: empty diff` });
  });

  it('unrelated fresh candidates still merge while another hypothesis goes stale', () => {
    const h2: Hypothesis = { ...h1, id: 'H-2' };
    const other = { ...ok, issue: issue({ id: 'I-2', authorizedBy: { hypothesisId: 'H-2', version: 1 } }), hypotheses: [h1, h1v2, h2] };
    expect(onMergeCheck(other).merge).toBe(true);
    expect(onMergeCheck({ ...ok, hypotheses: [h1, h1v2, h2] }).merge).toBe(false);
  });

  it('records the merge sha', () => {
    expect(onMerged({ issue: issue(), mergeSha: 'e'.repeat(40), into: 'product' })).toMatchObject([{ issue: { status: 'MERGED', mergedSha: 'e'.repeat(40) } }]);
  });
});
