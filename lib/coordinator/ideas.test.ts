import { describe, expect, it } from 'vitest';
import { ideaOf, refOf, onIdea, onMarketResearch, onProductScan } from './ideas';

describe('idea orchestrator', () => {
  it('fans a new idea out to both teams', () => {
    const tasks = onIdea({ ideaId: 'idea-1', text: 'incident tracker for retail', revision: 'abc' });
    expect(tasks.map((t) => [t.channel, t.labels.capability])).toEqual([
      ['customer-development', 'market-research'],
      ['product-development', 'product-scan'],
    ]);
    expect(ideaOf(tasks[0].text)).toBe('incident tracker for retail');
    expect(refOf(tasks[1].text)).toBe('idea-1');
  });

  it('asks for a hypothesis only when research found evidence', () => {
    const base = { ideaId: 'i', idea: 'x', revision: 'r', researchTaskId: 't' };
    expect(onMarketResearch({ ...base, evidenceIds: [] })).toEqual([]);
    expect(onMarketResearch({ ...base, evidenceIds: ['E-1', 'E-2'] })[0].labels.step).toBe('hypothesis');
  });

  it('turns product questions into customer tasks, capped', () => {
    const out = onProductScan({ ideaId: 'i', idea: 'x', revision: 'r', scanTaskId: 'scan-1', questions: ['a', 'b', 'c', ' '] });
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ channel: 'customer-development', labels: { capability: 'customer-question' } });
    expect(out[0].text).toContain('RE: scan-1');
  });
});
