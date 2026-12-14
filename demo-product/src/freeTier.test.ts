import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  features, freeTierChangelog, newPaidFeatureNotice, pledge, qaFreeAccount, releaseViolations,
  renderChangelog, renderPledgeScreen, renderPricingPage, tapsBetween,
} from './freeTier.ts';

const required = ['Barcode scanning', 'Food search', 'Daily calorie target', 'Daily calorie log'];

test('pricing page and in-app screen list every pledged feature under a dated pledge', () => {
  for (const page of [renderPricingPage(), renderPledgeScreen()]) {
    assert.match(page, /Never removed from free \(pledged \d{4}-\d{2}-\d{2}\)/);
    for (const name of required) assert.ok(page.includes(`- ${name}`), name);
  }
});

test('pledge screen is two taps or fewer from settings', () => {
  const taps = tapsBetween('settings', 'free-pledge');
  assert.ok(taps >= 0 && taps <= 2);
});

test('changelog dates every free-tier change', () => {
  assert.ok(freeTierChangelog.every((c) => /^\d{4}-\d{2}-\d{2}/.test(c.date)));
  assert.match(renderChangelog(), /^2026-12-13 added Barcode scanning/m);
});

test('release check passes for current catalog', () => {
  assert.deepEqual(releaseViolations(), []);
});

test('release check fails when a pledged feature is gated behind payment', () => {
  const gated = features.map((f) => (f.id === 'food-search' ? { ...f, tier: 'paid' as const } : f));
  assert.match(releaseViolations(gated).join('\n'), /Food search is gated behind payment/);
});

test('release check fails on undated changelog entries', () => {
  const log = [...freeTierChangelog, { date: 'soon', featureId: 'food-search', change: 'changed' as const, note: '' }];
  assert.match(releaseViolations(features, pledge, log).join('\n'), /no valid date/);
});

test('free users get a notice naming the new paid feature and confirming pledge', () => {
  const notice = newPaidFeatureNotice('free', 'meal-plans');
  assert.match(notice ?? '', /New: Meal plans/);
  assert.match(notice ?? '', /No pledged free feature changed/);
  assert.equal(newPaidFeatureNotice('paid', 'meal-plans'), null);
});

test('notice refuses to confirm when the pledge is broken', () => {
  const gated = features.map((f) => (f.id === 'barcode-scan' ? { ...f, tier: 'paid' as const } : f));
  assert.throws(() => newPaidFeatureNotice('free', 'meal-plans', gated));
});

test('QA: every pledged feature works for a free account', () => {
  assert.deepEqual(qaFreeAccount(), []);
  const gated = features.map((f) => (f.id === 'calorie-log' ? { ...f, tier: 'paid' as const } : f));
  assert.deepEqual(qaFreeAccount(gated), ['calorie-log']);
});
