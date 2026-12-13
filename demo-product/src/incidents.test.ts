import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listIncidents, markReviewed, renderIncidents, sampleIncidents } from './incidents.ts';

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
