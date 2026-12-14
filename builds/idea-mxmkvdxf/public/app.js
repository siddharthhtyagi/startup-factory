'use strict';

const $ = (sel) => document.querySelector(sel);
const sections = ['offer', 'order', 'confirm', 'followup', 'results'];
let options = null;
let selectedVariant = null;

function show(...ids) {
  for (const id of sections) $('#' + id).hidden = !ids.includes(id);
}

async function api(path, init) {
  const res = await fetch(path, init);
  const body = await res.json();
  if (!res.ok) throw new Error((body.errors || ['Something went wrong']).join('. '));
  return body;
}

const FIELD_TABLES = {
  channel: 'CHANNELS',
  priceTier: 'PRICE_TIERS',
  reason: 'REASONS',
  worry: 'WORRIES',
  repeat: 'REPEAT_ANSWERS',
};

function renderChoices(form, tables) {
  for (const box of form.querySelectorAll('.choices')) {
    const field = box.dataset.field;
    box.replaceChildren();
    for (const [value, label] of Object.entries(tables[FIELD_TABLES[field]])) {
      const wrap = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = field;
      input.value = value;
      wrap.append(input, ' ', label);
      box.append(wrap);
    }
  }
}

function formValues(form) {
  const values = {};
  for (const box of form.querySelectorAll('.choices')) {
    const checked = box.querySelector('input:checked');
    values[box.dataset.field] = checked ? checked.value : '';
  }
  return values;
}

function missing(values) {
  return Object.keys(values).filter((k) => !values[k]);
}

function followupUrl(id) {
  return `${location.origin}/?followup=${encodeURIComponent(id)}`;
}

function startOrder(variant) {
  selectedVariant = variant;
  $('#order-variant').textContent = options.VARIANTS[variant];
  $('#order-form').reset();
  $('#order-error').textContent = '';
  show('order');
  $('#order').scrollIntoView({ behavior: 'smooth' });
}

async function submitOrder(event) {
  event.preventDefault();
  const values = formValues($('#order-form'));
  const empty = missing(values);
  if (empty.length) {
    $('#order-error').textContent = 'Please answer every question before reserving.';
    return;
  }
  try {
    const order = await api('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variant: selectedVariant, ...values }),
    });
    const tier = options.PRICE_TIERS[order.priceTier];
    const channel = options.CHANNELS[order.channel].toLowerCase();
    $('#confirm-text').textContent = `${options.VARIANTS[order.variant]}, ${channel}, at ${tier}.`;
    const link = followupUrl(order.id);
    $('#confirm-link').href = link;
    $('#confirm-link').textContent = link;
    show('confirm');
  } catch (err) {
    $('#order-error').textContent = err.message;
  }
}

async function startFollowup(id) {
  show('followup');
  const form = $('#followup-form');
  try {
    const order = await api(`/api/orders/${encodeURIComponent(id)}/followup`);
    $('#followup-text').textContent =
      `You reserved the ${options.VARIANTS[order.variant].toLowerCase()} on ${new Date(order.createdAt).toLocaleDateString()}.`;
    if (order.repeat) {
      form.hidden = true;
      $('#followup-done').hidden = false;
    }
  } catch (err) {
    form.hidden = true;
    $('#followup-text').textContent = 'We could not find that reservation.';
    return;
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const { repeat } = formValues(form);
    if (!repeat) {
      $('#followup-error').textContent = 'Please pick an answer.';
      return;
    }
    try {
      await api(`/api/orders/${encodeURIComponent(id)}/followup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repeat }),
      });
      form.hidden = true;
      $('#followup-done').hidden = false;
    } catch (err) {
      $('#followup-error').textContent = err.message;
    }
  });
}

const pct = (x) => `${Math.round(x * 100)}%`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function table(caption, counts, labels) {
  const rows = Object.entries(labels)
    .map(([k, label]) => `<tr><td>${label}</td><td>${counts[k] || 0}</td></tr>`)
    .join('');
  return `<table class="compare"><caption>${caption}</caption><tbody>${rows}</tbody></table>`;
}

async function startResults() {
  show('results');
  const s = await api('/api/summary');
  const decisionText = {
    continue: 'Continue: at least one pizza showed real demand.',
    stop: 'Stop: neither pizza met the bar.',
    'not enough data': `Not enough data yet (need ${s.thresholds.minOrdersPerSignal} orders per test).`,
    'waiting for follow-ups': 'Waiting for salmon follow-up answers before deciding.',
  };
  $('#results-decision').textContent = `${plural(s.totalOrders, 'order')}. ${decisionText[s.decision]}`;
  const t = s.tunaSignal;
  const sa = s.salmonSignal;
  let html = `
    <h3>Tuna vs cheese baseline ${t.passed ? '(passed)' : ''}</h3>
    <p>Tuna share of tuna+cheese orders: ${pct(t.tunaShareOverCheese)}. Tuna buyers citing protein: ${pct(t.proteinShareOfTuna)}.</p>
    <h3>Salmon crust ${sa.passed ? '(passed)' : ''}</h3>
    <p>Orders at $9 or more: ${pct(sa.above9Share)}. Would order again: ${pct(sa.repeatYesShare)} of ${sa.followupsAnswered} answers. Picked out of curiosity: ${pct(sa.curiosityShare)}.</p>`;
  for (const [variant, label] of Object.entries(options.VARIANTS)) {
    const v = s.byVariant[variant];
    html += `<details><summary>${label}: ${plural(v.orders, 'order')}</summary><div class="grid">
      ${table('Price tier', v.priceTier, options.PRICE_TIERS)}
      ${table('Channel', v.channel, options.CHANNELS)}
      ${table('Reason', v.reason, options.REASONS)}
      ${table('Worry', v.worry, options.WORRIES)}
      ${table('Would order again', v.repeat, options.REPEAT_ANSWERS)}
    </div></details>`;
  }
  $('#results-body').innerHTML = html;
}

async function main() {
  options = await api('/api/options');
  renderChoices($('#order-form'), options);
  renderChoices($('#followup-form'), options);

  for (const btn of document.querySelectorAll('button[data-variant]')) {
    btn.addEventListener('click', () => startOrder(btn.dataset.variant));
  }
  $('#order-form').addEventListener('submit', submitOrder);
  $('#order-cancel').addEventListener('click', () => show('offer'));
  $('#confirm-again').addEventListener('click', () => show('offer'));

  const params = new URLSearchParams(location.search);
  if (params.get('followup')) return startFollowup(params.get('followup'));
  if (params.get('view') === 'results') return startResults();
  show('offer');
}

main().catch(() => {
  document.querySelector('main').insertAdjacentHTML(
    'afterbegin',
    '<p class="error" role="alert">Sorry, the page failed to load. Please refresh.</p>',
  );
});
