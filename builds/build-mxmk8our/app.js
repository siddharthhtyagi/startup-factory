(function () {
  'use strict';
  const { splitTips, formatCents, toCents } = window.TipSplit;

  const rows = document.getElementById('worker-rows');
  const template = document.getElementById('worker-row');
  const form = document.getElementById('shift-form');
  const errorBox = document.getElementById('error');
  const result = document.getElementById('result');

  function addRow() {
    const row = template.content.firstElementChild.cloneNode(true);
    row.querySelector('.remove').addEventListener('click', () => {
      if (rows.children.length > 1) row.remove();
    });
    rows.appendChild(row);
    return row;
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
  }

  function cell(text, className) {
    const td = document.createElement('td');
    td.textContent = text;
    if (className) td.className = className;
    return td;
  }

  document.getElementById('add-worker').addEventListener('click', () => {
    addRow().querySelector('input[name="name"]').focus();
  });

  document.getElementById('print').addEventListener('click', () => window.print());

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    showError('');

    const workers = Array.from(rows.children)
      .map(tr => ({
        name: tr.querySelector('[name="name"]').value,
        role: tr.querySelector('[name="role"]').value,
        hoursRaw: tr.querySelector('[name="hours"]').value.trim(),
      }))
      .filter(w => w.name.trim() || w.hoursRaw)
      .map(w => ({ name: w.name, role: w.role, hours: w.hoursRaw === '' ? NaN : Number(w.hoursRaw) }));

    const totalRaw = document.getElementById('total-tips').value.trim();

    let payouts;
    try {
      if (totalRaw === '') throw new Error('Enter the total tips for the shift.');
      payouts = splitTips(workers, Number(totalRaw));
    } catch (err) {
      result.hidden = true;
      showError(err.message);
      return;
    }

    const body = document.getElementById('payout-rows');
    body.replaceChildren();
    for (const p of payouts) {
      const tr = document.createElement('tr');
      tr.append(
        cell(p.name),
        cell(p.role.charAt(0).toUpperCase() + p.role.slice(1)),
        cell(String(p.hours), 'num'),
        cell(p.weight.toFixed(2), 'num'),
        cell(formatCents(p.cents), 'num'),
        cell('', 'sign'),
      );
      body.appendChild(tr);
    }
    document.getElementById('payout-total').textContent = formatCents(toCents(Number(totalRaw)));
    const label = document.getElementById('shift-label').value.trim();
    document.getElementById('result-title').textContent =
      `Payouts${label ? ' – ' + label : ''} (${new Date().toLocaleDateString()})`;
    result.hidden = false;
  });

  for (let i = 0; i < 3; i++) addRow();
})();
