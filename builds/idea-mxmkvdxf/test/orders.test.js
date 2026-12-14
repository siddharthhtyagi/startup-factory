'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateOrder, validateFollowup, buildOrder, summarize, toCsv, MIN_ORDERS_PER_SIGNAL,
} = require('../lib/orders');

const valid = { variant: 'tuna', channel: 'pickup', priceTier: '9-10', reason: 'protein', worry: 'smell' };

function make(fields, n, repeat = null) {
  return Array.from({ length: n }, () => ({ ...valid, ...fields, repeat }));
}

test('accepts a complete order', () => {
  assert.deepEqual(validateOrder(valid), { ok: true, order: valid });
});

test('requires the survey answers and rejects unknown values', () => {
  const noSurvey = validateOrder({ ...valid, reason: undefined, worry: '' });
  assert.equal(noSurvey.ok, false);
  assert.equal(noSurvey.errors.length, 2);
  assert.equal(validateOrder({ ...valid, priceTier: '13-15' }).ok, false);
  assert.equal(validateOrder({ ...valid, variant: 'toString' }).ok, false);
  assert.equal(validateOrder(null).ok, false);
});

test('follow-up accepts yes/maybe/no only', () => {
  assert.deepEqual(validateFollowup({ repeat: 'yes' }), { ok: true, repeat: 'yes' });
  assert.equal(validateFollowup({ repeat: 'sure' }).ok, false);
});

test('buildOrder schedules the follow-up 2 to 4 weeks out', () => {
  const order = buildOrder(valid, { id: 'abc', now: new Date('2026-01-01T00:00:00Z') });
  assert.equal(order.followupFrom, '2026-01-15T00:00:00.000Z');
  assert.equal(order.followupUntil, '2026-01-29T00:00:00.000Z');
  assert.equal(order.repeat, null);
});

test('no orders means not enough data', () => {
  const s = summarize([]);
  assert.equal(s.decision, 'not enough data');
  assert.equal(s.tunaSignal.passed, false);
  assert.equal(s.salmonSignal.passed, false);
});

test('tuna passes when it beats cheese and buyers cite protein', () => {
  const s = summarize([...make({ variant: 'tuna' }, 7), ...make({ variant: 'cheese', reason: 'taste' }, 3)]);
  assert.equal(s.tunaSignal.passed, true);
  assert.equal(s.decision, 'continue');
});

test('tuna fails when buyers do not cite protein', () => {
  const s = summarize([...make({ variant: 'tuna', reason: 'taste' }, 7), ...make({ variant: 'cheese' }, 3)]);
  assert.equal(s.tunaSignal.passed, false);
  assert.equal(s.decision, 'stop');
});

test('salmon waits for follow-ups, then passes on $9+ repeat buyers', () => {
  const salmon = { variant: 'salmon', reason: 'keto', priceTier: '11-12' };
  assert.equal(summarize(make(salmon, MIN_ORDERS_PER_SIGNAL)).decision, 'waiting for follow-ups');
  const s = summarize([...make(salmon, 6, 'yes'), ...make(salmon, 4, 'no')]);
  assert.equal(s.salmonSignal.passed, true);
  assert.equal(s.decision, 'continue');
});

test('salmon bought mostly out of curiosity counts as novelty and stops', () => {
  const s = summarize(make({ variant: 'salmon', reason: 'curiosity', priceTier: '11-12' }, 10, 'yes'));
  assert.equal(s.salmonSignal.passed, false);
  assert.equal(s.decision, 'stop');
});

test('salmon selling only at $6-8 does not pass', () => {
  const s = summarize(make({ variant: 'salmon', reason: 'keto', priceTier: '6-8' }, 10, 'yes'));
  assert.equal(s.salmonSignal.passed, false);
});

test('CSV has a header and one row per order', () => {
  const csv = toCsv([buildOrder(valid, { id: 'x1', now: new Date(0) })]);
  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^id,createdAt,variant,priceTier,channel,reason,worry,repeat/);
  assert.match(lines[1], /^x1,1970-01-01T00:00:00.000Z,tuna,9-10,pickup,protein,smell,,$/);
});
