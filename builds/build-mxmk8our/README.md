# Tip Pool Calculator

A one-page tip pool calculator for small restaurants. Shift managers enter who worked, their role and hours, plus the shift's total tips, and get a printable payout sheet. No more splitting tips by hand on paper.

## Who it is for

Shift managers and owners at small restaurants who pool tips at the end of a shift and pay them out in cash.

## How the split works

- Each worker's share is based on **hours worked × role weight**:
  - Server: 1.0
  - Busser: 0.5
  - Bar: 0.75
- Payouts are rounded to whole cents with the largest-remainder method, so they always add up **exactly** to the total tips. Any leftover cents go to the workers with the largest rounded-off fractions (ties go to whoever is listed first).
- Example: $200 split between a server (8 h), a busser (8 h) and another server (8 h) gives $80.00 / $40.00 / $80.00.

## Run it

Nothing to install. You only need a web browser, and Node.js 18 or newer to run the tests.

- **Open the app:** open `index.html` in a browser (double-click it, or run `open index.html` on macOS).
- **Use it:** enter the total tips, fill in one row per worker (add rows with "+ Add worker"), click "Calculate payouts", then "Print payout sheet". The printed sheet hides the form and includes a signature column.
- **Run the tests:** from this folder, run

  ```sh
  node --test
  ```

## Files

- `tip-split.js`: the split logic as a plain module. It works with `require()` in Node and as a `<script>` in the browser.
- `index.html`, `app.js`, `styles.css`: the page.
- `test/tip-split.test.js`: tests for the split logic, using Node's built-in test runner.

Uses only Node's standard library and plain HTML, CSS and JavaScript. No dependencies, no network calls.
