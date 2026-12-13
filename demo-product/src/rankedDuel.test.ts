import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RANKED_CARD_LEVEL,
  checkStatParity,
  createStore,
  ModeExperiment,
  reviewCatalog,
  sampleCards,
  sampleCatalog,
  startRankedMatch,
  statsAtLevel,
  type PlayerAccount,
  type StoreItem,
} from './rankedDuel.ts';

const whale: PlayerAccount = {
  id: 'whale',
  totalSpendCents: 250_000,
  deck: [{ cardId: 'knight', level: 30 }, { cardId: 'archer', level: 28 }, { cardId: 'golem', level: 25 }],
};
const freePlayer: PlayerAccount = {
  id: 'free',
  totalSpendCents: 0,
  deck: [{ cardId: 'knight', level: 2 }, { cardId: 'archer', level: 1 }, { cardId: 'golem', level: 3 }],
};

test('ranked match sets every card to the fixed level regardless of spend', () => {
  const match = startRankedMatch('M-1', whale, freePlayer);
  assert.equal(match.log.length, 6);
  for (const e of match.log) {
    assert.equal(e.level, RANKED_CARD_LEVEL);
    assert.deepEqual(e.stats, statsAtLevel(sampleCards.find((c) => c.id === e.cardId)!, RANKED_CARD_LEVEL));
  }
});

test('match logs show identical stats for paying and non-paying accounts', () => {
  const logs = [
    ...startRankedMatch('M-1', whale, freePlayer).log,
    ...startRankedMatch('M-2', freePlayer, whale).log,
  ];
  const report = checkStatParity(logs);
  assert.equal(report.ok, true);
  assert.equal(report.payingEntries, 6);
  assert.equal(report.nonPayingEntries, 6);
  const whaleKnight = logs.find((e) => e.playerId === 'whale' && e.cardId === 'knight')!;
  const freeKnight = logs.find((e) => e.playerId === 'free' && e.cardId === 'knight')!;
  assert.deepEqual(whaleKnight.stats, freeKnight.stats);
});

test('checkStatParity flags a log where a paying account has boosted stats', () => {
  const logs = startRankedMatch('M-1', whale, freePlayer).log.map((e) =>
    e.paying && e.cardId === 'golem' ? { ...e, level: 25, stats: { ...e.stats, health: e.stats.health + 40 } } : e,
  );
  const report = checkStatParity(logs);
  assert.equal(report.ok, false);
  assert.equal(report.mismatches.length, 1);
  assert.equal(report.mismatches[0].playerId, 'whale');
  assert.equal(report.mismatches[0].cardId, 'golem');
});

test('startRankedMatch rejects unknown cards and self-duels', () => {
  assert.throws(() => startRankedMatch('M-1', whale, whale));
  assert.throws(() => startRankedMatch('M-1', whale, { id: 'x', totalSpendCents: 0, deck: [{ cardId: 'nope', level: 1 }] }));
});

test('sample catalog review confirms every item is cosmetic only', () => {
  assert.deepEqual(reviewCatalog(sampleCatalog), { ok: true, violations: [] });
  assert.ok(sampleCatalog.some((i) => i.kind === 'battle_pass'));
});

test('catalog review flags stat, level and upgrade-speed items', () => {
  const bad: StoreItem[] = [
    { id: 'boost', name: 'Power Gem', priceCents: 99, kind: 'cosmetic', effects: [{ type: 'stat_boost', stat: 'attack', amount: 2 }] },
    { id: 'lvl', name: 'Level Token', priceCents: 199, kind: 'cosmetic', effects: [{ type: 'level_up', levels: 1 }] },
    {
      id: 'pass-p2w',
      name: 'Premium Pass',
      priceCents: 999,
      kind: 'battle_pass',
      effects: [{ type: 'cosmetic', slot: 'board' }, { type: 'upgrade_speed', multiplier: 2 }],
    },
  ];
  const review = reviewCatalog(bad);
  assert.equal(review.ok, false);
  assert.deepEqual(review.violations.map((v) => v.itemId), ['boost', 'lvl', 'pass-p2w']);
  assert.throws(() => createStore([...sampleCatalog, ...bad]), /catalog rejected/);
});

test('experiment shows target-segment players the mode with cosmetic-only pricing', () => {
  const exp = new ModeExperiment('competitive-f2p');
  const offer = exp.showOffer('p1', 'competitive-f2p');
  assert.equal(offer.mode, 'level_capped_ranked');
  assert.equal(offer.cardLevel, RANKED_CARD_LEVEL);
  assert.deepEqual(offer.pricing.map((p) => p.itemId), sampleCatalog.map((i) => i.id));
  assert.throws(() => exp.showOffer('p2', 'casual'), /not in target segment/);
});

test('experiment records choice share and purchase-start share', () => {
  const exp = new ModeExperiment('competitive-f2p');
  for (const id of ['p1', 'p2', 'p3', 'p4']) exp.showOffer(id, 'competitive-f2p');
  exp.recordChoice('p1', 'level_capped_ranked');
  exp.recordChoice('p2', 'level_capped_ranked');
  exp.recordChoice('p3', 'level_capped_ranked');
  exp.recordChoice('p4', 'pay_to_upgrade');
  exp.recordPurchaseStart('p1', 'pass-season-1');
  exp.recordPurchaseStart('p1', 'emote-gg');
  exp.recordPurchaseStart('p2', 'skin-knight-frost');
  assert.deepEqual(exp.results(), {
    exposed: 4,
    choseLevelCapped: 3,
    chosePayToUpgrade: 1,
    startedPurchase: 2,
    choiceShare: 0.75,
    purchaseStartShare: 0.5,
  });
});

test('experiment ignores players who were not shown the offer and unknown items', () => {
  const exp = new ModeExperiment('competitive-f2p');
  exp.showOffer('p1', 'competitive-f2p');
  assert.throws(() => exp.recordChoice('stranger', 'level_capped_ranked'), /not shown the offer/);
  assert.throws(() => exp.recordPurchaseStart('p1', 'power-gem'), /unknown store item/);
  assert.equal(new ModeExperiment('x').results().choiceShare, 0);
});
