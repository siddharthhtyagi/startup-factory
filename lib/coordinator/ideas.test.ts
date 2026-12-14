import { describe, expect, it } from 'vitest';
import { buildPath, focusOf, ideaOf, onIdea, onMarketResearch, onPlan, onProductScan, planOf, refOf } from './ideas';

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

describe('#76 a plan turns into a build', () => {
  it('posts one idea-build task for engineering, scoped to the idea\'s own folder', () => {
    const [t, ...rest] = onPlan({ ideaId: 'loop-x', idea: 'Shared incident inbox', plan: 'A list with a\nreviewed toggle', revision: 'r', planTaskId: 'msg_plan' });
    expect(rest).toEqual([]);
    expect(t).toMatchObject({ id: 'idea-build:loop-x', channel: 'product-development', labels: { capability: 'idea-build' } });
    expect(t.meta?.knowledgePaths).toEqual(['builds/loop-x/']);
    expect(planOf(t.text)).toBe('A list with a\nreviewed toggle');
    expect(refOf(t.text)).toBe('loop-x');
    expect(ideaOf(t.text)).toBe('Shared incident inbox');
  });
  it('builds nothing from an empty plan, and keeps folder names safe', () => {
    expect(onPlan({ ideaId: 'i', idea: 'x', plan: '  ', revision: 'r', planTaskId: 'p' })).toEqual([]);
    expect(buildPath('idea/../x y')).toBe('builds/idea-..-x-y/');
  });
});
