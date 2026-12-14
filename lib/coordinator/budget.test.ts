import { describe, expect, it } from 'vitest';
import type { Action, CreateTask } from './actions';
import { DEFAULT_LIMITS, emptyLedger, guardTasks, limitsFromEnv, similarity, type Limits, type OpenTask } from './budget';

const TODAY = '2026-12-14';
const task = (id: string, capability: string, text: string, hyp?: [string, number]): CreateTask => ({
  kind: 'createTask', id, channel: 'customer-development', text, labels: { capability, step: 's' },
  meta: {
    domain: 'customer', taskType: 'CUSTOMER_RESEARCH', capability, knowledgePaths: [], knowledgeRevision: 'r', attempt: 0,
    ...(hyp && { authorizationRef: { hypothesisId: hyp[0], version: hyp[1] } }),
  },
});
const run = (actions: Action[], over: Partial<Parameters<typeof guardTasks>[0]> = {}) =>
  guardTasks({ actions, ref: 'idea-1', openTasks: [], ledger: emptyLedger(), today: TODAY, ...over });
const kinds = (g: ReturnType<typeof run>) => g.actions.map((a) => a.kind);
const limits = (over: Partial<Limits>) => ({ ...DEFAULT_LIMITS, ...over });

describe('budget guard (#68)', () => {
  it('lets ordinary tasks through and records tasks, cost and depth', () => {
    const g = run([task('q:1', 'customer-question', 'How often do store managers reread incidents?')], { parentTaskId: 'msg_scan' });
    expect(kinds(g)).toEqual(['createTask']);
    expect(g.ledger.ideas['idea-1']).toEqual({ tasks: 1, cost: 1 });
    expect(g.ledger.days[TODAY]).toBe(1);
    expect(g.ledger.depth['q:1']).toBe(1);
  });

  it('passes non-task actions through untouched', () => {
    const other: Action = { kind: 'reject', subject: 'x', reason: 'y' };
    expect(run([other]).actions).toEqual([other]);
  });

  // each cap refuses on its own
  it('cap: tasks per idea', () => {
    const ledger = { ...emptyLedger(), ideas: { 'idea-1': { tasks: 2, cost: 2 } } };
    const g = run([task('q:3', 'customer-question', 'Is pricing a blocker for district managers?')], { ledger, limits: limits({ maxTasksPerIdea: 2 }) });
    expect(g.actions).toEqual([{ kind: 'reject', subject: 'q:3', reason: 'idea budget: 2 tasks already created' }]);
    // another idea still has budget
    expect(kinds(run([task('q:3', 'customer-question', 'Is pricing a blocker for district managers?')], { ref: 'idea-2', ledger, limits: limits({ maxTasksPerIdea: 2 }) }))).toEqual(['createTask']);
  });

  it('cap: cost per idea', () => {
    const ledger = { ...emptyLedger(), ideas: { 'idea-1': { tasks: 1, cost: 58 } } };
    const g = run([task('e:1', 'engineering', 'FEATURE I-1: filter')], { ledger });
    expect(g.outcomes[0]).toMatchObject({ outcome: 'refused', reason: 'idea budget: cost 58 + 5 exceeds 60' });
  });

  it('cap: cost per day, across ideas', () => {
    const ledger = { ...emptyLedger(), days: { [TODAY]: 299 } };
    expect(run([task('v:1', 'verification', 'Verify I-1')], { ledger }).outcomes[0]).toMatchObject({ outcome: 'refused', reason: 'daily budget: cost 299 + 3 exceeds 300' });
    // yesterday's spending doesn't count today
    expect(run([task('v:1', 'verification', 'Verify I-1')], { ledger: { ...emptyLedger(), days: { '2026-12-13': 299 } } }).outcomes[0].outcome).toBe('created');
  });

  it('cap: depth applies to every agent-proposed task, not lifecycle steps', () => {
    const ledger = { ...emptyLedger(), depth: { msg_deep: 3 } };
    // a product question proposed from a depth-3 task would be depth 4
    expect(run([task('q:9', 'customer-question', 'What do shift leads do at night?')], { ledger, parentTaskId: 'msg_deep' }).outcomes[0])
      .toMatchObject({ outcome: 'refused', reason: 'depth 4 exceeds limit 3' });
    // the coordinator's own next step (verify after review) adds no depth
    const g = run([task('v:9', 'verification', 'Verify I-1 at abc')], { ledger, parentTaskId: 'msg_deep' });
    expect(g.outcomes[0].outcome).toBe('created');
    expect(g.ledger.depth['v:9']).toBe(3);
  });

  it('a seeded or founder task starts at depth 0', () => {
    expect(run([task('r:1', 'customer-research', 'Generate a hypothesis')]).ledger.depth['r:1']).toBe(0);
  });

  // near-duplicates
  it('a near-duplicate is merged into the open task instead of created (structured key: same hypothesis version)', () => {
    const open: OpenTask[] = [{ id: 'msg_feat', capability: 'engineering', text: 'FEATURE I-1: add unreviewed filter', ref: 'idea-1', hypothesis: 'H-1v1' }];
    const g = run([task('e:2', 'engineering', 'FEATURE I-2: show only new incidents', ['H-1', 1])], { openTasks: open });
    expect(g.actions).toEqual([{ kind: 'noteOnTask', taskId: 'msg_feat', text: 'Merged a near-duplicate proposal into this task:\nFEATURE I-2: show only new incidents' }]);
    expect(g.outcomes[0]).toEqual({ id: 'e:2', outcome: 'merged', into: 'msg_feat' });
    expect(g.ledger.ideas['idea-1']).toBeUndefined(); // nothing spent
  });

  it('a near-duplicate is merged by text similarity when there is no structured key', () => {
    const open: OpenTask[] = [{ id: 'msg_q', capability: 'customer-question', text: 'How often do store managers reread reviewed incidents?\n\nREF: idea-1', ref: 'idea-1' }];
    const g = run([task('q:2', 'customer-question', 'How often do store managers re-read incidents they reviewed?')], { openTasks: open });
    expect(g.outcomes[0]).toMatchObject({ outcome: 'merged', into: 'msg_q' });
  });

  it('not duplicates: different hypothesis versions, capabilities, ideas, or unrelated text', () => {
    const open: OpenTask[] = [{ id: 'msg_c1', capability: 'customer-critique', text: 'Critique H-1 v1: managers reread incidents', ref: 'idea-1', hypothesis: 'H-1v1' }];
    expect(run([task('c:2', 'customer-critique', 'Critique H-1 v2: managers reread incidents', ['H-1', 2])], { openTasks: open }).outcomes[0].outcome).toBe('created');
    expect(run([task('x', 'market-research', 'Critique H-1 v1: managers reread incidents')], { openTasks: open }).outcomes[0].outcome).toBe('created');
    expect(run([task('c:1', 'customer-critique', 'Critique H-1 v1: managers reread incidents', ['H-1', 1])], { openTasks: open, ref: 'idea-2' }).outcomes[0].outcome).toBe('created');
    expect(run([task('q', 'customer-critique', 'Is the price too high for small chains?')], { openTasks: [{ ...open[0], hypothesis: undefined }] }).outcomes[0].outcome).toBe('created');
  });

  it('the task being worked on is not its own duplicate', () => {
    const open: OpenTask[] = [{ id: 'msg_e0', capability: 'engineering', text: 'FEATURE I-1: filter', ref: 'idea-1', hypothesis: 'H-1v1' }];
    expect(run([task('e:1', 'engineering', 'FEATURE I-1: filter (revision)', ['H-1', 1])], { openTasks: open, parentTaskId: 'msg_e0' }).outcomes[0].outcome).toBe('created');
  });

  it('duplicates within one batch merge into the first', () => {
    const g = run([task('q:a', 'customer-question', 'Do managers check incidents on phones?'), task('q:b', 'customer-question', 'Do managers check the incidents on their phones?')]);
    expect(kinds(g)).toEqual(['createTask', 'noteOnTask']);
    expect(g.outcomes[1]).toMatchObject({ outcome: 'merged', into: 'q:a' });
  });

  // loops
  it('a proposal that repeats a refused one is refused as a loop, even once budget frees up', () => {
    const q = task('q:loop', 'customer-question', 'Would chains pay per store?');
    const first = run([q], { ledger: { ...emptyLedger(), ideas: { 'idea-1': { tasks: 25, cost: 0 } } } });
    expect(first.outcomes[0].outcome).toBe('refused');
    const again = run([{ ...q, id: 'q:loop2', text: 'Would chains pay per store ?' }], { ledger: { ...first.ledger, ideas: {} } });
    expect(again.outcomes[0]).toMatchObject({ outcome: 'refused', reason: 'repeats a refused proposal' });
  });

  it('does not mutate the ledger it was given', () => {
    const ledger = emptyLedger();
    run([task('q:1', 'customer-question', 'x y z')], { ledger });
    expect(ledger).toEqual(emptyLedger());
  });
});

describe('helpers', () => {
  it('similarity ignores case, stop words, plural/tense, data fences and REF lines', () => {
    expect(similarity('Show the reviewed incidents\n\nREF: a', 'show reviewed incident\n\n```json\n{"x":1}\n```')).toBe(1);
    expect(similarity('alpha beta', 'gamma delta')).toBe(0);
  });

  it('limits come from the environment, and bad values are refused', () => {
    expect(limitsFromEnv({})).toEqual(DEFAULT_LIMITS);
    expect(limitsFromEnv({ SF_MAX_TASKS_PER_IDEA: '40', SF_MAX_DEPTH: '2' })).toMatchObject({ maxTasksPerIdea: 40, maxDepth: 2 });
    expect(() => limitsFromEnv({ SF_MAX_COST_PER_DAY: 'lots' })).toThrow(/SF_MAX_COST_PER_DAY must be a positive number/);
  });
});
