import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeVerdict, trustedTestNames } from './verdict';

const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const result = (exitCode: number) => ({ sha: SHA, command: 'npx vitest run', exitCode, output: '', timestamp: '2026-12-13T21:00:00.000Z' });
const criteria = ['unreviewed only', 'nothing is lost'];
const tests = ['filtering to unreviewed returns only unreviewed incidents', 'does not mutate the input list'];
const mapping = {
  criteria: [
    { criterion: 'unreviewed only', tests: [tests[0]] },
    { criterion: 'nothing is lost', tests: [tests[1]] },
  ],
  summary_for_founder: 'Both criteria are covered.',
};
const base = { acceptanceCriteria: criteria, trustedTests: tests, mapping, critic: { required: false } };

describe('computeVerdict', () => {
  it('VERIFIED: exit 0, every criterion mapped, no critic configured', () => {
    const v = computeVerdict({ ...base, result: result(0) });
    expect(v).toMatchObject({ overall: 'VERIFIED', customer_validation: 'PENDING', reasons: [], summary_for_founder: 'Both criteria are covered.' });
  });

  it('a model claiming PASS with exit code 1 still yields FAILED', () => {
    const v = computeVerdict({ ...base, result: result(1), mapping: { ...mapping, overall: 'VERIFIED', passed: true } });
    expect(v.overall).toBe('FAILED');
    expect(v).not.toHaveProperty('passed');
    expect(v.reasons).toContain('tests exited 1');
  });

  it('customer_validation is always PENDING, even if the model says otherwise', () => {
    const v = computeVerdict({ ...base, result: result(0), mapping: { ...mapping, customer_validation: 'VALIDATED' } });
    expect(v.customer_validation).toBe('PENDING');
  });

  it('a critic approval for a different SHA does not count', () => {
    const v = computeVerdict({ ...base, result: result(0), critic: { required: true, review: { sha: OTHER, decision: 'APPROVE' } } });
    expect(v.overall).toBe('INCOMPLETE');
    expect(v.reasons[0]).toMatch(/not aaaaaaa/);
  });

  it('missing critic review when one is required is INCOMPLETE; approval for this SHA is VERIFIED', () => {
    expect(computeVerdict({ ...base, result: result(0), critic: { required: true } }).overall).toBe('INCOMPLETE');
    expect(computeVerdict({ ...base, result: result(0), critic: { required: true, review: { sha: SHA, decision: 'APPROVE' } } }).overall).toBe('VERIFIED');
  });

  it('critic rejection of this SHA fails it', () => {
    const v = computeVerdict({ ...base, result: result(0), critic: { required: true, review: { sha: SHA, decision: 'REQUEST_CHANGES' } } });
    expect(v.overall).toBe('FAILED');
  });

  it('a criterion with no mapped test is INCOMPLETE', () => {
    const v = computeVerdict({ ...base, result: result(0), mapping: { criteria: [mapping.criteria[0]] } });
    expect(v.overall).toBe('INCOMPLETE');
    expect(v.criteria.map((c) => c.mapped)).toEqual([true, false]);
  });

  it('tests the model invented do not count as mapped', () => {
    const v = computeVerdict({
      ...base,
      result: result(0),
      mapping: { criteria: [mapping.criteria[0], { criterion: 'nothing is lost', tests: ['a test that does not exist'] }] },
    });
    expect(v.overall).toBe('INCOMPLETE');
  });

  it('criteria the model rewrote do not count; only the issue record is checked', () => {
    const v = computeVerdict({ ...base, result: result(0), mapping: { criteria: [{ criterion: 'something easier', tests }] } });
    expect(v.criteria).toHaveLength(2);
    expect(v.overall).toBe('INCOMPLETE');
  });

  it('missing or invalid mapping is INCOMPLETE, never VERIFIED', () => {
    expect(computeVerdict({ ...base, result: result(0), mapping: undefined }).overall).toBe('INCOMPLETE');
    const bad = computeVerdict({ ...base, result: result(0), mapping: 'PASS' });
    expect(bad.overall).toBe('INCOMPLETE');
    expect(bad.reasons).toContain('criteria mapping was invalid');
  });

  it('a non-zero exit is FAILED even when criteria are unmapped', () => {
    expect(computeVerdict({ ...base, result: result(2), mapping: undefined }).overall).toBe('FAILED');
  });
});

describe('trustedTestNames', () => {
  it('reads the test names from the real trusted acceptance test', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../../tests/acceptance/filter.test.ts'), 'utf8');
    expect(trustedTestNames(src)).toEqual([
      'exports filterIncidents(incidents, { reviewed })',
      'filtering to unreviewed returns only unreviewed incidents',
      'does not mutate the input list',
    ]);
  });

  it('handles quotes, escapes and modifiers', () => {
    expect(trustedTestNames(`it("a 'b'", f); test.skip(\`c\`, f); it('d\\'e', f); fit('x')`)).toEqual(["a 'b'", 'c', "d'e"]);
  });
});
