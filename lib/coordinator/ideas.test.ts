import { describe, expect, it } from 'vitest';
import { focusOf, ideaOf, onIdea, onMarketResearch, onProductScan, refOf } from './ideas';

describe('idea orchestrator', () => {
  const tasks = onIdea({ ideaId: 'idea-1', text: 'incident tracker for retail', revision: 'abc' });

  it('fans a new idea out to several agents on both teams', () => {
    expect(tasks.map((t) => [t.channel, t.labels.capability])).toEqual([
      ['customer-development', 'competitor-research'],
      ['customer-development', 'social-research'],
      ['customer-development', 'risk-research'],
      ['customer-development', 'market-research'],
      ['product-development', 'product-scan'],
      ['product-development', 'product-strategy'],
    ]);
    expect(ideaOf(tasks[0].text)).toBe('incident tracker for retail');
    expect(refOf(tasks[4].text)).toBe('idea-1');
  });

  it('makes synthesis wait for every research angle', () => {
    expect(tasks[3].needs).toEqual(['competitor-research:idea-1', 'social-research:idea-1', 'risk-research:idea-1']);
  });

  it('tests each real need as its own hypothesis', () => {
    const base = { ideaId: 'i', idea: 'x', revision: 'r', researchTaskId: 't' };
    expect(onMarketResearch({ ...base, evidenceIds: [] })).toEqual([]);
    const out = onMarketResearch({ ...base, evidenceIds: ['E-1'], needs: ['a', 'b', 'c', 'd'] });
    expect(out).toHaveLength(3);
    expect(focusOf(out[1].text)).toBe('b');
  });

  it('turns product questions into customer tasks, capped', () => {
    const out = onProductScan({ ideaId: 'i', idea: 'x', revision: 'r', scanTaskId: 'scan-1', questions: ['a', 'b', 'c', 'd', 'e', ' '] });
    expect(out.filter((t) => t.labels.capability === 'customer-question')).toHaveLength(4); // plus the product-plan task that waits (#41)
    expect(out[0]).toMatchObject({ channel: 'customer-development', labels: { capability: 'customer-question' } });
    expect(out[0].text).toContain('RE: scan-1');
  });
});

describe('#41 product waits for customer answers', () => {
  it('questions come with one product-plan task that needs every question', () => {
    const out = onProductScan({ ideaId: 'idea-9', idea: 'x', questions: ['a?', 'b?'], revision: 'r', scanTaskId: 'msg_scan' });
    expect(out.map((t) => t.labels.capability)).toEqual(['customer-question', 'customer-question', 'product-plan']);
    expect(out[2]).toMatchObject({ channel: 'product-development', needs: ['question:idea-9:scan:0', 'question:idea-9:scan:1'] });
    expect(out[2].text).toMatch(/RE: msg_scan/);
  });
  it('no questions, no waiting task', () => {
    expect(onProductScan({ ideaId: 'i', idea: 'x', questions: [' '], revision: 'r', scanTaskId: 's' })).toEqual([]);
  });
});
