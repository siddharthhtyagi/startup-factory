import { describe, expect, it } from 'vitest';
import { hasProof, linkParts, proofOf } from './proof';

describe('#54 proof of work', () => {
  it('pulls queries, sites, files and the diff link out of the step log', () => {
    const p = proofOf(
      [
        '▸ #2 Search competitors',
        '▸ Searching the web: tip pool software complaints',
        '▸ Found: https://www.reddit.com/r/restaurantowners/comments/1/tips/',
        '▸ Found: https://www.reddit.com/r/restaurantowners/comments/1/tips/',
        '▸ Reading: https://7shifts.com/tip-pooling',
        '▸ Reading file: demo-product/src/incidents.ts',
        '▸ wrote builds/loop-a/README.md',
      ],
      'Built it. See every line: https://github.com/o/r/compare/main...sf/idea-build-loop-a',
    );
    expect(p).toEqual({
      searches: ['tip pool software complaints'],
      sources: ['https://www.reddit.com/r/restaurantowners/comments/1/tips/', 'https://7shifts.com/tip-pooling'],
      read: ['demo-product/src/incidents.ts'],
      wrote: ['builds/loop-a/README.md'],
      compare: 'https://github.com/o/r/compare/main...sf/idea-build-loop-a',
    });
    expect(hasProof(proofOf(['▸ #1 Picked up']))).toBe(false);
  });
  it('never shows code as a search, and splits several queries', () => {
    const p = proofOf(['▸ Searching the web: await tools.ToolSearch({query:"select:tools.WebSearch"}); const qs…', '▸ Searching the web: const qs=["a b","c d"]', '▸ Searching the web: tip pool disputes · tip pool audit']);
    expect(p.searches).toEqual(['tip pool disputes', 'tip pool audit']);
  });
  it('splits a link into a readable site and path', () => {
    expect(linkParts('https://www.reddit.com/r/x/comments/1/')).toEqual({ host: 'reddit.com', path: '/r/x/comments/1' });
  });
});
