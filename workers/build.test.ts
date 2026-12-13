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
