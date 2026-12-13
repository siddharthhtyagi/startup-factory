import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  countUnreviewed,
  createReviewStore,
  filterIncidents,
  incidentListView,
  listIncidents,
  markReviewed,
  memoryBackend,
  renderIncidents,
  reviewStatus,
  sampleIncidents,
} from './incidents.ts';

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

test('filterIncidents to unreviewed returns only unreviewed incidents', () => {
  const result = filterIncidents(sampleIncidents, { reviewed: false });
  assert.deepEqual(result.map((i) => i.id).sort(), ['INC-102', 'INC-103', 'INC-105']);
});

test('filterIncidents does not mutate input', () => {
  const before = structuredClone(sampleIncidents);
  filterIncidents(sampleIncidents, { reviewed: false });
  assert.deepEqual(sampleIncidents, before);
});

test('filterIncidents with no options returns everything', () => {
  assert.equal(filterIncidents(sampleIncidents).length, sampleIncidents.length);
});

test('markReviewed records reviewer name and time', () => {
  const next = markReviewed(sampleIncidents, 'INC-102', { by: 'Dana', at: '2026-12-07T10:00:00Z' });
  const inc = next.find((i) => i.id === 'INC-102')!;
  assert.equal(inc.reviewed, true);
  assert.deepEqual(inc.review, { by: 'Dana', at: '2026-12-07T10:00:00Z' });
  assert.equal(reviewStatus(inc), 'Reviewed by Dana at 2026-12-07T10:00:00Z');
});

test('markReviewed defaults the time to now', () => {
  const before = Date.now();
  const inc = markReviewed(sampleIncidents, 'INC-103', { by: 'Dana' }).find((i) => i.id === 'INC-103')!;
  assert.ok(Date.parse(inc.review!.at) >= before);
});

test('markReviewed keeps the first review', () => {
  const once = markReviewed(sampleIncidents, 'INC-102', { by: 'Dana', at: '2026-12-07T10:00:00Z' });
  const twice = markReviewed(once, 'INC-102', { by: 'Lee', at: '2026-12-08T10:00:00Z' });
  assert.equal(twice.find((i) => i.id === 'INC-102')?.review?.by, 'Dana');
});

test('markReviewed rejects a blank reviewer name', () => {
  assert.throws(() => markReviewed(sampleIncidents, 'INC-102', { by: '  ' }));
});

test('reviewStatus for unreviewed and legacy reviewed incidents', () => {
  assert.equal(reviewStatus(sampleIncidents.find((i) => i.id === 'INC-102')!), 'Unreviewed');
  assert.equal(reviewStatus(sampleIncidents.find((i) => i.id === 'INC-101')!), 'Reviewed');
});

test('incidentListView with unreviewed only shows unreviewed and the count', () => {
  const view = incidentListView(sampleIncidents, { unreviewedOnly: true });
  assert.deepEqual(view.incidents.map((i) => i.id), ['INC-105', 'INC-103', 'INC-102']);
  assert.equal(view.unreviewedCount, 3);
});

test('incidentListView without the filter shows all incidents and the same count', () => {
  const view = incidentListView(sampleIncidents);
  assert.equal(view.incidents.length, sampleIncidents.length);
  assert.equal(view.unreviewedCount, 3);
});

test('incidentListView count updates after a review', () => {
  const next = markReviewed(sampleIncidents, 'INC-102', { by: 'Dana' });
  const view = incidentListView(next, { unreviewedOnly: true });
  assert.equal(view.unreviewedCount, 2);
  assert.ok(!view.incidents.some((i) => i.id === 'INC-102'));
});

test('district manager sees reviewer inline in a store list', () => {
  const next = markReviewed(sampleIncidents, 'INC-102', { by: 'Dana', at: '2026-12-07T10:00:00Z' });
  const view = incidentListView(next, { store: 'Fremont #3' });
  assert.deepEqual(view.incidents.map((i) => i.id), ['INC-106', 'INC-102']);
  assert.equal(view.unreviewedCount, 0);
  assert.match(renderIncidents(view.incidents), /\[x\] INC-102 .* \(Reviewed by Dana at 2026-12-07T10:00:00Z\)/);
});

test('review persists across reloads and devices sharing a backend', async () => {
  const backend = memoryBackend();
  const storeDevice = createReviewStore(backend);
  await storeDevice.markReviewed('INC-102', { by: 'Dana', at: '2026-12-07T10:00:00Z' });

  // A fresh store instance stands in for a page reload or a second device.
  const otherDevice = createReviewStore(backend);
  const incidents = await otherDevice.apply(sampleIncidents);
  const inc = incidents.find((i) => i.id === 'INC-102')!;
  assert.equal(inc.reviewed, true);
  assert.deepEqual(inc.review, { by: 'Dana', at: '2026-12-07T10:00:00Z' });
  assert.equal(countUnreviewed(incidents), 2);
  assert.equal(sampleIncidents.find((i) => i.id === 'INC-102')?.reviewed, false);
});

test('review store keeps the first review and rejects blank names', async () => {
  const store = createReviewStore(memoryBackend());
  await store.markReviewed('INC-103', { by: 'Dana', at: '2026-12-07T10:00:00Z' });
  const second = await store.markReviewed('INC-103', { by: 'Lee' });
  assert.equal(second.by, 'Dana');
  await assert.rejects(store.markReviewed('INC-105', { by: '' }));
});
