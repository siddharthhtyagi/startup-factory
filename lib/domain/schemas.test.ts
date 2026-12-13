import { describe, expect, it } from 'vitest';
import { Critique, EngineeringIssue, Evidence, Hypothesis, SfTaskMeta, TaskType, VerificationResult } from './schemas';
import { SF_TASK_ID, SF_TASK_SCHEMA, isExecutable } from './sf-task-schema';

const sha = 'a'.repeat(40);

describe('domain schemas validate sample records', () => {
  it('evidence (synthetic flag required)', () => {
    expect(Evidence.parse({ id: 'E-A1', source: 'interview', segment: 'store managers', collected: '2026-12-13', synthetic: true, text: 'Reviewing alerts takes an hour.' })).toBeTruthy();
    expect(Evidence.safeParse({ id: 'E-A1', source: 'x', segment: 'y', collected: 'z', text: 't' }).success).toBe(false);
  });

  it('hypothesis requires H-n id and positive version', () => {
    const h = { id: 'H-1', version: 1, claim: 'Store managers waste time re-reading reviewed incidents', segment: 'store managers', supportingEvidenceIds: ['E-A1'], contradictingEvidenceIds: [], status: 'PROPOSED', author: 'researcher-1' };
    expect(Hypothesis.parse(h).version).toBe(1);
    expect(Hypothesis.safeParse({ ...h, id: 'hyp1' }).success).toBe(false);
    expect(Hypothesis.safeParse({ ...h, version: 0 }).success).toBe(false);
  });

  it('critique verdicts are the four from the spec', () => {
    for (const verdict of ['SUPPORTED', 'NEEDS_MORE_EVIDENCE', 'CONTRADICTED', 'REVISE']) {
      expect(Critique.safeParse({ hypothesisId: 'H-1', hypothesisVersion: 1, verdict, rationale: 'r', critic: 'customer-critic-1' }).success).toBe(true);
    }
    expect(Critique.safeParse({ hypothesisId: 'H-1', hypothesisVersion: 1, verdict: 'MAYBE', rationale: 'r', critic: 'customer-critic-1' }).success).toBe(false);
  });

  it('FEATURE issues must record authorizedBy; BUG issues need not', () => {
    const base = { id: 'I-1', title: 'Filter to unreviewed', acceptanceCriteria: ['only unreviewed shown'], status: 'READY', attempt: 0 };
    expect(EngineeringIssue.safeParse({ ...base, type: 'FEATURE' }).success).toBe(false);
    expect(EngineeringIssue.safeParse({ ...base, type: 'FEATURE', authorizedBy: { hypothesisId: 'H-1', version: 1 } }).success).toBe(true);
    expect(EngineeringIssue.safeParse({ ...base, type: 'BUG' }).success).toBe(true);
  });

  it('verification result needs a full sha and ISO timestamp', () => {
    const v = { sha, command: 'npx vitest run tests/acceptance', exitCode: 0, output: 'ok', timestamp: '2026-12-13T21:15:00Z' };
    expect(VerificationResult.parse(v).exitCode).toBe(0);
    expect(VerificationResult.safeParse({ ...v, sha: 'abc123' }).success).toBe(false);
    expect(VerificationResult.safeParse({ ...v, timestamp: 'yesterday' }).success).toBe(false);
  });

  it('sf-task@1 metadata', () => {
    const meta = { domain: 'engineering', taskType: 'FEATURE', capability: 'engineering', knowledgePaths: ['workspace/'], knowledgeRevision: sha, authorizationRef: { hypothesisId: 'H-1', version: 1 }, attempt: 0 };
    expect(SfTaskMeta.parse(meta).taskType).toBe('FEATURE');
    expect(SF_TASK_ID).toBe('sf-task@1');
  });

  it('JSON Schema twin stays in sync with zod (required keys and task types)', () => {
    const zodKeys = Object.entries(SfTaskMeta.shape).filter(([, s]) => !s.isOptional()).map(([k]) => k).sort();
    expect([...SF_TASK_SCHEMA.schema.required].sort()).toEqual(zodKeys);
    expect(SF_TASK_SCHEMA.schema.properties.taskType.enum).toEqual(TaskType.options);
  });

  it('only the MVP task types plus the product critique (#52) are executable', () => {
    expect(TaskType.options.filter(isExecutable)).toEqual(['GENERATE_HYPOTHESIS', 'CRITIQUE_HYPOTHESIS', 'FEATURE', 'VERIFY', 'CRITIQUE_CANDIDATE']);
  });
});
