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
    expect(out).toHaveLength(4);
    expect(out[0]).toMatchObject({ channel: 'customer-development', labels: { capability: 'customer-question' } });
    expect(out[0].text).toContain('RE: scan-1');
  });
});

describe('#77 founder loop', () => {
  it('asks the founder at most two questions per agent, in #decisions', async () => {
    const { onFounderQuestions } = await import('./ideas');
    const out = onFounderQuestions({ ideaId: 'i', idea: 'x', agent: 'researcher-1', questions: ['who exactly?', 'why you?', 'third', ''], revision: 'r' });
    expect(out.map((t) => [t.channel, t.labels.capability])).toEqual([
      ['decisions', 'founder-question'],
      ['decisions', 'founder-question'],
    ]);
    expect(out[0].text).toMatch(/^researcher-1 asks you: who exactly\?/);
  });

  it('turns a founder message into a reply task for the engineer on the chat thread', async () => {
    const { onBuildMessage } = await import('./ideas');
    const t = onBuildMessage({ ideaId: 'i', idea: 'x', threadId: 'msg_9', revision: 'r', n: 3 });
    expect(t).toMatchObject({ channel: 'product-development', labels: { capability: 'builder-reply' } });
    expect(t.text).toContain('RE: msg_9');
  });
});
