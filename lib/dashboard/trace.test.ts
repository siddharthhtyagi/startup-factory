import { describe, expect, it } from 'vitest';
import { buildTraces, openDecisions, type BoardTask } from './trace';

const meta = (id: string, v: number) => '\n\n```json\n' + JSON.stringify({ authorizationRef: { hypothesisId: id, version: v } }) + '\n```';
const t = (p: Partial<BoardTask>): BoardTask => ({ id: Math.random().toString(), channel: 'customer-development', text: '', labels: {}, state: 'completed', result: null, reason: null, blocked: null, by: null, createdAt: '2026-12-13T21:00:00Z', ...p });

describe('buildTraces', () => {
  it('follows a supported hypothesis to its feature', () => {
    const [trace] = buildTraces([
      t({ labels: { step: 'hypothesis' }, result: 'H-3 v1: managers need an unreviewed filter' }),
      t({ labels: { step: 'critique' }, text: 'Critique H-3 v1' + meta('H-3', 1), result: 'SUPPORTED: two sources' }),
      t({ channel: 'product-development', text: 'FEATURE I-1: Filter' + meta('H-3', 1), state: 'ready' }),
    ]);
    expect(trace).toMatchObject({ id: 'H-3', verdict: 'SUPPORTED', issueId: 'I-1', status: 'IN_PROGRESS' });
  });

  it('holds a hypothesis the critic did not support', () => {
    const [trace] = buildTraces([
      t({ labels: { step: 'hypothesis' }, result: 'H-1 v1: x' }),
      t({ labels: { step: 'critique' }, text: 'Critique H-1 v1' + meta('H-1', 1), result: 'NEEDS_MORE_EVIDENCE: thin' }),
    ]);
    expect(trace.status).toBe('HELD');
  });

  it('shows a stale block', () => {
    const [trace] = buildTraces([
      t({ labels: { step: 'hypothesis' }, result: 'H-3 v1: x' }),
      t({ labels: { step: 'critique' }, text: 'Critique' + meta('H-3', 1), result: 'SUPPORTED: ok' }),
      t({ channel: 'product-development', text: 'FEATURE I-1' + meta('H-3', 1), state: 'blocked', blocked: 'authorization stale: H-3 v1 superseded by v2' }),
    ]);
    expect(trace.status).toBe('BLOCKED_STALE');
  });
});

it('lists open decisions only', () => {
  expect(openDecisions([t({ channel: 'decisions', text: 'Founder research request', state: 'ready' }), t({ channel: 'decisions', state: 'completed' })])).toHaveLength(1);
});
