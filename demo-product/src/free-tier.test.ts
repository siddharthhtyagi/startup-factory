import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLEDGE_DATE,
  appFeatures,
  buildNewPaidFeatureNotice,
  checkPledgeGate,
  freeTierChangelog,
  pledgedFreeFeatures,
  qaPledgedFeaturesForFreeAccount,
  recordFreeTierChange,
  renderFreeTierChangelog,
  renderInAppPledgeScreen,
  renderPricingPage,
  tapsFromSettings,
} from './free-tier.ts';

test('pledge lists the required free features by name, dated', () => {
  const names = pledgedFreeFeatures.map((f) => f.name);
  for (const required of ['Barcode scanning', 'Food search', 'Daily calorie target', 'Daily calorie log']) {
    assert.ok(names.includes(required), `pledge must cover ${required}`);
  }
  assert.match(PLEDGE_DATE, /^\d{4}-\d{2}-\d{2}$/);
});

test('pricing page and in-app screen list every pledged feature under the dated pledge', () => {
  const pledgeLine = new RegExp(`never removed from free \\(pledged ${PLEDGE_DATE}\\)`, 'i');
  for (const screen of [renderPricingPage(), renderInAppPledgeScreen()]) {
    assert.match(screen, pledgeLine);
    for (const feature of pledgedFreeFeatures) {
      assert.ok(screen.includes(feature.name), `screen must list ${feature.name} by name`);
    }
  }
});

test('both pledge surfaces are reachable in two taps or fewer from settings', () => {
  for (const [screen, taps] of Object.entries(tapsFromSettings)) {
    assert.ok(taps <= 2, `${screen} takes ${taps} taps`);
  }
});

test('public changelog records every free-tier change with a date', () => {
  assert.ok(freeTierChangelog.length > 0);
  const rendered = renderFreeTierChangelog();
  for (const entry of freeTierChangelog) {
    assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(rendered.includes(`${entry.date}: ${entry.change}`));
  }
});

test('recordFreeTierChange appends without mutating, and requires a date and a description', () => {
  const next = recordFreeTierChange(freeTierChangelog, { date: '2026-12-14', change: 'Food database grew; still free' });
  assert.equal(next.length, freeTierChangelog.length + 1);
  assert.equal(next.at(-1)?.date, '2026-12-14');
  assert.ok(!freeTierChangelog.some((e) => e.date === '2026-12-14'));
  assert.throws(() => recordFreeTierChange(freeTierChangelog, { date: 'today', change: 'x' }));
  assert.throws(() => recordFreeTierChange(freeTierChangelog, { date: '2026-12-14', change: '   ' }));
});

test('release gate fails the build when a pledged feature is gated behind payment', () => {
  const brokenRelease = appFeatures.map((f) => (f.name === 'Barcode scanning' ? { ...f, free: false } : f));
  assert.throws(() => checkPledgeGate(brokenRelease), /Barcode scanning/);
  assert.throws(() => checkPledgeGate([]), /Barcode scanning/);
});

test('release gate passes for the current release', () => {
  checkPledgeGate(appFeatures);
});

test('when a new paid feature ships, every pledged feature still works for a free account', () => {
  const release = [...appFeatures, { name: 'Coaching', free: false }];
  checkPledgeGate(release);
  const qa = qaPledgedFeaturesForFreeAccount(release);
  assert.equal(qa.passed, true);
  assert.deepEqual(qa.brokenPledgedFeatures, []);
});

test('in-app notice names the new paid feature and confirms the pledge is unchanged', () => {
  const notice = buildNewPaidFeatureNotice('Meal plans');
  assert.match(notice, /New: Meal plans/);
  assert.match(notice, /no pledged free feature changed/i);
  assert.ok(notice.includes(PLEDGE_DATE));
});
