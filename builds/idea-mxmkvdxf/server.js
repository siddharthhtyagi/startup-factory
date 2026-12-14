'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createStore } = require('./lib/store');
const orders = require('./lib/orders');

const PUBLIC_DIR = path.join(__dirname, 'public');
const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
};
const MAX_BODY = 10 * 1024;

function send(res, status, body, type = 'application/json; charset=utf-8') {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(payload);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error('body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('invalid JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function createApp({ dataFile, now = () => new Date() } = {}) {
  const store = createStore(dataFile || path.join(__dirname, 'data', 'orders.json'));

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const route = `${req.method} ${url.pathname}`;

    if (req.method === 'GET' && Object.hasOwn(STATIC, url.pathname)) {
      const [file, type] = STATIC[url.pathname];
      return send(res, 200, fs.readFileSync(path.join(PUBLIC_DIR, file), 'utf8'), type);
    }

    if (route === 'GET /api/options') {
      const { VARIANTS, CHANNELS, PRICE_TIERS, REASONS, WORRIES, REPEAT_ANSWERS } = orders;
      return send(res, 200, { VARIANTS, CHANNELS, PRICE_TIERS, REASONS, WORRIES, REPEAT_ANSWERS });
    }

    if (route === 'POST /api/orders') {
      const result = orders.validateOrder(await readJson(req));
      if (!result.ok) return send(res, 400, { errors: result.errors });
      const order = orders.buildOrder(result.order, { id: crypto.randomUUID(), now: now() });
      await store.add(order);
      return send(res, 201, order);
    }

    const followup = url.pathname.match(/^\/api\/orders\/([0-9a-f-]{36})\/followup$/);
    if (followup && req.method === 'GET') {
      const order = (await store.list()).find((o) => o.id === followup[1]);
      if (!order) return send(res, 404, { errors: ['order not found'] });
      return send(res, 200, order);
    }
    if (followup && req.method === 'POST') {
      const result = orders.validateFollowup(await readJson(req));
      if (!result.ok) return send(res, 400, { errors: result.errors });
      const order = await store.setRepeat(followup[1], result.repeat, now());
      if (!order) return send(res, 404, { errors: ['order not found'] });
      return send(res, 200, order);
    }

    if (route === 'GET /api/summary') {
      return send(res, 200, orders.summarize(await store.list()));
    }
    if (route === 'GET /api/orders.csv') {
      return send(res, 200, orders.toCsv(await store.list()), 'text/csv; charset=utf-8');
    }

    return send(res, 404, { errors: ['not found'] });
  }

  return http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      if (!res.headersSent) send(res, err.status || 500, { errors: [err.status ? err.message : 'server error'] });
    });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createApp({ dataFile: process.env.DATA_FILE }).listen(port, () => {
    console.log(`Fish-as-pizza smoke test running at http://localhost:${port}`);
  });
}

module.exports = { createApp };
