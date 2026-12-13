import { describe, expect, it } from 'vitest';
import { scopedId } from './apply';

describe('scopedId (#39)', () => {
  it('scopes follow-up ids by idea so two ideas, or two runs, never collide', () => {
    expect(scopedId('critique:H-1:v1', 'demo-incident-desk')).toBe('demo-incident-desk:critique:H-1:v1');
    expect(scopedId('critique:H-1:v1', 'idea-abc')).not.toBe(scopedId('critique:H-1:v1', 'idea-xyz'));
  });
  it('leaves ids alone without a ref, and never double-prefixes', () => {
    expect(scopedId('critique:H-1:v1')).toBe('critique:H-1:v1');
    expect(scopedId('idea-abc:x', 'idea-abc')).toBe('idea-abc:x');
  });
});
