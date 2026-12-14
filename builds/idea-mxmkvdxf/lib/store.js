'use strict';

const fs = require('node:fs');
const path = require('node:path');

// A JSON file is enough for a single-location smoke test. Writes go through
// one promise chain so concurrent requests cannot clobber each other.
function createStore(file) {
  let queue = Promise.resolve();

  function readAll() {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
  }

  function writeAll(orders) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(orders, null, 2));
    fs.renameSync(tmp, file);
  }

  function update(fn) {
    const run = queue.then(() => {
      const orders = readAll();
      const result = fn(orders);
      writeAll(orders);
      return result;
    });
    queue = run.catch(() => {});
    return run;
  }

  return {
    list: () => queue.then(readAll),
    add: (order) => update((orders) => { orders.push(order); return order; }),
    setRepeat: (id, repeat, now) =>
      update((orders) => {
        const order = orders.find((o) => o.id === id);
        if (!order) return null;
        order.repeat = repeat;
        order.repeatAnsweredAt = now.toISOString();
        return order;
      }),
  };
}

module.exports = { createStore };
