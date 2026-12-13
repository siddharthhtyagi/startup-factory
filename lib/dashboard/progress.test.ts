import { describe, expect, it } from 'vitest';
import { progress } from './progress';

const step = (text: string, i: number) => ({ id: String(i), text, at: `2026-12-13T22:00:0${i}Z` });

describe('progress', () => {
  it('shows done, current and left while an agent works', () => {
    const p = progress('market-research', 'claimed', [step('▸ #0 Picked up', 0), step('▸ #1 Read', 1), step('▸ #2 Search', 2), step('▸ Searching the web: incident apps', 3)]);
    expect(p.stages.map((s) => s.status)).toEqual(['done', 'done', 'current', 'left', 'left']);
    expect(p.stages[2].details).toEqual(['Searching the web: incident apps']);
    expect(p.percent).toBe(40);
  });

  it('is full once the task completes', () => {
    expect(progress('market-research', 'completed', []).percent).toBe(100);
  });

  it('starts at zero before anyone claims it', () => {
    expect(progress('product-scan', 'ready', []).done).toBe(0);
  });

  it('marks the stage it stopped on when it fails', () => {
    const p = progress('customer-question', 'failed', [step('▸ #0 Picked up', 0), step('▸ #2 Research', 1)]);
    expect(p.stages[2].status).toBe('failed');
  });
});
