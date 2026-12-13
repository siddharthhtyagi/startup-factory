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
