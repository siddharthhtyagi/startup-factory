import { describe, expect, it } from 'vitest';
import { parseStrategy } from './strategy-view';

const text = `Strategy for H-1 (strategist-1): ADJUST_ROADMAP. The customers are the same. False alarms bury real incidents.
For: E-B1, E-B4. Against: E-A1, E-A3.
Alternatives: Group false alarms | Keep the filter as a minor feature.
Affects: I-1.
Next experiment: Interview 3 shift leads about alarm noise.
This is advice only. Nothing changes until you decide.

REF: demo-incident-desk`;

describe('parseStrategy', () => {
  it('splits the decision into recommendation, evidence on both sides and the next step', () => {
    expect(parseStrategy(text)).toEqual({
      hypothesisId: 'H-1',
      recommendation: 'ADJUST_ROADMAP',
      label: 'Adjust the roadmap',
      rationale: 'The customers are the same. False alarms bury real incidents.',
      forIds: ['E-B1', 'E-B4'],
      againstIds: ['E-A1', 'E-A3'],
      alternatives: ['Group false alarms', 'Keep the filter as a minor feature'],
      affects: ['I-1'],
      next: 'Interview 3 shift leads about alarm noise.',
    });
  });
  it('ignores other decisions', () => {
    expect(parseStrategy('I-1 passed tests but authorization stale: H-1 v1 superseded by v3.')).toBeNull();
  });
});

import { parseEvidence } from './evidence';
describe('parseEvidence', () => {
  it('reads who said it, the quote, and whether it is synthetic', () => {
    const e = parseEvidence('E-B1', '---\nid: E-B1\nsource: store-manager-interview-2\nsegment: retail store managers\nsynthetic: true\n---\nHalf the alerts are wrong.\n');
    expect(e).toMatchObject({ role: 'Store manager', initials: 'SM', who: 'store manager interview #2', segment: 'retail store managers', synthetic: true, url: null, quote: 'Half the alerts are wrong.' });
  });
  it('links a web source', () => {
    expect(parseEvidence('E-1', '---\nsource: https://www.reddit.com/r/retail/x\n---\nq').who).toBe('reddit.com');
  });
});
