import { describe, expect, it } from 'vitest';
import { hasProof, linkParts, proofOf, liveLine, liveLines } from './proof';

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

describe('#54 live progress lines', () => {
  it('names the real query, the site being read and the sites found', () => {
    expect(liveLine('▸ Searching the web: cooking burnout frequency survey')).toEqual({ kind: 'search', queries: ['cooking burnout frequency survey'] });
    expect(liveLine('▸ Searching the web: a b c · d e f')).toEqual({ kind: 'search', queries: ['a b c', 'd e f'] });
    expect(liveLine('▸ Reading: https://www.reddit.com/r/Cooking/comments/1')).toEqual({ kind: 'read', url: 'https://www.reddit.com/r/Cooking/comments/1' });
    expect(liveLine('▸ Found: https://digitalfoodlab.com/x')).toEqual({ kind: 'found', url: 'https://digitalfoodlab.com/x' });
  });
  it('falls back to the generic label only when no query was extracted, and never shows code', () => {
    expect(liveLine('▸ Searching the web')).toEqual({ kind: 'text', text: 'Searching the web' });
    expect(liveLine('▸ Searching the web: const qs=["a b"]')).toBeNull();
  });
  it('drops repeats, so a script and its inner searches show one line per query', () => {
    // the shape a real research run posts: the Script call, then each WebSearch inside it
    const steps = ['Searching the web: why food robotics startups fail · bananas spoilage problem', 'Searching the web: why food robotics startups fail', 'Searching the web: why food robotics startups fail', 'Reading: https://digitalfoodlab.com/a', 'Reading: https://digitalfoodlab.com/a'];
    expect(liveLines(steps)).toEqual([
      { kind: 'search', queries: ['why food robotics startups fail', 'bananas spoilage problem'] },
      { kind: 'search', queries: ['why food robotics startups fail'] },
      { kind: 'read', url: 'https://digitalfoodlab.com/a' },
    ]);
  });
});
