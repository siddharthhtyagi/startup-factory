// ?preview=N fills a board with N made-up tasks so the layout can be judged at scale. never written to the Board
import type { BoardTask } from './notes';

const CH = ['customer-development', 'product-development', 'verification', 'decisions'] as const;
const STATES = ['ready', 'ready', 'claimed', 'completed', 'completed', 'completed', 'failed', 'blocked'];
const WHAT = ['Interview a store manager about alert noise', 'Find Reddit threads on missed incidents', 'Scan the repo for the incident feed', 'Verify the hide-reviewed filter', 'Decide whether to group false alarms', 'Size the loss-prevention segment', 'Draft I-4: mute scale drift at power-up', 'Re-check H-1 against new evidence'];
const AGENT: Record<string, string> = { 'customer-development': 'researcher-1', 'product-development': 'engineer-1', verification: 'verifier-1', decisions: '' };

export function previewTasks(n: number, ref: string): BoardTask[] {
  return Array.from({ length: Math.min(n, 400) }, (_, i) => {
    const channel = CH[i % 7 === 0 ? 3 : i % 3];
    const state = channel === 'decisions' ? 'ready' : STATES[(i * 5) % STATES.length];
    return {
      id: `preview-${i}`,
      channel,
      text: `${WHAT[i % WHAT.length]} (#${i + 1})${i === 0 ? `\nIDEA: Preview of ${n} notes` : ''}\nREF: ${ref}`,
      labels: {},
      state,
      result: state === 'completed' ? 'Done.' : state === 'failed' ? 'Failed: example failure' : null,
      reason: null,
      blocked: state === 'blocked' ? 'waiting on another task' : null,
      claimedBy: state === 'claimed' ? AGENT[channel] || null : null,
      createdBy: i % 4 === 0 ? 'engineer-1' : 'orchestrator',
      createdAt: new Date(Date.UTC(2026, 11, 13, 20, 0, i)).toISOString(),
    };
  });
}
