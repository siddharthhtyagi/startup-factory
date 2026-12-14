'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { splitTips, toCents, formatCents, ROLE_WEIGHTS } = require('../tip-split.js');

const sum = rows => rows.reduce((s, r) => s + r.cents, 0);

test('role weights match the plan', () => {
  assert.deepEqual({ ...ROLE_WEIGHTS }, { server: 1, busser: 0.5, bar: 0.75 });
});

test('splits by hours times role weight', () => {
  // Weighted hours: 8, 4 (8 x 0.5), 8 (8 x 1) -> $200 total => 80 / 40 / 80
  const out = splitTips([
    { name: 'Ana', role: 'server', hours: 8 },
    { name: 'Ben', role: 'busser', hours: 8 },
    { name: 'Cy', role: 'server', hours: 8 },
  ], 200);
  assert.deepEqual(out.map(r => r.cents), [8000, 4000, 8000]);
});

test('bar weight is 0.75', () => {
  const out = splitTips([
    { name: 'Ana', role: 'server', hours: 4 },
    { name: 'Dee', role: 'bar', hours: 4 },
  ], 70);
  // 4 vs 3 weighted hours
  assert.deepEqual(out.map(r => r.cents), [4000, 3000]);
});

test('rounding leftovers so payouts add up exactly', () => {
  const out = splitTips([
    { name: 'A', role: 'server', hours: 1 },
    { name: 'B', role: 'server', hours: 1 },
    { name: 'C', role: 'server', hours: 1 },
  ], 100);
  assert.equal(sum(out), 10000);
  assert.deepEqual(out.map(r => r.cents), [3334, 3333, 3333]);
});

test('payouts always sum to the total across many messy inputs', () => {
  const roles = ['server', 'busser', 'bar'];
  let seed = 42;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let t = 0; t < 500; t++) {
    const n = 1 + Math.floor(rand() * 12);
    const workers = Array.from({ length: n }, (_, i) => ({
      name: `W${i}`,
      role: roles[Math.floor(rand() * 3)],
      hours: Math.round(rand() * 1200) / 100 + 0.25,
    }));
    const total = Math.round(rand() * 500000) / 100;
    const out = splitTips(workers, total);
    assert.equal(sum(out), toCents(total));
    assert.ok(out.every(r => r.cents >= 0));
  }
});

test('handles float totals like 0.1 + 0.2 without drift', () => {
  const out = splitTips([{ name: 'A', role: 'server', hours: 2 }], 0.1 + 0.2);
  assert.equal(out[0].cents, 30);
});

test('zero tips gives zero payouts', () => {
  const out = splitTips([{ name: 'A', role: 'bar', hours: 5 }], 0);
  assert.deepEqual(out.map(r => r.cents), [0]);
});

test('rejects bad input', () => {
  assert.throws(() => splitTips([], 10), /at least one worker/);
  assert.throws(() => splitTips([{ name: 'A', role: 'chef', hours: 1 }], 10), /unknown role/);
  assert.throws(() => splitTips([{ name: 'A', role: 'server', hours: -1 }], 10), /hours/);
  assert.throws(() => splitTips([{ name: 'A', role: 'server', hours: 1 }], -5), /Total tips/);
  assert.throws(() => splitTips([{ name: 'A', role: 'server', hours: 0 }], 10), /weighted hours/);
});

test('formats cents as dollars', () => {
  assert.equal(formatCents(123456), '$1,234.56');
  assert.equal(formatCents(5), '$0.05');
});
