'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createApp } = require('../server');

test('reserve, follow up, and read results over HTTP', async (t) => {
  const dataFile = path.join(__dirname, `.data-${crypto.randomUUID()}.json`);
  const server = createApp({ dataFile });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => {
    server.close();
    fs.rmSync(dataFile, { force: true });
  });

  const page = await fetch(base + '/');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /Tuna &amp; onion/);
  assert.match(html, /estimated/);
  assert.match(html, /never reheated/);

  const options = await (await fetch(base + '/api/options')).json();
  const appJs = await (await fetch(base + '/app.js')).text();
  const fieldTables = Object.fromEntries(
    [...appJs.matchAll(/^\s+(\w+): '([A-Z_]+)',$/gm)].map((m) => [m[1], m[2]]),
  );
  for (const [, field] of html.matchAll(/data-field="(\w+)"/g)) {
    assert.ok(options[fieldTables[field]], `form field ${field} has no option table`);
  }

  const post = (p, body) => fetch(base + p, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const bad = await post('/api/orders', { variant: 'salmon', channel: 'pickup', priceTier: '9-10' });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).errors.length, 2);

  const created = await post('/api/orders', {
    variant: 'salmon', channel: 'delivery', priceTier: '11-12', reason: 'keto', worry: 'texture',
  });
  assert.equal(created.status, 201);
  const order = await created.json();
  assert.equal(order.variant, 'salmon');

  const followup = await post(`/api/orders/${order.id}/followup`, { repeat: 'yes' });
  assert.equal(followup.status, 200);
  assert.equal((await followup.json()).repeat, 'yes');

  const missing = await post(`/api/orders/${crypto.randomUUID()}/followup`, { repeat: 'yes' });
  assert.equal(missing.status, 404);

  const summary = await (await fetch(base + '/api/summary')).json();
  assert.equal(summary.totalOrders, 1);
  assert.equal(summary.byVariant.salmon.priceTier['11-12'], 1);
  assert.equal(summary.byVariant.salmon.repeat.yes, 1);

  const csv = await (await fetch(base + '/api/orders.csv')).text();
  assert.match(csv, new RegExp(`${order.id},.*,salmon,11-12,delivery,keto,texture,yes,`));

  const stored = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  assert.equal(stored.length, 1);
});
