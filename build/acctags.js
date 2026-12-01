/* ═══════════ ACCOUNTS: МІТКИ, ФАЙЛИ, РЯДКИ-ТАБЛИЦЯ ═══════════

   «в accounts не треба відкриваючого, просто додай стовпчик мітки, і в
   останній стовпчик кнопку файли»; «в fb live просто додай в блок теги»;
   «рядки в accounts — по дизайну як у першому й другому варіанті».

   МІТКИ живуть у accounts_mapping.tags (text[]) — у тому самому записі
   кабінета, тож їх бачать і Accounts, і FB LIVE. Колір мітки — з її
   назви: та сама мітка скрізь того самого кольору.

   ФАЙЛИ — з file_links: файл належить кабінету, якщо в ньому стоїть
   @ID кабінета (cabs) або він прив'язаний до кабінета (account_id).
   Кнопка «Files» відкриває Files з пошуком @ID; поруч — ціна кабінета з
   файла (ціна файла ÷ кількість кабінетів у ньому).

   Вікно Accounts малює legacy-код; ми лише доповнюємо готові рядки
   (обгортка renderAccountsModal) — так переклад і решта логіки вікна
   лишаються недоторканими. */
let accTagFilt = '';
let accFiles = null;   // { [accountId]: [{ id, title, kind, price }] }

const ACC_TAG_TONES = [['rgba(139,92,246,.18)', '#d8ccff'], ['rgba(34,197,94,.15)', '#4ade80'], ['rgba(245,158,11,.15)', '#fbbf24'],
  ['rgba(239,68,68,.15)', '#f87171'], ['rgba(56,189,248,.15)', '#9bdcff'], ['rgba(236,72,153,.15)', '#f9a8d4'], ['rgba(20,184,166,.15)', '#5eead4']];
function accTagTone(t) {
  let h = 0; for (const ch of String(t).toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return ACC_TAG_TONES[Math.abs(h) % ACC_TAG_TONES.length];
}
const accTEsc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const accTagNorm = t => String(t || '').trim().replace(/^#+/, '').replace(/\s+/g, '-').slice(0, 32);
window.accTagChip = function (t, extra) {
  const [bg, fg] = accTagTone(t);
  return `<span class="acc-tag" style="background:${bg};color:${fg}"${extra || ''}>#${accTEsc(t)}</span>`;
};
/* Мітки кабінета коротко — для блоку кабінета у FB LIVE. */
window.accTagsMini = function (tags) {
  const list = Array.isArray(tags) ? tags.filter(Boolean) : [];
  return list.length ? `<div class="acc-tags-mini">${list.map(t => accTagChip(t)).join('')}</div>` : '';
};

const accAllTags = () => {
  const n = {};
  (typeof accRows !== 'undefined' ? accRows : []).forEach(r => (r.tags || []).forEach(t => { n[t] = (n[t] || 0) + 1; }));
  return Object.entries(n).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

window.accTagAdd = async function (id) {
  const row = accRows.find(r => String(r.id) === String(id)); if (!row) return;
  const have = new Set(row.tags || []);
  const v = await ask({ title: 'Мітка для ' + row.account_id, ok: 'Додати', cancel: 'Скасувати',
    fields: [{ key: 't', label: 'Мітка', need: true, full: true, placeholder: 'напр. warm, KG, ліміт, BM-farm',
      list: accAllTags().map(([t]) => t).filter(t => !have.has(t)) }] });
  if (!v) return;
  const t = accTagNorm(v.t);
  if (!t || have.has(t)) return;
  await accTagSave(row, (row.tags || []).concat([t]));
};
window.accTagDrop = async function (id, t) {
  const row = accRows.find(r => String(r.id) === String(id)); if (!row) return;
  await accTagSave(row, (row.tags || []).filter(x => x !== t));
};
async function accTagSave(row, tags) {
  const prev = row.tags;
  row.tags = tags;
  renderAccountsModal();
  const { error } = await sb.from('accounts_mapping').update({ tags }).eq('id', row.id);
  if (error) {
    row.tags = prev; renderAccountsModal();
    toast(/tags/.test(error.message) ? 'Міток ще немає в базі — запусти ACCOUNTS_TAGS.sql' : 'Не збереглось: ' + error.message, 'error', 8000);
    return;
  }
  // Ті самі мітки — і в блоці кабінета у FB LIVE.
  try { (typeof cabRows !== 'undefined' ? cabRows : []).forEach(r => { if (String(r.id) === String(row.id)) r.tags = tags; }); } catch (e) {}
}
window.accTagPick = function (t) { accTagFilt = accTagFilt === t ? '' : t; renderAccountsModal(); };

async function accFilesLoad() {
  try {
    let { data, error } = await sb.from('file_links').select('id,title,kind,cabs,account_id,price,units')
      .eq('team_name', currentTeam).limit(1000);
    if (error) ({ data, error } = await sb.from('file_links').select('id,title,kind,cabs,account_id').eq('team_name', currentTeam).limit(1000));
    if (error) throw error;
    const m = {};
    (data || []).forEach(f => {
      const ids = new Set((f.cabs || []).map(String));
      if (f.account_id) ids.add(String(f.account_id).replace(/\D/g, ''));
      const n = Number(f.units) || ids.size || 0, p = Number(f.price);
      const per = p > 0 && n > 0 ? p / n : null;
      ids.forEach(id => { if (!id) return; (m[id] = m[id] || []).push({ id: f.id, title: f.title, kind: f.kind, per }); });
    });
    accFiles = m;
  } catch (e) { accFiles = {}; }
}
window.accFilesOpen = async function (acc) {
  closeAccountsModal();
  if (typeof openFilesModal === 'function') await openFilesModal();
  const q = document.getElementById('fl-q');
  if (q) { q.value = '@' + acc; if (typeof flRender === 'function') flRender(); }
};
window.accGoLive = function (acc) {
  closeAccountsModal();
  if (typeof navGo === 'function') navGo('cabinets');
  if (typeof cabPick === 'function') { try { cabSel = null; } catch (e) {} cabPick(String(acc)); }
};

/* ── статус: кольорова пігулка й меню ── */
const accStKey = k => ({ active: 'ok', ban: 'bad', problem: 'warn', archive: 'mute' })[k] || 'mute';
window.accStMenu = function (e, id) {
  e.stopPropagation();
  document.getElementById('acc-st-menu')?.remove();
  const row = accRows.find(r => String(r.id) === String(id)); if (!row) return;
  const st = accStatusOf(row);
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  const b = e.currentTarget.getBoundingClientRect();
  const m = document.createElement('div');
  m.id = 'acc-st-menu'; m.className = 'acc-st-menu';
  m.style.left = (b.left / z) + 'px'; m.style.top = ((b.bottom + 4) / z) + 'px';
  m.innerHTML = Object.entries(ACC_STATUS).map(([k, s]) =>
    `<button type="button" class="is-${accStKey(k)}${k === st ? ' is-cur' : ''}" onclick="document.getElementById('acc-st-menu').remove();accSetStatus('${row.id}','${k}')"><i></i>${accTEsc(s.label)}${k === st ? '<em>✓</em>' : ''}</button>`).join('');
  document.body.appendChild(m);
  const off = ev => { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('mousedown', off, true); } };
  setTimeout(() => document.addEventListener('mousedown', off, true), 0);
};

/* ── ВЕРХНЯ СМУГА СТАТУСІВ ──
   «останній (перемикач) найкомфортніший, але кнопки з першого теж
   цікаві»: один ряд кнопок-фільтрів з кольоровою крапкою, кількістю й
   часткою, а під ним — підсумки: спенд учора, вартість акаунтів (ціни з
   файлів), нових за місяць, частка живих. Стара сітка плиток ховається;
   фільтр — той самий accSetFilter. */
function accStatBar(sum) {
  const tiles = sum.querySelector('.acc-tiles');
  if (tiles) tiles.style.display = 'none';
  sum.querySelector('.acc-sbar')?.remove();
  const rows = (accRows || []).filter(r => accStatusOf(r) !== 'archive');
  const all = rows.length;
  const cnt = k => rows.filter(r => accStatusOf(r) === k).length;
  const ys = typeof accYSpend === 'function' ? accYSpend() : {};
  const yN = (accRows || []).filter(r => (ys[String(r.account_id || '').trim()] || 0) > 0).length;
  const ySum = Object.values(ys).reduce((a, v) => a + (v > 0 ? v : 0), 0);
  const pct = n => all ? Math.round(n / all * 100) + '%' : '';
  const money = v => '$' + Math.round(v).toLocaleString('en-US');
  let value = 0, priced = 0;
  if (accFiles) rows.forEach(r => { const f = (accFiles[String(r.account_id)] || []).find(x => x.per != null); if (f) { value += f.per; priced++; } });
  const ym = new Date().toISOString().slice(0, 7);
  const fresh = rows.filter(r => String(r.created_at || r.added_at || '').slice(0, 7) === ym).length;
  const btn = (k, label, tone, n, extra) => `<button type="button" class="acc-sb is-${tone}${accFilter === k ? ' is-on' : ''}" onclick="accSetFilter('${k}')">
      ${tone !== 'all' ? '<i></i>' : ''}<span>${label}</span><b>${n}</b>${extra ? `<small>${extra}</small>` : ''}</button>`;
  sum.insertAdjacentHTML('beforeend', `<div class="acc-sbar">
    <div class="acc-sb-row">
      ${btn('', 'All', 'all', all)}
      ${Object.entries(ACC_STATUS).map(([k, st]) => btn(k, st.label, accStKey(k), cnt(k), pct(cnt(k)))).join('')}
      ${btn('yspend', 'Y. Spend', 'ac', yN, ySum ? money(ySum) : '')}
    </div>
    <div class="acc-sb-stats">
      <div><b>${ySum ? money(ySum) : '—'}</b><span>Spend yesterday</span></div>
      <div title="${priced ? 'Sum of cabinet prices from Files (file price ÷ cabinets), ' + priced + ' of ' + all + ' cabinets priced' : 'No prices in Files yet'}"><b>${priced ? money(value) : '—'}</b><span>Accounts value${priced && priced < all ? ' · ' + priced + '/' + all : ''}</span></div>
      <div><b>${fresh ? '+' + fresh : '0'}</b><span>New this month</span></div>
      <div><b>${pct(cnt('active')) || '—'}</b><span>Alive</span></div>
    </div></div>`);
}

/* ── доповнюємо готове вікно ── */
const ACC_COLS = 'grid-template-columns: minmax(140px,1.2fr) minmax(80px,.9fr) minmax(60px,.7fr) 40px 84px 64px 108px minmax(100px,1fr) minmax(130px,1.3fr) 96px;';
function accDecorate() {
  const body = document.getElementById('accounts-modal-body'); if (!body) return;
  const head = body.querySelector(':scope > div:first-child');
  const rowsEl = [...body.querySelectorAll('.acc-row')];
  if (!head || !rowsEl.length) return;
  head.setAttribute('style', ACC_COLS); head.classList.add('acc-head');
  if (!head.querySelector('.acc-h-tags')) head.insertAdjacentHTML('beforeend',
    '<span class="acc-h-tags text-[9px] text-slate-500 uppercase font-black tracking-widest">Tags</span>'
    + '<span class="text-[9px] text-slate-500 uppercase font-black tracking-widest text-right">Files</span>');
  rowsEl.forEach(el => {
    const idEl = el.firstElementChild;
    const acc = String(idEl && idEl.textContent || '').trim();
    const row = accRows.find(r => String(r.account_id) === acc);
    if (!row) return;
    if (accTagFilt && !(row.tags || []).includes(accTagFilt)) { el.style.display = 'none'; return; }
    el.setAttribute('style', ACC_COLS);
    // ID → FB LIVE
    idEl.classList.add('acc-id-go'); idEl.title = 'Open in FB LIVE'; idEl.setAttribute('onclick', `accGoLive('${acc}')`);
    // статус: пігулка-список замість ряду кнопок
    const sts = el.querySelector('.acc-sts');
    if (sts && typeof ACC_STATUS !== 'undefined') {
      const st = accStatusOf(row), look = accStatusLook(st);
      const opts = (ACC_STATUS[st] ? [] : [[st, look]]).concat(Object.entries(ACC_STATUS));
      /* «зроби статуси красивими в кольорах»: системний список не
         фарбується, тож — своя пігулка й своє меню з кольоровими пунктами. */
      sts.outerHTML = `<button type="button" class="acc-st-pill is-${accStKey(st)}" onclick="accStMenu(event, '${row.id}')"><i></i>${accTEsc(look.label)}<b>▾</b></button>`;
    }
    const tags = row.tags || [];
    el.insertAdjacentHTML('beforeend', `<div class="acc-tags">${tags.map(t => accTagChip(t,
        ` title="Клік — прибрати мітку" onclick="accTagDrop('${row.id}', decodeURIComponent('${encodeURIComponent(t)}'))"`)).join('')}
      <button type="button" class="acc-tag-add" onclick="accTagAdd('${row.id}')" title="Додати мітку">+</button></div>`);
    const fl = accFiles ? (accFiles[acc] || []) : null;
    const per = fl && fl.find(f => f.per != null);
    el.insertAdjacentHTML('beforeend', fl === null ? '<span class="acc-files is-wait">…</span>'
      : `<button type="button" class="acc-files${fl.length ? '' : ' is-none'}" onclick="accFilesOpen('${acc}')"
          title="${fl.length ? accTEsc(fl.map(f => f.title).join('\n')) + (per ? '\nЦіна кабінета з файла: $' + per.per.toFixed(2) : '') : 'Файлів з цим кабінетом немає — відкрити Files'}">
          Files${fl.length ? ' · ' + fl.length : ''}${per ? `<small>$${per.per.toFixed(2)}</small>` : ''}</button>`);
  });
  // мітки над списком: клік — фільтр
  const sum = document.getElementById('acc-summary');
  if (sum) accStatBar(sum);
  if (sum) {
    sum.querySelector('.acc-tagbar')?.remove();
    const all = accAllTags();
    if (all.length) sum.insertAdjacentHTML('beforeend', `<div class="acc-tagbar">${all.map(([t, n]) =>
      accTagChip(t + ' ' + n, ` class="acc-tag${accTagFilt === t ? ' is-on' : ''}" onclick="accTagPick(decodeURIComponent('${encodeURIComponent(t)}'))" title="Показати лише з цією міткою"`)
        .replace('class="acc-tag" ', '')).join('')}${accTagFilt ? '<button type="button" class="acc-tag-clear" onclick="accTagPick(\'\')">× усі</button>' : ''}</div>`);
  }
}

(function () {
  const wrap = () => {
    if (typeof renderAccountsModal !== 'function' || window.__accTagsWrapped) return !!window.__accTagsWrapped;
    const r0 = renderAccountsModal;
    window.renderAccountsModal = function () { const x = r0.apply(this, arguments); try { accDecorate(); } catch (e) { console.warn('acc tags', e); } return x; };
    const o0 = openAccountsModal;
    window.openAccountsModal = async function () { accTagFilt = ''; accFiles = null; const x = await o0.apply(this, arguments); await accFilesLoad(); renderAccountsModal(); return x; };
    window.__accTagsWrapped = true;
    return true;
  };
  if (!wrap()) document.addEventListener('DOMContentLoaded', wrap);
})();
