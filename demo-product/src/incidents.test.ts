import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterIncidents, listIncidents, markReviewed, renderIncidents, sampleIncidents } from './incidents.ts';

test('listIncidents sorts newest first', () => {
  assert.equal(listIncidents()[0].id, 'INC-106');
});

test('markReviewed does not mutate input', () => {
  const next = markReviewed(sampleIncidents, 'INC-102');
  assert.equal(next.find((i) => i.id === 'INC-102')?.reviewed, true);
  assert.equal(sampleIncidents.find((i) => i.id === 'INC-102')?.reviewed, false);
});

test('markReviewed rejects unknown id', () => {
  assert.throws(() => markReviewed(sampleIncidents, 'NOPE'));
});

test('renderIncidents shows review state', () => {
  assert.match(renderIncidents(sampleIncidents), /\[ \] INC-102/);
});

test('filterIncidents to unreviewed returns exactly the unreviewed incidents in order', () => {
  const result = filterIncidents(sampleIncidents, { reviewed: false });
  assert.deepEqual(result.map((i) => i.id), ['INC-102', 'INC-103', 'INC-105']);
  assert.ok(result.every((i) => i.reviewed === false));
});

test('filterIncidents does not mutate input', () => {
  const input = structuredClone(sampleIncidents);
  const before = structuredClone(input);
  filterIncidents(input, { reviewed: false });
  assert.deepEqual(input, before);
});

test('filterIncidents handles empty and all-reviewed lists', () => {
  assert.deepEqual(filterIncidents([], { reviewed: false }), []);
  const allReviewed = sampleIncidents.map((i) => ({ ...i, reviewed: true }));
  assert.deepEqual(filterIncidents(allReviewed, { reviewed: false }), []);
});
