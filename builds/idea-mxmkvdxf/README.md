# Fish Pizza Test Kitchen

A one-page smoke test for the idea "fish as pizza". Before anyone builds a frozen fish-crust product, this page checks whether real people will reserve a fish pizza, at what price, and why.

## Who it is for

- **Pescetarians and tuna-pizza fans** who say a tuna-and-onion pizza (tonno e cipolla style) is hard to find locally. The tuna card shows its protein per slice next to a plain cheese pizza, and visitors can reserve either one. The cheese pizza is the baseline.
- **Keto and high-protein eaters.** The salmon-crust, low-carb card shows per-slice protein and carbs marked "estimated", and says plainly that the pizza is baked fresh, not reheated.

## What the page does

1. A visitor picks a pizza: tuna & onion, plain cheese (baseline) or salmon crust, all from one test location.
2. They choose pickup or local delivery, then a price tier: $6-8, $9-10 or $11-12.
3. A required survey asks why they chose it (protein or fullness, taste or habit, keto or low-carb, curiosity) and what worries them most (smell, texture or wetness, price).
4. The confirmation gives them a personal follow-up link. Send it 2 to 4 weeks later (the window is stored on each order as `followupFrom` and `followupUntil`). It asks one question: would you order it again? (yes, maybe, no)
5. Each order stores the variant, price tier, channel, reason, worry and repeat answer in `data/orders.json`. No names or contact details are collected.

`/?view=results` shows the totals and the stop/continue call. `/api/orders.csv` downloads every order.

## The stop/continue rule

The rule lives in `lib/orders.js` (`summarize`) and is fixed before the data comes in. Each test needs at least 10 orders before it can pass.

- **Tuna passes** if tuna wins more than half of the tuna-plus-cheese orders and at least half of tuna buyers cite protein.
- **Salmon passes** if at least half of its orders are at $9 or more, at least half of the follow-up answers are "yes, I'd order again", and fewer than half of buyers picked it out of curiosity (curiosity means novelty, not demand).
- **Continue** if either test passes. **Stop** if neither does. Until there is enough data, the page says "not enough data" or "waiting for follow-ups".

The thresholds (10 orders, 50%) are a starting point. Change `MIN_ORDERS_PER_SIGNAL` and `SHARE_THRESHOLD` before launch if you want a different bar, not after.

Out of scope until this test shows demand: a frozen SKU, retail packaging, a subscription, a restaurant build-out and a HACCP-scale process.

## How to run it

Needs Node.js 18 or newer. There are no dependencies to install.

```bash
node server.js
```

Then open http://localhost:3000. Set `PORT` to use a different port and `DATA_FILE` to store orders somewhere other than `data/orders.json`.

## Tests

```bash
node --test
```

The tests cover order validation, the follow-up window, the stop/continue rule and a full reserve, follow-up and results round trip over HTTP.

## Files

- `server.js`: HTTP server (Node standard library only) and the JSON API.
- `lib/orders.js`: allowed values, validation, the stop/continue rule and CSV export.
- `lib/store.js`: the JSON-file order store.
- `public/`: the page (plain HTML, CSS and JavaScript).
- `test/`: `node --test` tests.

Nutrition numbers on the page are rough per-slice estimates for the test, not lab values.
