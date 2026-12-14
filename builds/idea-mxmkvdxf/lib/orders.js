'use strict';

// The smoke test's vocabulary. Every recorded field is one of these values,
// so nothing a visitor types is ever stored or echoed back.
const VARIANTS = {
  tuna: 'Tuna & onion (tonno e cipolla), normal crust',
  cheese: 'Plain cheese, normal crust (baseline)',
  salmon: 'Salmon crust, low-carb',
};
const CHANNELS = { pickup: 'Pickup', delivery: 'Local delivery' };
const PRICE_TIERS = { '6-8': '$6-8', '9-10': '$9-10', '11-12': '$11-12' };
const REASONS = {
  protein: 'Protein or fullness',
  taste: 'Taste or habit',
  keto: 'Keto or low-carb',
  curiosity: 'Curiosity',
};
const WORRIES = { smell: 'Smell', texture: 'Texture or wetness', price: 'Price' };
const REPEAT_ANSWERS = { yes: 'Yes', maybe: 'Maybe', no: 'No' };

const DAY_MS = 24 * 60 * 60 * 1000;
const FOLLOWUP_FROM_DAYS = 14;
const FOLLOWUP_UNTIL_DAYS = 28;

// Thresholds for the stop/continue call. They are judgment calls written
// down up front so the decision cannot drift after the data comes in.
const MIN_ORDERS_PER_SIGNAL = 10;
const SHARE_THRESHOLD = 0.5;

function pick(table, value, field, errors) {
  if (typeof value !== 'string' || !Object.hasOwn(table, value)) {
    errors.push(`${field} must be one of: ${Object.keys(table).join(', ')}`);
    return undefined;
  }
  return value;
}

function validateOrder(input) {
  const errors = [];
  const body = input && typeof input === 'object' ? input : {};
  const order = {
    variant: pick(VARIANTS, body.variant, 'variant', errors),
    channel: pick(CHANNELS, body.channel, 'channel', errors),
    priceTier: pick(PRICE_TIERS, body.priceTier, 'priceTier', errors),
    reason: pick(REASONS, body.reason, 'reason', errors),
    worry: pick(WORRIES, body.worry, 'worry', errors),
  };
  return errors.length ? { ok: false, errors } : { ok: true, order };
}

function validateFollowup(input) {
  const errors = [];
  const body = input && typeof input === 'object' ? input : {};
  const repeat = pick(REPEAT_ANSWERS, body.repeat, 'repeat', errors);
  return errors.length ? { ok: false, errors } : { ok: true, repeat };
}

function buildOrder(fields, { id, now }) {
  const created = now.getTime();
  return {
    id,
    createdAt: now.toISOString(),
    ...fields,
    followupFrom: new Date(created + FOLLOWUP_FROM_DAYS * DAY_MS).toISOString(),
    followupUntil: new Date(created + FOLLOWUP_UNTIL_DAYS * DAY_MS).toISOString(),
    repeat: null,
    repeatAnsweredAt: null,
  };
}

function countBy(items, key) {
  const counts = {};
  for (const item of items) {
    const value = item[key];
    if (value != null) counts[value] = (counts[value] || 0) + 1;
  }
  return counts;
}

function share(part, whole) {
  return whole ? part / whole : 0;
}

function summarize(orders) {
  const byVariant = {};
  for (const variant of Object.keys(VARIANTS)) {
    const list = orders.filter((o) => o.variant === variant);
    byVariant[variant] = {
      orders: list.length,
      priceTier: countBy(list, 'priceTier'),
      channel: countBy(list, 'channel'),
      reason: countBy(list, 'reason'),
      worry: countBy(list, 'worry'),
      repeat: countBy(list, 'repeat'),
    };
  }

  const tuna = byVariant.tuna;
  const cheese = byVariant.cheese;
  const salmon = byVariant.salmon;

  const tunaVsCheese = tuna.orders + cheese.orders;
  const tunaSignal = {
    enoughData: tunaVsCheese >= MIN_ORDERS_PER_SIGNAL,
    tunaShareOverCheese: share(tuna.orders, tunaVsCheese),
    proteinShareOfTuna: share(tuna.reason.protein || 0, tuna.orders),
  };
  tunaSignal.passed =
    tunaSignal.enoughData &&
    tunaSignal.tunaShareOverCheese > SHARE_THRESHOLD &&
    tunaSignal.proteinShareOfTuna >= SHARE_THRESHOLD;

  const salmonAbove9 = (salmon.priceTier['9-10'] || 0) + (salmon.priceTier['11-12'] || 0);
  const salmonAnswered =
    (salmon.repeat.yes || 0) + (salmon.repeat.maybe || 0) + (salmon.repeat.no || 0);
  const salmonSignal = {
    enoughData: salmon.orders >= MIN_ORDERS_PER_SIGNAL,
    above9Share: share(salmonAbove9, salmon.orders),
    followupsAnswered: salmonAnswered,
    repeatYesShare: share(salmon.repeat.yes || 0, salmonAnswered),
    curiosityShare: share(salmon.reason.curiosity || 0, salmon.orders),
  };
  salmonSignal.passed =
    salmonSignal.enoughData &&
    salmonAnswered > 0 &&
    salmonSignal.above9Share >= SHARE_THRESHOLD &&
    salmonSignal.repeatYesShare >= SHARE_THRESHOLD &&
    salmonSignal.curiosityShare < SHARE_THRESHOLD;

  let decision;
  if (tunaSignal.passed || salmonSignal.passed) decision = 'continue';
  else if (!tunaSignal.enoughData && !salmonSignal.enoughData) decision = 'not enough data';
  else if (salmonSignal.enoughData && salmonAnswered === 0 && !tunaSignal.passed)
    decision = 'waiting for follow-ups';
  else decision = 'stop';

  return {
    totalOrders: orders.length,
    byVariant,
    tunaSignal,
    salmonSignal,
    thresholds: { minOrdersPerSignal: MIN_ORDERS_PER_SIGNAL, share: SHARE_THRESHOLD },
    decision,
  };
}

function toCsv(orders) {
  const columns = [
    'id', 'createdAt', 'variant', 'priceTier', 'channel',
    'reason', 'worry', 'repeat', 'repeatAnsweredAt',
  ];
  const rows = orders.map((o) => columns.map((c) => (o[c] == null ? '' : String(o[c]))).join(','));
  return [columns.join(','), ...rows].join('\n') + '\n';
}

module.exports = {
  VARIANTS, CHANNELS, PRICE_TIERS, REASONS, WORRIES, REPEAT_ANSWERS,
  FOLLOWUP_FROM_DAYS, FOLLOWUP_UNTIL_DAYS, MIN_ORDERS_PER_SIGNAL, SHARE_THRESHOLD,
  validateOrder, validateFollowup, buildOrder, summarize, toCsv,
};
