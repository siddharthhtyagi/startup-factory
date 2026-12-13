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

test('filterIncidents returns only matching reviewed state', () => {
  assert.deepEqual(filterIncidents(sampleIncidents, { reviewed: true }).map((i) => i.id), ['INC-101', 'INC-104', 'INC-106']);
  assert.deepEqual(filterIncidents(sampleIncidents, { reviewed: false }).map((i) => i.id), ['INC-102', 'INC-103', 'INC-105']);
});

test('filterIncidents does not mutate input', () => {
  const before = structuredClone(sampleIncidents);
  const result = filterIncidents(sampleIncidents, { reviewed: true });
  assert.notEqual(result, sampleIncidents);
  assert.deepEqual(sampleIncidents, before);
});
