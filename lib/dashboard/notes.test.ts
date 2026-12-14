import { describe, expect, it } from 'vitest';
import { agents, questionLoops, visible, boardView, cleanBody, doneByIdea, humanError, toNote, type BoardTask } from './notes';

const t = (p: Partial<BoardTask>): BoardTask => ({
  id: Math.random().toString(36), channel: 'customer-development', text: '', labels: {}, state: 'ready',
  result: null, reason: null, blocked: null, claimedBy: null, createdBy: 'orchestrator', createdAt: '2026-12-13T22:00:00Z', ...p,
});

describe('boardView', () => {
  const idea = 'Market research\n\nREF: idea-2\nIDEA: incident app for stores\n\n```json\n{}\n```';
  const tasks = [
    t({ text: 'old\n\nREF: idea-1\nIDEA: old idea', createdAt: '2026-12-13T21:00:00Z' }),
    t({ text: idea, state: 'claimed', claimedBy: 'researcher-1', labels: { capability: 'market-research' } }),
    t({ text: 'Product development asks: hide or sort?\n\nREF: idea-2', createdBy: 'engineer-1', state: 'completed', labels: { capability: 'customer-question' }, createdAt: '2026-12-13T22:01:00Z' }),
    t({ channel: 'decisions', text: 'Pick a pivot\n\nREF: idea-2', createdAt: '2026-12-13T22:02:00Z' }),
  ];
  const view = boardView(tasks, 'idea-2');

  it('starts empty with no idea picked', () => {
    expect(boardView(tasks, null).notes).toEqual([]);
  });

  it('shows only the picked idea', () => {
    expect(view.ref).toBe('idea-2');
    expect(view.idea).toBe('incident app for stores');
    expect(view.notes).toHaveLength(3);
  });

  it('puts notes in the right column with the agent who has them', () => {
    expect(view.notes.map((n) => [n.column, n.agent])).toEqual([
      ['doing', 'researcher-1'],
      ['done', 'researcher-2'],
      ['you', null],
    ]);
  });

  it('records handoffs between teams', () => {
    expect(view.handoffs).toEqual([expect.objectContaining({ from: 'product', to: 'customer' })]);
  });
});

it('strips bookkeeping from the note body', () => {
  expect(cleanBody('Do it\n\nREF: x\nIDEA: y\n\n```json\n{}\n```')).toBe('Do it');
});

describe('#39 demo story', () => {
  const base = { labels: {}, result: null, reason: null, blocked: null, claimedBy: null, createdBy: null, createdAt: '2026-12-13T23:00:00Z' };
  it('shows the stale founder decision in the "you" column of its idea', () => {
    const view = boardView(
      [
        { ...base, id: 'd', channel: 'decisions', state: 'ready', text: 'I-1 "Filter incidents" was authorized by H-1 v1, but new evidence made v2 REVISE (its candidate already passed tests). Approve to re-authorize at v2, or reject.\n\nREF: demo-incident-desk' },
        { ...base, id: 'x', channel: 'decisions', state: 'ready', text: 'unrelated\n\nREF: other' },
      ],
      'demo-incident-desk',
    );
    expect(view.notes).toHaveLength(1);
    expect(view.notes[0]).toMatchObject({ team: 'founder', column: 'you' });
    expect(view.notes[0].title).toMatch(/authorized by H-1 v1, but new evidence made v2 REVISE/);
  });

  it('turns raw API errors into one plain sentence', () => {
    expect(humanError('Invalid request: result should NOT be longer than 1000 characters')).toMatch(/too long for the Board/);
    expect(toNote({ ...base, id: 'f', channel: 'customer-development', state: 'failed', reason: 'Invalid request: result should NOT be longer than 1000 characters', text: 'Critique' }).result).not.toMatch(/Invalid request/);
  });
});

it('groups finished tasks by idea for the done page', () => {
  const done = doneByIdea([
    t({ text: 'a\n\nREF: idea-1\nIDEA: first', state: 'completed', createdAt: '2026-12-13T21:00:00Z' }),
    t({ text: 'b\n\nREF: idea-2\nIDEA: second', state: 'completed', createdAt: '2026-12-13T22:00:00Z' }),
    t({ text: 'c\n\nREF: idea-2', state: 'failed' }),
  ]);
  expect(done.map((g) => [g.idea, g.notes.length])).toEqual([['second', 1], ['first', 1]]);
});

describe('questionLoops (#41)', () => {
  const q = (state: BoardTask['state']) => t({ text: 'Product development asks: x?\n\nREF: i\nRE: msg_scan', labels: { capability: 'customer-question' }, state });
  const plan = (state: BoardTask['state']) => t({ id: 'plan', channel: 'product-development', text: 'Plan\n\nREF: i\nRE: msg_scan', labels: { capability: 'product-plan' }, state });
  it('shows asked, answered and whether product resumed', () => {
    expect(questionLoops([q('completed'), q('ready'), plan('waiting' as BoardTask['state'])])).toEqual([{ planId: 'plan', asked: 2, answered: 1, resumed: 'waiting' }]);
    expect(questionLoops([q('completed'), q('completed'), plan('completed')])[0]).toMatchObject({ answered: 2, resumed: 'done' });
  });
});

describe('visible', () => {
  it('drops cancelled tasks and failures a later run of the same task fixed', () => {
    const failed = t({ id: 'f', text: 'Verify I-1', labels: { capability: 'verification' }, channel: 'verification', state: 'failed', createdAt: '2026-12-13T22:00:00Z' });
    const fixed = t({ id: 'ok', text: 'Verify I-1', labels: { capability: 'verification' }, channel: 'verification', state: 'completed', createdAt: '2026-12-13T22:05:00Z' });
    const other = t({ id: 'still', text: 'Verify I-2', labels: { capability: 'verification' }, channel: 'verification', state: 'failed' });
    const gone = t({ id: 'c', state: 'cancelled' });
    expect(visible([failed, fixed, other, gone]).map((x) => x.id)).toEqual(['ok', 'still']);
  });
});

describe('agents', () => {
  it('lists every worker profile, the ones holding a claim first, with what they hold', () => {
    const roster = agents([
      t({ id: 'a', text: 'Answer the question\nREF: x', state: 'claimed', claimedBy: 'researcher-2', labels: { capability: 'customer-question' } }),
      t({ id: 'b', state: 'completed', claimedBy: null }),
    ]);
    expect(roster[0]).toEqual({
      name: 'researcher-2',
      team: 'customer',
      jobs: ['answering product questions'],
      task: { id: 'a', title: 'Answer the question', ref: 'x', job: 'answering product questions' },
    });
    // one name, several jobs: the UI says which one it is on
    expect(roster.find((r) => r.name === 'engineer-1')?.jobs).toEqual(expect.arrayContaining(['planning the first version', 'building the first version']));
    expect(roster.filter((r) => r.task)).toHaveLength(1);
    expect(roster.map((r) => r.name)).toContain('strategist-1');
  });
});
