// Trusted acceptance test (#6). Lives OUTSIDE demo-product/ so Factory cannot edit it;
// Sandbox overwrites tests/ with main's copy before running against a candidate SHA.
// Acceptance criterion: filtering to unreviewed returns only unreviewed incidents.
import { describe, expect, it } from 'vitest';
import * as product from '../../demo-product/src/incidents';
import type { Incident } from '../../demo-product/src/incidents';

type FilterFn = (incidents: Incident[], opts: { reviewed: boolean }) => Incident[];
const filterIncidents = (product as Record<string, unknown>).filterIncidents as FilterFn | undefined;

describe('filter incidents by review status', () => {
  it('exports filterIncidents(incidents, { reviewed })', () => {
    expect(filterIncidents, 'feature missing: demo-product does not export filterIncidents').toBeTypeOf('function');
  });

  it('filtering to unreviewed returns only unreviewed incidents', () => {
    const result = filterIncidents!(product.sampleIncidents, { reviewed: false });
    const expected = product.sampleIncidents.filter((i) => !i.reviewed).map((i) => i.id);
    expect(result.every((i) => i.reviewed === false)).toBe(true);
    expect(result.map((i) => i.id).sort()).toEqual(expected.sort());
  });

  it('does not mutate the input list', () => {
    const before = structuredClone(product.sampleIncidents);
    filterIncidents!(product.sampleIncidents, { reviewed: false });
    expect(product.sampleIncidents).toEqual(before);
  });
});
