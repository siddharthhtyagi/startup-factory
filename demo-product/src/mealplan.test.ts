import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGroceryList, compareReceipt, ingredients, planWeek, recipes } from './mealplan.ts';

test('planWeek returns 7 distinct dinners within the cap', () => {
  const plan = planWeek(80, 2);
  assert.equal(plan.dinners.length, 7);
  assert.equal(new Set(plan.dinners.map((d) => d.id)).size, 7);
  assert.ok(plan.estimatedTotal <= 80);
  const sum = plan.groceryList.reduce((s, l) => s + Math.round(l.estimatedCost * 100), 0) / 100;
  assert.equal(plan.estimatedTotal, sum);
});

test('planWeek respects dietary exclusions by category and name', () => {
  const plan = planWeek(200, 4, ['meat', 'fish', 'peanuts']);
  for (const d of plan.dinners) {
    for (const n of Object.keys(d.perServing)) {
      assert.ok(!['meat', 'fish'].includes(ingredients[n].category), `${d.name} has ${n}`);
      assert.notEqual(n, 'peanuts');
    }
  }
});

test('planWeek rejects a cap too low or too many exclusions', () => {
  assert.throws(() => planWeek(5, 4), /over the \$5\.00 cap/);
  assert.throws(() => planWeek(500, 2, ['gluten', 'dairy', 'meat']), /need 7/);
});

test('grocery list merges a shared ingredient into one line with combined quantity', () => {
  const rice = recipes.filter((r) => ['R1', 'R5'].includes(r.id));
  const list = buildGroceryList(rice, 3);
  const lines = list.filter((l) => l.name === 'rice');
  assert.equal(lines.length, 1);
  assert.equal(lines[0].quantity, 3); // 0.5 cup x 3 people x 2 dinners
  assert.equal(lines[0].estimatedCost, 0.9);
});

test('compareReceipt shows the difference from the cap', () => {
  const plan = planWeek(80, 2);
  assert.deepEqual(compareReceipt(plan, 92.35), { cap: 80, receiptTotal: 92.35, difference: 12.35, message: '$12.35 over cap' });
  assert.equal(compareReceipt(plan, 71.1).difference, -8.9);
  assert.equal(compareReceipt(plan, 71.1).message, '$8.90 under cap');
  assert.equal(compareReceipt(plan, 80).message, 'exactly at cap');
});
