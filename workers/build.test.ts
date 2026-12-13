import { describe, expect, it } from 'vitest';
import { branchForSha, engineeringPrompt } from './build';

const sha = '297fad11f6442abb4bec8da0069384492579ff6f';

describe('verifier finds the candidate branch on the remote', () => {
  it('maps a sha to its sf/* branch', () => {
    const ls = `4f157591d657f903be2c8773fe0b44124e2a4bed\trefs/heads/sf/broken-filter-1\n${sha}\trefs/heads/sf/engineer-filter-1`;
    expect(branchForSha(sha, ls)).toBe('sf/engineer-filter-1');
  });
  it('refuses a sha no branch points at', () => {
    expect(() => branchForSha(sha, '')).toThrow(/no sf\/\* branch/);
  });
});

describe('engineering prompt', () => {
  it('carries the issue title and every acceptance criterion, and forbids committing', () => {
    const p = engineeringPrompt({
      id: 'I-1', type: 'FEATURE', title: 'Filter incidents by reviewed state', status: 'READY', attempt: 0,
      acceptanceCriteria: ['returns only matching incidents', 'does not change the input array'],
    } as never);
    expect(p).toContain('Filter incidents by reviewed state');
    expect(p).toContain('- returns only matching incidents');
    expect(p).toContain('- does not change the input array');
    expect(p).toContain('Do not commit');
  });
});

import { issueForEngineering, issueForVerification } from './build';

const meta = (over: object) => ({ domain: 'engineering', taskType: 'FEATURE', capability: 'engineering', knowledgePaths: [], knowledgeRevision: 'abc', attempt: 0, ...over }) as never;
const issue = (over: object) => ({ id: 'I-1', type: 'FEATURE', title: 't', acceptanceCriteria: ['c'], authorizedBy: { hypothesisId: 'H-1', version: 1 }, status: 'READY', attempt: 0, ...over }) as never;

describe('issue lookup from task data (board task ids are msg_...)', () => {
  it('engineer: READY issue authorized by the same hypothesis version and attempt', () => {
    const issues = [issue({ id: 'I-0', authorizedBy: { hypothesisId: 'H-9', version: 1 } }), issue({})];
    expect(issueForEngineering(meta({ authorizationRef: { hypothesisId: 'H-1', version: 1 } }), issues).id).toBe('I-1');
  });
  it('engineer: refuses when the attempt has moved on', () => {
    expect(() => issueForEngineering(meta({ authorizationRef: { hypothesisId: 'H-1', version: 1 }, attempt: 0 }), [issue({ attempt: 1 })])).toThrow(/no READY issue/);
  });
  it('verifier: issue whose candidate is the sha in knowledgeRevision', () => {
    expect(issueForVerification(meta({ knowledgeRevision: sha }), [issue({ status: 'VERIFYING', candidateSha: sha })]).id).toBe('I-1');
    expect(() => issueForVerification(meta({ knowledgeRevision: sha }), [issue({})])).toThrow(/no issue with candidate/);
  });
});

import { computeVerdict } from '../lib/verification/verdict';
import { mapCriteria, trustedTests } from './build';

describe('verifier verdict (#51)', () => {
  const issue = {
    id: 'I-1', type: 'FEATURE', title: 't', status: 'VERIFYING', attempt: 0,
    acceptanceCriteria: ['unreviewed only', 'nothing is lost'],
  } as never;
  const result = { sha: sha, command: 'x', exitCode: 1, output: '1 failed', timestamp: '2026-12-13T21:00:00.000Z' };

  it('reads trusted test names from tests/acceptance in this checkout', () => {
    expect(trustedTests(process.cwd())).toContain('filtering to unreviewed returns only unreviewed incidents');
  });

  it('a model that maps everything and claims PASS cannot turn exit 1 into VERIFIED', async () => {
    const tests = trustedTests(process.cwd());
    const ask = async () => JSON.stringify({
      overall: 'VERIFIED', passed: true,
      criteria: [{ criterion: 'unreviewed only', tests: [tests[1]] }, { criterion: 'nothing is lost', tests: [tests[2]] }],
      summary_for_founder: 'All good!',
    });
    const mapping = await mapCriteria(ask, issue, tests, result.output);
    const v = computeVerdict({ result, acceptanceCriteria: ['unreviewed only', 'nothing is lost'], trustedTests: tests, mapping, critic: { required: false } });
    expect(v.overall).toBe('FAILED');
    expect(computeVerdict({ result: { ...result, exitCode: 0 }, acceptanceCriteria: ['unreviewed only', 'nothing is lost'], trustedTests: tests, mapping, critic: { required: false } }).overall).toBe('VERIFIED');
  });

  it('a reply with no JSON maps nothing', async () => {
    expect(await mapCriteria(async () => 'sure, it passed', issue, [], '')).toBeUndefined();
  });
});
