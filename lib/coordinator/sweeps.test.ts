import { describe, expect, it } from 'vitest';
import type { EngineeringIssue, Evidence, Hypothesis } from '../domain/schemas';
import { evidenceSweep, latestJudged, leaseSweep, staleWorkSweep, strategyReview, unweighedEvidence } from './sweeps';

const SHA = 'c'.repeat(40);
const REV = 'a'.repeat(40);
const h1v1: Hypothesis = {
  id: 'H-1', version: 1, claim: 'Store teams cannot tell new incidents from reviewed ones', segment: 'store managers',
  supportingEvidenceIds: ['E-A1', 'E-A2'], contradictingEvidenceIds: [], status: 'SUPPORTED', author: 'researcher-1',
};
const h1v2: Hypothesis = { ...h1v1, version: 2, status: 'REVISE', contradictingEvidenceIds: ['E-B1'] };
const ev = (id: string, source: string, segment = 'store managers'): Evidence => ({ id, source, segment, collected: '2026-12-13', synthetic: true, text: `${id} text` });
const evidence = [ev('E-A1', 'interview: alice'), ev('E-A2', 'interview: bob'), ev('E-B1', 'interview: carol')];
const issue = (id: string, over: Partial<EngineeringIssue> = {}): EngineeringIssue => ({
  id, type: 'FEATURE', title: `feature ${id}`, acceptanceCriteria: ['ac'], authorizedBy: { hypothesisId: 'H-1', version: 1 },
  status: 'AWAITING_APPROVAL', attempt: 0, candidateSha: SHA, ...over,
});

describe('stale-work sweep (#65)', () => {
  it('blocks a verified candidate whose hypothesis changed overnight, with no critique event to trigger it', () => {
    const out = staleWorkSweep({ hypotheses: [h1v1, h1v2], issues: [issue('I-1')], openTaskIds: { 'I-1': ['T-1'] } });
    expect(out.actions).toContainEqual({ kind: 'blockTask', taskId: 'T-1', reason: 'authorization stale: H-1 v1 superseded by v2' });
    expect(out.actions.find((a) => a.kind === 'upsertIssue')).toMatchObject({ issue: { id: 'I-1', status: 'BLOCKED' } });
    expect(out.actions.some((a) => a.kind === 'decisionRequest')).toBe(true);
    expect(out.summary).toContain('blocked 1 of 1');
  });

  it('is idempotent: a second run over the blocked issue does nothing', () => {
    const first = staleWorkSweep({ hypotheses: [h1v1, h1v2], issues: [issue('I-1')], openTaskIds: {} });
    const blocked = first.actions.flatMap((a) => (a.kind === 'upsertIssue' ? [a.issue] : []));
    expect(staleWorkSweep({ hypotheses: [h1v1, h1v2], issues: blocked, openTaskIds: {} }).actions).toEqual([]);
  });

  it('ignores a newer version still PROPOSED, and current authorizations', () => {
    const proposed = { ...h1v2, status: 'PROPOSED' as const };
    expect(staleWorkSweep({ hypotheses: [h1v1, proposed], issues: [issue('I-1')], openTaskIds: {} }).actions).toEqual([]);
    expect(latestJudged([h1v1, proposed])).toEqual([h1v1]);
  });
});

describe('strategy review (#65)', () => {
  it('keeps a well-sourced hypothesis with nothing new, and asks nothing', () => {
    const out = strategyReview({ hypotheses: [h1v1], evidence: evidence.slice(0, 2) });
    expect(out.summary).toContain('H-1 v1: still supported (2 independent sources)');
    expect(out.actions).toEqual([]);
  });

  it('flags unweighed evidence from the same segment and thin sourcing as one founder decision', () => {
    const thin = { ...h1v1, supportingEvidenceIds: ['E-A1', 'E-A1b'] };
    const recs = [...evidence, ev('E-A1b', 'Interview: Alice')];
    const out = strategyReview({ hypotheses: [thin], evidence: recs });
    expect(out.actions).toHaveLength(1);
    expect(out.actions[0]).toMatchObject({ kind: 'decisionRequest', id: 'review:H-1:v1:E-A2+E-B1', subject: { hypothesisId: 'H-1' } });
    expect(out.summary).toMatch(/only 1 independent source .*not yet weighed: E-A2, E-B1/);
  });

  it('reviews only the latest judged version', () => {
    expect(strategyReview({ hypotheses: [h1v1, h1v2], evidence }).summary).toBe('strategy review: no SUPPORTED hypotheses');
  });
});

describe('evidence sweep (#65)', () => {
  it('asks for a revision of the matching hypothesis, keyed by the new evidence', () => {
    const out = evidenceSweep({ hypotheses: [h1v1], evidence, revision: REV });
    expect(out.actions).toHaveLength(1);
    expect(out.actions[0]).toMatchObject({
      kind: 'createTask', id: 'research:H-1:v2:sweep:E-B1', channel: 'customer-development',
      meta: { taskType: 'GENERATE_HYPOTHESIS', authorizationRef: { hypothesisId: 'H-1', version: 1 }, knowledgeRevision: REV },
    });
  });

  it('asks for a new hypothesis when no hypothesis covers the segment', () => {
    const out = evidenceSweep({ hypotheses: [h1v1], evidence: [...evidence.slice(0, 2), ev('E-C1', 'review: site', 'warehouse leads')], revision: REV });
    expect(out.actions[0]).toMatchObject({ id: 'research:new:sweep:E-C1', text: expect.stringContaining('warehouse leads') });
    expect(out.actions[0]).not.toHaveProperty('meta.authorizationRef');
  });

  it('creates nothing once every record is weighed, including by a version awaiting critique', () => {
    expect(evidenceSweep({ hypotheses: [h1v1, h1v2], evidence, revision: REV }).actions).toEqual([]);
    expect(unweighedEvidence([h1v1, { ...h1v2, status: 'PROPOSED' }], evidence)).toEqual([]);
  });
});

describe('lease sweep (#65)', () => {
  const now = new Date('2026-12-14T00:00:00Z');
  const t = (id: string, epoch: number, until: string | null, state = 'open') => ({ id, text: `task ${id}\nmore`, epoch, state, claim: until ? { actor: 'engineer-1', until } : null });
  it('reports open tasks claimed MAX_CLAIMS times whose lease has lapsed, and nothing else', () => {
    const out = leaseSweep([t('a', 3, '2026-12-13T23:00:00Z'), t('b', 3, '2026-12-14T01:00:00Z'), t('c', 1, null), t('d', 5, null, 'completed')], now);
    expect(out.summary).toContain('1 task(s)');
    expect(out.summary).toContain('a claimed 3x, last by engineer-1: task a');
    expect(out.actions).toEqual([]);
  });
});
