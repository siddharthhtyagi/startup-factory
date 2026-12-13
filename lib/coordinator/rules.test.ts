import { describe, expect, it } from 'vitest';
import type { EngineeringIssue, Hypothesis } from '../domain/schemas';
import type { Action } from './actions';
import {
  deadLetterText,
  onProductReview,
  pickProductCritic,
  testFailures,
  MAX_ATTEMPTS,
  MAX_DEPTH,
  admit,
  authorizationFreshness,
  onCritique,
  onEngineeringResult,
  onHypothesisGenerated,
  onVerification,
  outOfScopePaths,
  pickCritic,
} from './rules';

const REV = 'b'.repeat(40);
const SHA = 'c'.repeat(40);
const h1: Hypothesis = {
  id: 'H-1', version: 1, claim: 'Store managers lose time re-reading reviewed incidents', segment: 'store managers',
  supportingEvidenceIds: ['E-A1', 'E-A2'], contradictingEvidenceIds: [], status: 'SUPPORTED', author: 'researcher-1',
};
const h1v2Contradicted: Hypothesis = { ...h1, version: 2, status: 'CONTRADICTED', contradictingEvidenceIds: ['E-B1'] };
const feature = (over: Partial<EngineeringIssue> = {}): EngineeringIssue => ({
  id: 'I-1', type: 'FEATURE', title: 'Filter to unreviewed', acceptanceCriteria: ['filtering to unreviewed returns only unreviewed'],
  authorizedBy: { hypothesisId: 'H-1', version: 1 }, status: 'VERIFYING', attempt: 0, candidateSha: SHA, ...over,
});
const kinds = (a: Action[]) => a.map((x) => x.kind);
const pass = { sha: SHA, command: 'npx vitest run tests/acceptance', exitCode: 0, output: 'ok', timestamp: '2026-12-13T21:20:00Z' };

describe('hypothesis -> critique', () => {
  it('creates a critique task that needs the hypothesis task, for a different profile', () => {
    const [t] = onHypothesisGenerated({ taskId: 'T-9', hypothesis: { ...h1, status: 'PROPOSED' }, knowledgeRevision: REV });
    expect(t).toMatchObject({ kind: 'createTask', id: 'critique:H-1:v1', channel: 'customer-development', needs: ['T-9'], forProfile: 'customer-critic-1' });
    expect(t.kind === 'createTask' && t.meta.taskType).toBe('CRITIQUE_HYPOTHESIS');
  });
  it('critic never reviews its own output', () => {
    expect(() => pickCritic('customer-critic-1')).toThrow();
    const out = onCritique({ critique: { hypothesisId: 'H-1', hypothesisVersion: 1, verdict: 'SUPPORTED', rationale: 'r', critic: 'researcher-1' }, hypothesis: h1, hypotheses: [h1], knowledgeRevision: REV });
    expect(out).toEqual([{ kind: 'reject', subject: 'H-1@v1', reason: 'critic cannot review its own output' }]);
  });
  it('is deterministic (same input, same idempotency id)', () => {
    const a = onHypothesisGenerated({ taskId: 'T-9', hypothesis: h1, knowledgeRevision: REV });
    expect(onHypothesisGenerated({ taskId: 'T-9', hypothesis: h1, knowledgeRevision: REV })).toEqual(a);
  });
});

describe('critique -> admission', () => {
  const critique = (verdict: 'SUPPORTED' | 'NEEDS_MORE_EVIDENCE' | 'CONTRADICTED' | 'REVISE') => ({ hypothesisId: 'H-1', hypothesisVersion: 1, verdict, rationale: 'because', critic: 'customer-critic-1' as const });
  const proposal = { id: 'I-1', title: 'Filter to unreviewed', acceptanceCriteria: ['only unreviewed shown'], depth: 1 };

  it('SUPPORTED -> FEATURE issue recording authorizedBy H-1 v1, plus an engineering task', () => {
    const out = onCritique({ critique: critique('SUPPORTED'), hypothesis: { ...h1, status: 'PROPOSED' }, hypotheses: [{ ...h1, status: 'PROPOSED' }], featureProposal: proposal, knowledgeRevision: REV });
    expect(kinds(out)).toEqual(['upsertIssue', 'createTask']);
    expect(out[0]).toMatchObject({ issue: { type: 'FEATURE', status: 'READY', authorizedBy: { hypothesisId: 'H-1', version: 1 } } });
    expect(out[1]).toMatchObject({ id: 'engineer:I-1:a0', channel: 'product-development', forProfile: 'engineer-1' });
  });
  it('NEEDS_MORE_EVIDENCE -> founder research request in decisions', () => {
    expect(onCritique({ critique: critique('NEEDS_MORE_EVIDENCE'), hypothesis: h1, hypotheses: [h1], knowledgeRevision: REV })).toMatchObject([{ kind: 'decisionRequest', id: 'research:H-1:v1' }]);
  });
  it('CONTRADICTED / REVISE -> no new feature work', () => {
    expect(onCritique({ critique: critique('CONTRADICTED'), hypothesis: h1, hypotheses: [h1], featureProposal: proposal, knowledgeRevision: REV })).toEqual([]);
    expect(onCritique({ critique: critique('REVISE'), hypothesis: h1, hypotheses: [h1], featureProposal: proposal, knowledgeRevision: REV })).toEqual([]);
  });
  it('rejects a critique of a different version', () => {
    expect(kinds(onCritique({ critique: { ...critique('SUPPORTED'), hypothesisVersion: 2 }, hypothesis: h1, hypotheses: [h1], knowledgeRevision: REV }))).toEqual(['reject']);
  });
});

describe('admission policy', () => {
  const base = { id: 'I-7', title: 't', acceptanceCriteria: ['a'], depth: 0 };
  it('bugs do not need customer evidence', () => {
    const r = admit({ ...base, type: 'BUG' }, { hypotheses: [], knowledgeRevision: REV });
    expect(r.admitted).toBe(true);
  });
  it('unsupported features are rejected', () => {
    expect(admit({ ...base, type: 'FEATURE' }, { hypotheses: [h1], knowledgeRevision: REV })).toMatchObject({ admitted: false, reason: expect.stringContaining('unsupported feature') });
    expect(admit({ ...base, type: 'FEATURE', authorizedBy: { hypothesisId: 'H-9', version: 1 } }, { hypotheses: [h1], knowledgeRevision: REV }).admitted).toBe(false);
    expect(admit({ ...base, type: 'FEATURE', authorizedBy: { hypothesisId: 'H-1', version: 1 } }, { hypotheses: [{ ...h1, status: 'PROPOSED' }], knowledgeRevision: REV }).admitted).toBe(false);
  });
  it('features citing a superseded version are rejected', () => {
    expect(admit({ ...base, type: 'FEATURE', authorizedBy: { hypothesisId: 'H-1', version: 1 } }, { hypotheses: [h1, h1v2Contradicted], knowledgeRevision: REV })).toMatchObject({ admitted: false, reason: expect.stringContaining('superseded by v2') });
  });
  it('supported features are admitted', () => {
    expect(admit({ ...base, type: 'FEATURE', authorizedBy: { hypothesisId: 'H-1', version: 1 } }, { hypotheses: [h1], knowledgeRevision: REV }).admitted).toBe(true);
  });
  it('enforces the depth limit on agent-proposed tasks', () => {
    expect(admit({ ...base, type: 'BUG', depth: MAX_DEPTH + 1 }, { hypotheses: [], knowledgeRevision: REV })).toMatchObject({ admitted: false, reason: expect.stringContaining('depth') });
  });
});

describe('engineering -> verify (scope check)', () => {
  const ready = feature({ status: 'ENGINEERING', candidateSha: undefined });
  it('in-scope diff -> product critique task for that exact sha, by a different profile (#52)', () => {
    const out = onEngineeringResult({ issue: ready, sha: SHA, changedPaths: ['demo-product/src/incidents.ts'], knowledgeRevision: REV });
    expect(out[0]).toMatchObject({ kind: 'upsertIssue', issue: { status: 'REVIEWING', candidateSha: SHA } });
    expect(out[1]).toMatchObject({ kind: 'createTask', id: `critique-candidate:I-1:${SHA}`, channel: 'product-development', forProfile: 'product-critic-1' });
    expect(out[1].kind === 'createTask' && out[1].meta).toMatchObject({ taskType: 'CRITIQUE_CANDIDATE', knowledgeRevision: SHA });
  });
  it('rejects edits outside demo-product/, including tests/', () => {
    expect(outOfScopePaths(['demo-product/a.ts', 'tests/acceptance/filter.test.ts', 'demo-product/../package.json', './demo-product/b.ts'])).toEqual(['tests/acceptance/filter.test.ts', 'demo-product/../package.json']);
    const out = onEngineeringResult({ issue: ready, sha: SHA, changedPaths: ['demo-product/src/incidents.ts', 'tests/acceptance/filter.test.ts'], knowledgeRevision: REV });
    expect(out[0]).toMatchObject({ kind: 'reject', reason: expect.stringContaining('tests/acceptance/filter.test.ts') });
    expect(out.find((a) => a.kind === 'createTask')).toMatchObject({ id: 'engineer:I-1:a1' }); // retried
  });
  it('rejects an empty diff', () => {
    expect(onEngineeringResult({ issue: ready, sha: SHA, changedPaths: [], knowledgeRevision: REV })[0]).toMatchObject({ kind: 'reject', reason: 'candidate changed nothing' });
  });
});

describe('verify -> approval', () => {
  it('pass + fresh authorization -> AWAITING_APPROVAL', () => {
    expect(onVerification({ issue: feature(), result: pass, hypotheses: [h1], knowledgeRevision: REV })).toMatchObject([{ kind: 'upsertIssue', issue: { status: 'AWAITING_APPROVAL' } }]);
  });
  it('pass + stale authorization -> BLOCKED with reason and founder decision, even though tests passed', () => {
    const out = onVerification({ issue: feature(), result: pass, hypotheses: [h1, h1v2Contradicted], knowledgeRevision: REV });
    expect(out[0]).toMatchObject({ issue: { status: 'BLOCKED', blockedReason: 'authorization stale: H-1 v1 superseded by v2' } });
    expect(out[1]).toMatchObject({ kind: 'decisionRequest' });
  });
  it('a newer SUPPORTED version still supersedes: it can be a different claim', () => {
    expect(authorizationFreshness(feature(), [h1, { ...h1, version: 2 }])).toEqual({ fresh: false, reason: 'authorization stale: H-1 v1 superseded by v2' });
  });
  it('a newer version still PROPOSED (not yet critiqued) does not', () => {
    expect(authorizationFreshness(feature(), [h1, { ...h1, version: 2, status: 'PROPOSED' }])).toEqual({ fresh: true });
  });
  it('BUG issues have no authorization to go stale', () => {
    expect(authorizationFreshness(feature({ type: 'BUG', authorizedBy: undefined }), [h1, h1v2Contradicted])).toEqual({ fresh: true });
  });
  it('fail -> retry with attempt+1', () => {
    const out = onVerification({ issue: feature(), result: { ...pass, exitCode: 1 }, hypotheses: [h1], knowledgeRevision: REV });
    expect(out[1]).toMatchObject({ issue: { status: 'READY', attempt: 1 } });
    expect(out[2]).toMatchObject({ id: 'engineer:I-1:a1' });
  });
  it(`fail on attempt ${MAX_ATTEMPTS} -> dead letter + founder decision`, () => {
    const out = onVerification({ issue: feature({ attempt: MAX_ATTEMPTS - 1 }), result: { ...pass, exitCode: 1 }, hypotheses: [h1], knowledgeRevision: REV });
    expect(kinds(out)).toEqual(['reject', 'upsertIssue', 'decisionRequest']);
    expect(out[1]).toMatchObject({ issue: { status: 'DEAD_LETTER' } });
  });
  it('rejects a result for a different sha', () => {
    expect(kinds(onVerification({ issue: feature(), result: { ...pass, sha: 'd'.repeat(40) }, hypotheses: [h1], knowledgeRevision: REV }))).toEqual(['reject']);
  });

  // #51: the code-computed verdict, not a model, decides
  const verdict = (overall: 'VERIFIED' | 'FAILED' | 'INCOMPLETE', reasons: string[] = []) => ({
    sha: pass.sha, overall, customer_validation: 'PENDING' as const, exitCode: pass.exitCode, criteria: [], reasons, summary_for_founder: '',
  });
  it('VERIFIED verdict + fresh authorization -> AWAITING_APPROVAL', () => {
    expect(onVerification({ issue: feature(), result: pass, verdict: verdict('VERIFIED'), hypotheses: [h1], knowledgeRevision: REV })).toMatchObject([{ issue: { status: 'AWAITING_APPROVAL' } }]);
  });
  it('FAILED verdict retries even with exit 0 (e.g. critic rejected this sha)', () => {
    const out = onVerification({ issue: feature(), result: pass, verdict: verdict('FAILED', ['product critic REJECT for aaaaaaa']), hypotheses: [h1], knowledgeRevision: REV });
    expect(out[0]).toMatchObject({ kind: 'reject', reason: 'verification failed (product critic REJECT for aaaaaaa)' });
    expect(out[1]).toMatchObject({ issue: { status: 'READY', attempt: 1 } });
  });
  it('INCOMPLETE verdict blocks and asks the founder instead of approving', () => {
    const out = onVerification({ issue: feature(), result: pass, verdict: verdict('INCOMPLETE', ['no trusted test mapped to: x']), hypotheses: [h1], knowledgeRevision: REV });
    expect(out[0]).toMatchObject({ issue: { status: 'BLOCKED', blockedReason: 'verification incomplete: no trusted test mapped to: x' } });
    expect(out[1]).toMatchObject({ kind: 'decisionRequest' });
  });
  it('stale authorization wins over INCOMPLETE', () => {
    const out = onVerification({ issue: feature(), result: pass, verdict: verdict('INCOMPLETE', ['x']), hypotheses: [h1, h1v2Contradicted], knowledgeRevision: REV });
    expect(out[0]).toMatchObject({ issue: { blockedReason: 'authorization stale: H-1 v1 superseded by v2' } });
  });
  it('rejects a verdict that does not match the result', () => {
    expect(kinds(onVerification({ issue: feature(), result: pass, verdict: { ...verdict('VERIFIED'), exitCode: 1 }, hypotheses: [h1], knowledgeRevision: REV }))).toEqual(['reject']);
  });
});

describe('product critic loop (#52)', () => {
  const SHA2 = 'e'.repeat(40);
  const reviewing = (over: Partial<EngineeringIssue> = {}) => feature({ status: 'REVIEWING', ...over });
  const review = (decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT', sha = SHA) => ({
    issueId: 'I-1', sha, decision, critic: 'product-critic-1' as const, scopeViolations: [], risks: decision === 'APPROVE' ? [] : ['mutates input'],
    criteria: [{ criterion: 'filtering to unreviewed returns only unreviewed', met: decision === 'APPROVE', note: decision === 'APPROVE' ? '' : 'returns reviewed ones too' }],
  });

  it('the product critic is never the engineer', () => {
    expect(pickProductCritic('engineer-1')).toBe('product-critic-1');
    expect(() => pickProductCritic('product-critic-1')).toThrow();
    expect(onProductReview({ issue: reviewing(), review: { ...review('APPROVE'), critic: 'engineer-1' }, knowledgeRevision: REV })).toMatchObject([{ kind: 'reject' }]);
  });

  it('APPROVE -> VERIFY task for that exact sha', () => {
    const out = onProductReview({ issue: reviewing(), review: review('APPROVE'), knowledgeRevision: REV });
    expect(out[0]).toMatchObject({ issue: { status: 'VERIFYING', candidateSha: SHA } });
    expect(out[1]).toMatchObject({ kind: 'createTask', id: `verify:I-1:${SHA}`, channel: 'verification', forProfile: 'verifier-1' });
  });

  it('a review applies only to the sha it reviewed', () => {
    expect(kinds(onProductReview({ issue: reviewing(), review: review('APPROVE', SHA2), knowledgeRevision: REV }))).toEqual(['reject']);
  });

  it('REQUEST_CHANGES -> revision -> REQUEST_CHANGES -> revision -> dead letter at 3', () => {
    // attempt 1
    let out = onProductReview({ issue: reviewing(), review: review('REQUEST_CHANGES'), knowledgeRevision: REV });
    expect(kinds(out)).toEqual(['reject', 'upsertIssue', 'createTask']);
    let next = (out[1] as { issue: EngineeringIssue }).issue;
    expect(next).toMatchObject({ status: 'READY', attempt: 1, candidateSha: undefined });
    const task = out[2];
    expect(task).toMatchObject({ id: 'engineer:I-1:a1', forProfile: 'engineer-1' });
    expect(task.kind === 'createTask' && task.text).toContain('not met: filtering to unreviewed returns only unreviewed (returns reviewed ones too)');

    // attempt 2: a new candidate, rejected again
    out = onProductReview({ issue: { ...next, status: 'REVIEWING', candidateSha: SHA2 }, review: review('REQUEST_CHANGES', SHA2), knowledgeRevision: REV });
    next = (out[1] as { issue: EngineeringIssue }).issue;
    expect(next).toMatchObject({ status: 'READY', attempt: 2 });

    // attempt 3: dead letter with the whole history
    const SHA3 = 'f'.repeat(40);
    out = onProductReview({ issue: { ...next, status: 'REVIEWING', candidateSha: SHA3 }, review: review('REJECT', SHA3), knowledgeRevision: REV });
    expect(kinds(out)).toEqual(['reject', 'upsertIssue', 'decisionRequest']);
    const dead = (out[1] as { issue: EngineeringIssue }).issue;
    expect(dead.status).toBe('DEAD_LETTER');
    expect(dead.history?.map((h) => [h.attempt, h.sha?.slice(0, 1), h.kind])).toEqual([[0, 'c', 'review'], [1, 'e', 'review'], [2, 'f', 'review']]);
    const text = out[2].kind === 'decisionRequest' ? out[2].text : '';
    expect(text).toContain('failed 3 attempts');
    expect(text).toContain('attempt 1 @ ccccccc: review failed, product critic REQUEST_CHANGES');
    expect(text).toContain('attempt 3 @ fffffff: review failed, product critic REJECT');
    expect(text).toContain('risk: mutates input');
    expect(text).toBe(deadLetterText(dead));
  });

  it('review rejections and test failures share the attempt history; the dead letter shows test failures too', () => {
    const afterReview = (onProductReview({ issue: reviewing(), review: review('REQUEST_CHANGES'), knowledgeRevision: REV })[1] as { issue: EngineeringIssue }).issue;
    const out = onVerification({
      issue: { ...afterReview, attempt: MAX_ATTEMPTS - 1, status: 'VERIFYING', candidateSha: SHA2 },
      result: { ...pass, sha: SHA2, exitCode: 1, output: ' ✓ ok\n × filtering to unreviewed returns only unreviewed incidents\nAssertionError: expected false to be true' },
      hypotheses: [h1], knowledgeRevision: REV,
    });
    const text = out[2].kind === 'decisionRequest' ? out[2].text : '';
    expect(text).toContain('verification failed');
    expect(text).toContain('× filtering to unreviewed returns only unreviewed incidents');
  });

  it('testFailures keeps only the lines that say what failed', () => {
    expect(testFailures(' ✓ a\n × b\n FAIL  tests/x.test.ts\n Tests  1 failed | 2 passed\nok')).toEqual(['× b', 'FAIL  tests/x.test.ts', 'Tests  1 failed | 2 passed']);
  });
});
