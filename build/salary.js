/* Private register of actual payments. Never feeds campaign spend or calculated Payslip. */
(function () {
  'use strict';
  const $ = id => document.getElementById('salary-' + id);
  const types = { salary: 'Salary', advance: 'Advance', bonus: 'Bonus' };
  const currencies = ['USD', 'UAH', 'EUR'];
  let ctx = null, rows = [], editing = null, busy = false, ready = false;
  const isCurrent = c => !!c && ctx === c && c.team === currentTeam;
  const monthOf = value => String(value).slice(0, 7);
  const today = () => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  };
  const money = (n, currency) => new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' }).format(n);
  function status(message, error = false) {
    $('status').textContent = message;
    $('status').dataset.error = error ? 'true' : 'false';
  }
  function errText(error) {
    if (error && (error.code === '42P01' || error.code === 'PGRST205')) return 'Create the salary table in Supabase using SALARY_RECORDS.sql.';
    return error && error.message ? error.message : 'Please try again.';
  }
  function setBusy(value) {
    busy = value;
    $('add').disabled = value || !ready;
    $('submit').disabled = value;
    $('rows').querySelectorAll('button').forEach(button => { button.disabled = value; });
  }
  function scope(q, c) {
    return q.eq('created_by', c.uid).eq('team_name', c.team);
  }
  function updateMonths() {
    const selected = $('filter').value;
    const months = [...new Set(rows.map(r => monthOf(r.salary_month)))].sort().reverse();
    $('filter').replaceChildren(new Option('All months', ''));
    months.forEach(month => $('filter').add(new Option(month, month)));
    if (months.includes(selected)) $('filter').value = selected;
  }
  function cell(tr, content, className) {
    const td = tr.insertCell();
    td.textContent = content;
    if (className) td.className = className;
    return td;
  }
  function rowButton(parent, text, title, handler, extraClass) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'salary-row-btn' + (extraClass ? ' ' + extraClass : '');
    b.textContent = text;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.disabled = busy;
    b.addEventListener('click', handler);
    parent.append(b);
  }
  function render() {
    if (!isCurrent(ctx) || !ready) return;
    const filter = $('filter').value;
    const shown = rows.filter(r => !filter || monthOf(r.salary_month) === filter);
    $('rows').replaceChildren();
    $('totals').replaceChildren();
    const totals = new Map();
    for (const r of shown) {
      if (!totals.has(r.currency)) totals.set(r.currency, 0);
      // Sum integer cents, never mix currencies.
      totals.set(r.currency, totals.get(r.currency) + Math.round(Number(r.amount) * 100));
      const tr = $('rows').insertRow();
      cell(tr, r.paid_at);
      cell(tr, monthOf(r.salary_month));
      cell(tr, types[r.kind] || r.kind);
      cell(tr, money(Number(r.amount), r.currency), 'salary-num');
      cell(tr, r.note || '—');
      const buttons = cell(tr, '');
      rowButton(buttons, '✎', 'Edit payment', () => openForm(r));
      rowButton(buttons, '×', 'Delete payment', () => remove(r), 'salary-delete');
    }
    if (!totals.size) {
      const tr = $('rows').insertRow();
      const td = cell(tr, 'No payments yet.');
      td.colSpan = 6;
      td.style.textAlign = 'center';
    }
    for (const [currency, cents] of (totals.size ? totals : new Map([['USD', 0]]))) {
      const card = document.createElement('div');
      card.className = 'salary-total';
      const title = document.createElement('small');
      title.textContent = 'Total received · ' + currency;
      const amount = document.createElement('strong');
      amount.textContent = money(cents / 100, currency);
      card.append(title, amount);
      $('totals').append(card);
    }
  }
  async function load(c) {
    if (!isCurrent(c)) return;
    ready = false;
    setBusy(true);
    // Clear stale values, including when a successful write is followed by a failed refresh.
    rows = [];
    $('rows').replaceChildren();
    $('totals').replaceChildren();
    status('Loading payments…');
    try {
      const response = await sbAllRows(() => scope(sb.from('salary_records').select('id,paid_at,salary_month,kind,amount,currency,note'), c)
        .order('paid_at', { ascending: false }).order('id', { ascending: false }));
      if (!isCurrent(c)) return;
      if (response.error) throw response.error;
      rows = response.data || [];
      ready = true;
      updateMonths();
      status('');
      render();
    } catch (e) {
      if (isCurrent(c)) status('Could not load payments. ' + errText(e), true);
    } finally {
      if (isCurrent(c)) setBusy(false);
    }
  }
  function close() {
    ctx = null; rows = []; editing = null; ready = false; busy = false;
    $('modal').classList.add('hidden');
    $('form').hidden = true;
    $('form').reset();
    $('rows').replaceChildren(); $('totals').replaceChildren();
    $('filter').replaceChildren(new Option('All months', ''));
    status('');
    setBusy(false);
  }
  async function open() {
    close();
    const c = { team: currentTeam, uid: null };
    ctx = c;
    $('modal').classList.remove('hidden');
    document.body.classList.remove('sb-open');
    status('Loading payments…');
    setBusy(true);
    try {
      const { data, error } = await sb.auth.getSession();
      if (!isCurrent(c)) return;
      if (error) throw error;
      if (!data?.session?.user?.id) throw new Error('Sign in to view your payments.');
      if (!c.team) throw new Error('Select a team first.');
      c.uid = data.session.user.id;
      await load(c);
    } catch (e) {
      if (isCurrent(c)) { status(errText(e), true); setBusy(false); }
    }
  }
  function openForm(row) {
    if (!isCurrent(ctx) || !ready || busy) return;
    editing = row ? row.id : null;
    $('form-title').textContent = row ? 'Edit payment' : 'Add payment';
    $('paid').value = row?.paid_at || today();
    $('month').value = row ? monthOf(row.salary_month) : $('filter').value || monthOf(today());
    $('kind').value = row?.kind || 'salary';
    $('amount').value = row?.amount ?? '';
    $('currency').value = row?.currency || 'USD';
    $('note').value = row?.note || '';
    $('form').hidden = false;
    status('');
    $('amount').focus();
  }
  function cancelForm() {
    if (busy) return;
    $('form').hidden = true;
    $('form').reset();
    editing = null;
    status('');
  }
  async function save(event) {
    event.preventDefault();
    const c = ctx;
    if (!isCurrent(c) || !ready || busy || $('form').hidden || !$('form').reportValidity()) return;
    const amount = Number($('amount').value);
    const paid_at = $('paid').value, month = $('month').value, kind = $('kind').value, currency = $('currency').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paid_at) || !/^\d{4}-\d{2}$/.test(month) ||
        !Object.hasOwn(types, kind) || !currencies.includes(currency) ||
        !Number.isFinite(amount) || amount < 0.01 || amount > 999999999999.99) {
      status('Check the date, month, type and amount.', true); return;
    }
    const record = { paid_at, salary_month: month + '-01', kind, amount: Math.round(amount * 100) / 100,
      currency, note: $('note').value.trim() };
    setBusy(true);
    status('Saving…');
    try {
      const table = sb.from('salary_records');
      const query = editing === null
        ? table.insert({ ...record, created_by: c.uid, team_name: c.team })
        : scope(table.update(record).eq('id', editing), c);
      const { data, error } = await query.select('id');
      if (!isCurrent(c)) return;
      if (error) throw error;
      if (!data || data.length !== 1) throw new Error('Payment could not be saved.');
      $('form').hidden = true;
      $('form').reset();
      editing = null;
      await load(c);
    } catch (e) {
      if (isCurrent(c)) status('Could not save payment. ' + errText(e), true);
    } finally {
      if (isCurrent(c)) setBusy(false);
    }
  }
  async function remove(row) {
    const c = ctx;
    if (!isCurrent(c) || !ready || busy || !window.confirm('Delete this payment?')) return;
    setBusy(true);
    status('Deleting…');
    try {
      const { data, error } = await scope(sb.from('salary_records').delete().eq('id', row.id), c).select('id');
      if (!isCurrent(c)) return;
      if (error) throw error;
      if (!data || data.length !== 1) throw new Error('Payment could not be deleted.');
      if (editing === row.id) { $('form').hidden = true; $('form').reset(); editing = null; }
      await load(c);
    } catch (e) {
      if (isCurrent(c)) status('Could not delete payment. ' + errText(e), true);
    } finally {
      if (isCurrent(c)) setBusy(false);
    }
  }
  Object.assign(window, { openSalaryModal: open, closeSalaryModal: close, salaryRender: render,
    salaryOpenForm: openForm, salaryCancelForm: cancelForm, salarySave: save });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && ctx && !$('modal').classList.contains('hidden')) close();
  });
  try {
    sb.auth.onAuthStateChange((event, session) => {
      if (ctx && (event === 'SIGNED_OUT' || (ctx.uid && session?.user?.id !== ctx.uid))) close();
    });
  } catch (_) { /* Auth startup is handled when opening the modal. */ }
})();
