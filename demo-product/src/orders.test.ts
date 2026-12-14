import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  type Order,
  VENTED_FRIES_LINE,
  renderOrderPage,
  setFriesOnTop,
  summarizeCrispnessTest,
  ticketLines,
} from './orders.ts';

const salad = { name: 'Fry Salad', isFrySalad: true };
const soda = { name: 'Soda', isFrySalad: false };

for (const mode of ['takeout', 'delivery'] as const) {
  test(`${mode} fry salad ticket lists the vented fries container as its own line`, () => {
    const lines = ticketLines({ id: 'ORD-1', mode, items: [salad, soda] });
    assert.deepEqual(lines, ['ORD-1 ' + mode.toUpperCase(), 'Fry Salad', `${VENTED_FRIES_LINE} (Fry Salad)`, 'Soda']);
  });
}

test('dine-in and non-fry-salad items get no vented container line', () => {
  assert.ok(!ticketLines({ id: 'ORD-2', mode: 'dine-in', items: [salad] }).some((l) => l.includes('vented')));
  assert.ok(!ticketLines({ id: 'ORD-3', mode: 'takeout', items: [soda] }).some((l) => l.includes('vented')));
});

test('order page tells the customer fries come packed separately and offers on top', () => {
  const page = renderOrderPage({ id: 'ORD-4', mode: 'delivery', items: [salad] });
  assert.match(page, /packed separately in a vented container/);
  assert.match(page, /\[ \] Place fries on top of the salad instead/);
});

test('choosing fries on top updates page and ticket without mutating input', () => {
  const order: Order = { id: 'ORD-5', mode: 'takeout', items: [salad, soda] };
  const next = setFriesOnTop(order, 0, true);
  assert.equal(order.items[0].fryPacking, undefined);
  assert.match(renderOrderPage(next), /\[x\] Place fries on top/);
  assert.deepEqual(ticketLines(next), ['ORD-5 TAKEOUT', 'Fry Salad (fries on top)', 'Soda']);
  assert.ok(ticketLines(setFriesOnTop(next, 0, false)).includes(`${VENTED_FRIES_LINE} (Fry Salad)`));
});

test('setFriesOnTop rejects items without a packing choice', () => {
  assert.throws(() => setFriesOnTop({ id: 'ORD-6', mode: 'takeout', items: [soda] }, 0, true));
  assert.throws(() => setFriesOnTop({ id: 'ORD-7', mode: 'dine-in', items: [salad] }, 0, true));
});

test('summarizeCrispnessTest compares mean 1-5 scores by packing', () => {
  const result = summarizeCrispnessTest([
    { packing: 'separate', score: 4 },
    { packing: 'separate', score: 5 },
    { packing: 'on-top', score: 2 },
    { packing: 'on-top', score: 3 },
  ]);
  assert.deepEqual(result, { separate: 4.5, onTop: 2.5, separateIsCrisper: true });
  assert.throws(() => summarizeCrispnessTest([{ packing: 'separate', score: 6 }]));
  assert.throws(() => summarizeCrispnessTest([{ packing: 'separate', score: 4 }]));
});
