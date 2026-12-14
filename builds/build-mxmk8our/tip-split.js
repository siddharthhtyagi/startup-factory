// Tip pool split logic. Works as a CommonJS module in Node and as a plain
// <script> in the browser (exposes window.TipSplit).
(function (root) {
  'use strict';

  const ROLE_WEIGHTS = Object.freeze({ server: 1.0, busser: 0.5, bar: 0.75 });

  function toCents(amount) {
    const n = Number(amount);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error('Total tips must be a number of 0 or more.');
    }
    return Math.round(n * 100);
  }

  // Split totalTips across workers by hours x role weight, in whole cents.
  // Uses the largest-remainder method so payouts always sum to the total.
  function splitTips(workers, totalTips, weights = ROLE_WEIGHTS) {
    if (!Array.isArray(workers) || workers.length === 0) {
      throw new Error('Add at least one worker.');
    }
    const totalCents = toCents(totalTips);

    // Hours and weights are scaled to hundredths so all ratio math is exact integers.
    const rows = workers.map((w, i) => {
      const name = String(w.name || '').trim() || `Worker ${i + 1}`;
      const role = String(w.role || '').toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(weights, role)) {
        throw new Error(`${name}: unknown role "${w.role}".`);
      }
      const hours = Number(w.hours);
      if (!Number.isFinite(hours) || hours < 0) {
        throw new Error(`${name}: hours must be a number of 0 or more.`);
      }
      const weight = weights[role];
      const units = Math.round(hours * 100) * Math.round(weight * 100);
      return { index: i, name, role, hours, weight, units };
    });

    const totalUnits = rows.reduce((s, r) => s + r.units, 0);
    if (totalUnits === 0) {
      if (totalCents === 0) {
        return rows.map(r => ({ name: r.name, role: r.role, hours: r.hours, weight: r.weight, cents: 0, amount: 0 }));
      }
      throw new Error('Nobody has any weighted hours, so there is no way to split the tips.');
    }
    if (!Number.isSafeInteger(totalCents * totalUnits)) {
      throw new Error('Numbers are too large to split exactly.');
    }

    let assigned = 0;
    for (const r of rows) {
      const product = totalCents * r.units;
      r.cents = Math.floor(product / totalUnits);
      r.remainder = product % totalUnits;
      assigned += r.cents;
    }

    let leftover = totalCents - assigned;
    const order = rows.slice().sort((a, b) => b.remainder - a.remainder || a.index - b.index);
    for (let k = 0; leftover > 0; k++, leftover--) order[k].cents += 1;

    return rows.map(r => ({
      name: r.name,
      role: r.role,
      hours: r.hours,
      weight: r.weight,
      cents: r.cents,
      amount: r.cents / 100,
    }));
  }

  function formatCents(cents) {
    const sign = cents < 0 ? '-' : '';
    const abs = Math.abs(cents);
    const dollars = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`;
  }

  const api = { ROLE_WEIGHTS, splitTips, toCents, formatCents };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TipSplit = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
