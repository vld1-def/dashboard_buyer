/* ═══════════ SHEETS → СВОЇ ТАБЛИЦІ ═══════════

   «в sheets ще зробити щоб я міг створювати таблиці (це не обовязково
   щоб було привязано до гугл таблиць) а свої в нашому дизайні».

   Таблиця живе в нашій базі (crm_sheets, див. CRM_SHEETS.sql): назва,
   стовпці з типом, рядки як набрано (формула починається з «=»).
   Бачить автор; з «Share with team» — і його команда (і може правити).

   Що вміє редактор:
     — клік, шифт-клік і протяжка виділяють; стрілки, Tab, Enter ходять;
     — почав друкувати — правиш; Enter/F2/подвійний клік — теж правиш;
     — Delete чистить виділене; Ctrl+C / Ctrl+V — з Excel і Google
       Таблиць і назад (табуляцією); Ctrl+Z / Ctrl+Y — назад/вперед;
     — типи стовпця: текст, число, гроші, відсоток, дата, галочка;
     — формули: =B2*C2, =SUM(B2:B20), AVG, MIN, MAX, COUNT, ROUND, ABS, IF;
     — сортування, вставка/видалення рядків і стовпців (правий клік),
       ширина стовпця перетягуванням, рядок Σ знизу;
     — зберігається само за секунду після зміни; Export CSV.

   Два люди правлять одну спільну таблицю одночасно — виграє той, хто
   зберіг останнім: це не Google Docs, і вдавати інакше не будемо. Тому
   перед збереженням перевіряємо, чи її не змінили за цей час, і
   кажемо про це, а не мовчки затираємо. */

let stList = [];            // [{id, name, shared, created_by, updated_at}]
let stCur = null;           // повна таблиця, що відкрита
let stLoaded = false;
let stSel = null;           // {r, c, r2, c2} — r/c — де почали, r2/c2 — де скінчили
let stEditing = null;       // {r, c}
let stUndo = [], stRedo = [];
let stSaveT = 0, stSaving = false, stSavedAt = '', stErr = '';
let stDrag = false;
let stMe = '';

const ST_TYPES = [
  { k: 'text', l: 'Text' }, { k: 'num', l: 'Number' }, { k: 'money', l: 'Money $' },
  { k: 'pct', l: 'Percent %' }, { k: 'date', l: 'Date' }, { k: 'check', l: 'Checkbox' }];
const ST_W = 140;

const stEsc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stLetter = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
const stColIdx = L => { let n = 0; for (const ch of L.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

/* ─────────── ФОРМУЛИ ───────────
   Без eval: свій маленький розбір. Посилання A1, діапазони A1:B5,
   функції, + - * / ^, порівняння для IF, дужки. Цикл (A1 = A1+1)
   дає #CYCLE, а не завислу сторінку. */
function stNum(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const s = String(v == null ? '' : v).trim().replace(/[\s$€₴]/g, '').replace(/%$/, '');
  if (s === '') return 0;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}
function stEval(r, c, seen) {
  const raw = stCur.rows[r] ? stCur.rows[r][c] : '';
  if (typeof raw !== 'string' || raw[0] !== '=') {
    const t = (stCur.cols[c] || {}).t;
    if (t === 'check') return raw === true || raw === 'true' || raw === 1 ? 1 : 0;
    if (t === 'pct' && raw !== '' && raw != null) { const n = stNum(raw); return Number.isFinite(n) ? n / 100 : raw; }
    const n = stNum(raw);
    return raw === '' || raw == null ? '' : Number.isFinite(n) && t !== 'text' && t !== 'date' ? n : raw;
  }
  const key = r + ':' + c;
  seen = seen || new Set();
  if (seen.has(key)) return '#CYCLE';
  seen.add(key);
  try {
    const v = stFormula(raw.slice(1), seen);
    seen.delete(key);
    return v;
  } catch (e) { seen.delete(key); return '#' + (e.message || 'ERR'); }
}
function stFormula(src, seen) {
  const toks = [];
  const re = /\s*(?:([A-Za-z]+\d+(?::[A-Za-z]+\d+)?)|(\d+(?:\.\d+)?)|("[^"]*")|([A-Za-z_]+)(?=\s*\()|(<=|>=|<>|[-+*/^(),<>=&]))/y;
  let m, pos = 0;
  const s = String(src);
  while (pos < s.length) {
    re.lastIndex = pos;
    m = re.exec(s);
    if (!m) { if (/^\s*$/.test(s.slice(pos))) break; throw new Error('SYNTAX'); }
    pos = re.lastIndex;
    if (m[1]) toks.push({ t: 'ref', v: m[1].toUpperCase() });
    else if (m[2]) toks.push({ t: 'num', v: Number(m[2]) });
    else if (m[3]) toks.push({ t: 'str', v: m[3].slice(1, -1) });
    else if (m[4]) toks.push({ t: 'fn', v: m[4].toUpperCase() });
    else if (m[5]) toks.push({ t: 'op', v: m[5] });
  }
  let i = 0;
  const peek = () => toks[i], eat = v => { if (toks[i] && toks[i].v === v) { i++; return true; } return false; };
  const cellVal = ref => {
    const mm = /^([A-Z]+)(\d+)$/.exec(ref);
    const c = stColIdx(mm[1]), r = Number(mm[2]) - 1;
    if (r < 0 || c < 0 || c >= stCur.cols.length) throw new Error('REF');
    return stEval(r, c, seen);
  };
  const range = ref => {
    const [a, b] = ref.split(':');
    const ma = /^([A-Z]+)(\d+)$/.exec(a), mb = /^([A-Z]+)(\d+)$/.exec(b);
    const c1 = Math.min(stColIdx(ma[1]), stColIdx(mb[1])), c2 = Math.max(stColIdx(ma[1]), stColIdx(mb[1]));
    const r1 = Math.min(+ma[2], +mb[2]) - 1, r2 = Math.min(Math.max(+ma[2], +mb[2]) - 1, stCur.rows.length - 1);
    const out = [];
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2 && c < stCur.cols.length; c++) out.push(stEval(r, c, seen));
    return out;
  };
  const num = v => { if (typeof v === 'string' && v[0] === '#') throw new Error(v.slice(1)); const n = stNum(v); return Number.isFinite(n) ? n : 0; };
  const FN = {
    SUM: a => a.reduce((s, v) => s + num(v), 0),
    AVG: a => { const n = a.filter(v => v !== '' && Number.isFinite(stNum(v))); return n.length ? n.reduce((s, v) => s + num(v), 0) / n.length : 0; },
    MIN: a => { const n = a.filter(v => v !== '' && Number.isFinite(stNum(v))).map(num); return n.length ? Math.min(...n) : 0; },
    MAX: a => { const n = a.filter(v => v !== '' && Number.isFinite(stNum(v))).map(num); return n.length ? Math.max(...n) : 0; },
    COUNT: a => a.filter(v => v !== '' && v != null).length,
    ROUND: a => { const p = Math.round(num(a[1] ?? 0)); const k = Math.pow(10, p); return Math.round(num(a[0]) * k) / k; },
    ABS: a => Math.abs(num(a[0])),
    IF: a => (num(a[0]) ? a[1] : (a[2] ?? '')),
  };
  FN.AVERAGE = FN.AVG;
  function primary() {
    const t = peek();
    if (!t) throw new Error('SYNTAX');
    if (t.t === 'op' && t.v === '-') { i++; return -num(power()); }
    if (t.t === 'op' && t.v === '+') { i++; return num(power()); }
    if (t.t === 'op' && t.v === '(') { i++; const v = compare(); if (!eat(')')) throw new Error('SYNTAX'); return v; }
    if (t.t === 'num' || t.t === 'str') { i++; return t.v; }
    if (t.t === 'ref') { i++; return t.v.includes(':') ? range(t.v).reduce((s, v) => s + num(v), 0) : cellVal(t.v); }
    if (t.t === 'fn') {
      i++;
      const f = FN[t.v];
      if (!f) throw new Error('NAME');
      if (!eat('(')) throw new Error('SYNTAX');
      const args = [];
      if (!eat(')')) {
        do {
          const a = peek();
          if (a && a.t === 'ref' && a.v.includes(':') && toks[i + 1] && (toks[i + 1].v === ',' || toks[i + 1].v === ')')) { i++; args.push(...range(a.v)); }
          else args.push(compare());
        } while (eat(','));
        if (!eat(')')) throw new Error('SYNTAX');
      }
      return f(args);
    }
    throw new Error('SYNTAX');
  }
  function power() { let v = primary(); while (eat('^')) v = Math.pow(num(v), num(primary())); return v; }
  function term() {
    let v = power();
    for (;;) {
      if (eat('*')) v = num(v) * num(power());
      else if (eat('/')) { const d = num(power()); if (d === 0) throw new Error('DIV/0'); v = num(v) / d; }
      else return v;
    }
  }
  function sum() {
    let v = term();
    for (;;) {
      if (eat('+')) v = num(v) + num(term());
      else if (eat('-')) v = num(v) - num(term());
      else if (eat('&')) v = String(v) + String(term());
      else return v;
    }
  }
  function compare() {
    const a = sum();
    const t = peek();
    if (t && t.t === 'op' && ['<', '>', '<=', '>=', '=', '<>'].includes(t.v)) {
      i++;
      const b = sum();
      const x = typeof a === 'number' || typeof b === 'number' ? [num(a), num(b)] : [String(a), String(b)];
      return ({ '<': x[0] < x[1], '>': x[0] > x[1], '<=': x[0] <= x[1], '>=': x[0] >= x[1], '=': x[0] === x[1], '<>': x[0] !== x[1] })[t.v] ? 1 : 0;
    }
    return a;
  }
  const v = compare();
  if (i < toks.length) throw new Error('SYNTAX');
  return typeof v === 'number' && !Number.isFinite(v) ? '#NUM' : v;
}

/* Як показати значення в клітинці — за типом стовпця. */
function stShow(v, t) {
  if (v === '' || v == null) return '';
  if (typeof v === 'string' && v[0] === '#') return v;
  if (t === 'money') { const n = stNum(v); return Number.isFinite(n) ? (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(v); }
  if (t === 'pct') { const n = typeof v === 'number' ? v : stNum(v) / 100; return Number.isFinite(n) ? (Math.round(n * 10000) / 100) + '%' : String(v); }
  if (t === 'num') { const n = stNum(v); return Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 4 }) : String(v); }
  if (typeof v === 'number') return String(Math.round(v * 1e6) / 1e6);
  return String(v);
}
const stNumeric = t => t === 'num' || t === 'money' || t === 'pct';

/* ─────────── ЗАВАНТАЖЕННЯ Й ЗБЕРЕЖЕННЯ ─────────── */
async function stLoadList(force) {
  if (stLoaded && !force) return stList;
  try {
    const { data: u } = await sb.auth.getUser();
    stMe = u && u.user ? u.user.id : '';
    const { data, error } = await sb.from('crm_sheets').select('id,name,shared,created_by,updated_at')
      .order('updated_at', { ascending: false }).limit(200);
    if (error) throw error;
    stList = data || [];
    stLoaded = true;
  } catch (e) { stList = []; stErr = /crm_sheets/.test(e.message || '') ? 'Run CRM_SHEETS.sql first' : (e.message || String(e)); }
  return stList;
}
/* Пункти для списку зверху Sheets (його малює widgets.js). */
window.stOpts = function (curId) {
  const own = stList.filter(s => !s.created_by || s.created_by === stMe);
  const team = stList.filter(s => s.created_by && s.created_by !== stMe);
  const opt = s => '<option value="my:' + s.id + '"' + (curId === s.id ? ' selected' : '') + '>'
    + stEsc(s.name) + (s.shared && s.created_by === stMe ? ' · team' : '') + '</option>';
  return (own.length ? '<optgroup label="My tables">' + own.map(opt).join('') + '</optgroup>' : '')
    + (team.length ? '<optgroup label="Team tables">' + team.map(opt).join('') + '</optgroup>' : '')
    + '<option value="my:new">+ New table…</option>';
};
window.stActive = () => stCur ? stCur.id : '';

function stBlank(nc, nr) {
  return { cols: Array.from({ length: nc }, (_, i) => ({ n: stLetter(i) === 'A' ? 'Name' : '', t: 'text', w: ST_W })),
           rows: Array.from({ length: nr }, () => Array(nc).fill('')) };
}

window.stCreate = async function (init) {
  let name = init && init.name;
  if (!name) {
    name = await ask({ title: 'New table', body: 'Name of the table', ok: 'Create',
      input: { value: '', placeholder: 'e.g. Agencies, Payments, Plan for December' } });
    if (name === false) return null;
    name = String(name || '').trim() || 'Untitled';
  }
  const b = init && init.cols ? { cols: init.cols, rows: init.rows || [] } : stBlank(6, 30);
  const { data, error } = await sb.from('crm_sheets').insert({ name, cols: b.cols, rows: b.rows })
    .select('id,name,cols,rows,merges,fmt,shared,created_by,updated_at').single();
  if (error) { toast('Could not create: ' + (/crm_sheets/.test(error.message) ? 'run CRM_SHEETS.sql' : error.message), 'error'); return null; }
  stList.unshift({ id: data.id, name: data.name, shared: data.shared, created_by: data.created_by, updated_at: data.updated_at });
  await stOpen(data.id, data);
  return data;
};

window.stOpen = async function (id, pre) {
  let d = pre;
  if (!d) {
    const { data, error } = await sb.from('crm_sheets').select('id,name,cols,rows,merges,fmt,shared,created_by,updated_at').eq('id', id).single();
    if (error) { toast('Could not open the table: ' + error.message, 'error'); return; }
    d = data;
  }
  stCur = { ...d, cols: Array.isArray(d.cols) ? d.cols : [], rows: Array.isArray(d.rows) ? d.rows : [] };
  stCur.rows = stCur.rows.map(r => { const a = Array.isArray(r) ? r.slice() : []; while (a.length < stCur.cols.length) a.push(''); return a; });
  stCur.merges = Array.isArray(d.merges) ? d.merges.filter(m => m && m.rs >= 1 && m.cs >= 1 && m.rs * m.cs > 1) : [];
  stCur.fmt = d.fmt && typeof d.fmt === 'object' && !Array.isArray(d.fmt) ? { ...d.fmt } : {};
  stSel = { r: 0, c: 0, r2: 0, c2: 0 }; stEditing = null; stUndo = []; stRedo = []; stSavedAt = ''; stErr = '';
  stMount();
  stPaint();
  stOptsRefresh();
};

window.stClose = function () {
  stFlush();
  stCur = null; stEditing = null;
  document.getElementById('st-wrap')?.classList.add('hidden');
};

function stTouch() {
  stCur.__dirty = true;
  clearTimeout(stSaveT);
  stSaveT = setTimeout(stSave, 900);
  stStatus();
}
async function stSave() {
  if (!stCur || !stCur.__dirty || stSaving) return;
  stSaving = true; stCur.__dirty = false; stStatus();
  const cur = stCur;
  try {
    /* Хтось інший зберіг цю таблицю, поки ми правили? Кажемо, а не
       затираємо мовчки. Своє однаково зберігаємо — інакше пропаде. */
    const { data: now } = await sb.from('crm_sheets').select('updated_at,updated_by').eq('id', cur.id).single();
    if (now && cur.updated_at && now.updated_at !== cur.updated_at && now.updated_by && now.updated_by !== stMe)
      toast('Someone else changed this table a moment ago — your version replaced theirs.', 'warn', 8000);
    const at = new Date().toISOString();
    const { error } = await sb.from('crm_sheets').update({ name: cur.name, cols: cur.cols, rows: cur.rows, merges: cur.merges || [], fmt: cur.fmt || {}, shared: !!cur.shared,
      updated_at: at, updated_by: stMe || null }).eq('id', cur.id);
    if (error) throw error;
    cur.updated_at = at;
    stSavedAt = new Date().toTimeString().slice(0, 5);
    stErr = '';
    const li = stList.find(s => s.id === cur.id);
    if (li) { li.name = cur.name; li.shared = cur.shared; li.updated_at = at; }
  } catch (e) { stErr = e.message || String(e); cur.__dirty = true; }
  stSaving = false;
  stStatus();
  if (stCur && stCur.__dirty && !stErr) stTouch();
}
function stFlush() { if (stCur && stCur.__dirty) { clearTimeout(stSaveT); stSave(); } }
window.addEventListener('beforeunload', stFlush);

function stStatus() {
  const el = document.getElementById('st-status');
  if (!el || !stCur) return;
  el.className = 'st-status' + (stErr ? ' is-bad' : '');
  el.textContent = stErr ? 'Not saved: ' + stErr : stSaving ? 'Saving…' : stCur.__dirty ? 'Unsaved…' : stSavedAt ? 'Saved ' + stSavedAt : 'Saved';
}

/* ─────────── ПРАВКИ (з «назад») ─────────── */
function stSnap() {
  stUndo.push(JSON.stringify({ cols: stCur.cols, rows: stCur.rows, merges: stCur.merges || [], fmt: stCur.fmt || {} }));
  if (stUndo.length > 80) stUndo.shift();
  stRedo = [];
}
function stRestore(from, to) {
  const s = from.pop(); if (!s) return;
  to.push(JSON.stringify({ cols: stCur.cols, rows: stCur.rows, merges: stCur.merges || [], fmt: stCur.fmt || {} }));
  const o = JSON.parse(s);
  stCur.cols = o.cols; stCur.rows = o.rows; stCur.merges = o.merges || []; stCur.fmt = o.fmt || {};
  stClampSel(); stTouch(); stPaint();
}
function stClampSel() {
  const R = stCur.rows.length - 1, C = stCur.cols.length - 1;
  const f = (v, m) => Math.max(0, Math.min(v, m));
  if (!stSel) stSel = { r: 0, c: 0, r2: 0, c2: 0 };
  stSel = { r: f(stSel.r, R), c: f(stSel.c, C), r2: f(stSel.r2, R), c2: f(stSel.c2, C) };
}
function stRange() {
  const s = stSel || { r: 0, c: 0, r2: 0, c2: 0 };
  return stExpand({ r1: Math.min(s.r, s.r2), r2: Math.max(s.r, s.r2), c1: Math.min(s.c, s.c2), c2: Math.max(s.c, s.c2) });
}

/* ─────────── ОБ'ЄДНАНІ КЛІТИНКИ ───────────
   «А ще було б круто … об'єднувати». Об'єднання — {r, c, rs, cs}:
   ліва верхня клітинка і скільки рядків/стовпців вона займає. Значення
   живе лише в лівій верхній; решта сховані. Виділення, що зачіпає
   об'єднану, розширюється на неї всю — як в Excel. */
function stMergeAt(r, c) {
  return (stCur.merges || []).find(m => r >= m.r && r < m.r + m.rs && c >= m.c && c < m.c + m.cs) || null;
}
function stExpand(g) {
  const ms = (stCur && stCur.merges) || [];
  if (!ms.length) return g;
  let ch = true;
  while (ch) {
    ch = false;
    for (const m of ms) {
      if (m.r > g.r2 || m.r + m.rs - 1 < g.r1 || m.c > g.c2 || m.c + m.cs - 1 < g.c1) continue;
      const n = { r1: Math.min(g.r1, m.r), r2: Math.max(g.r2, m.r + m.rs - 1), c1: Math.min(g.c1, m.c), c2: Math.max(g.c2, m.c + m.cs - 1) };
      if (n.r1 !== g.r1 || n.r2 !== g.r2 || n.c1 !== g.c1 || n.c2 !== g.c2) { g = n; ch = true; }
    }
  }
  return g;
}
window.stMerge = async function () {
  const g = stRange();
  if (g.r1 === g.r2 && g.c1 === g.c2) { toast('Select two or more cells to merge', 'warn'); return; }
  let lost = 0;
  for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++)
    if ((r !== g.r1 || c !== g.c1) && stCur.rows[r][c] !== '' && stCur.rows[r][c] != null && stCur.rows[r][c] !== false) lost++;
  if (lost && !await ask({ title: 'Merge cells?', ok: 'Merge',
    body: 'Only the top-left value stays. ' + lost + ' other cell(s) with values will be cleared.' })) return;
  stSnap();
  stCur.merges = (stCur.merges || []).filter(m => m.r > g.r2 || m.r + m.rs - 1 < g.r1 || m.c > g.c2 || m.c + m.cs - 1 < g.c1);
  for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++)
    if (r !== g.r1 || c !== g.c1) stCur.rows[r][c] = stCur.cols[c].t === 'check' ? false : '';
  stCur.merges.push({ r: g.r1, c: g.c1, rs: g.r2 - g.r1 + 1, cs: g.c2 - g.c1 + 1 });
  stSel = { r: g.r1, c: g.c1, r2: g.r1, c2: g.c1 };
  stTouch(); stPaint();
};
window.stUnmerge = function () {
  const g = stRange();
  const before = (stCur.merges || []).length;
  const keep = (stCur.merges || []).filter(m => m.r > g.r2 || m.r + m.rs - 1 < g.r1 || m.c > g.c2 || m.c + m.cs - 1 < g.c1);
  if (keep.length === before) return;
  stSnap(); stCur.merges = keep; stTouch(); stPaint();
};
function stHasMerge(g) {
  return (stCur.merges || []).some(m => !(m.r > g.r2 || m.r + m.rs - 1 < g.r1 || m.c > g.c2 || m.c + m.cs - 1 < g.c1));
}
window.stMergeToggle = function () { stHasMerge(stRange()) ? stUnmerge() : stMerge(); };
/* Вставили рядки/стовпці: об'єднання нижче (правіше) їдуть, а те, що
   перетинає місце вставки, росте. Прибрали — зсуваються й меншають;
   стало однією клітинкою — зникає. */
function stShiftMerges(kind, at, by) {
  const P = kind === 'r' ? ['r', 'rs'] : ['c', 'cs'];
  stCur.merges = (stCur.merges || []).map(m => {
    const o = { ...m }, s0 = o[P[0]], n = o[P[1]];
    if (by > 0) {
      if (s0 >= at) o[P[0]] = s0 + by;
      else if (at < s0 + n) o[P[1]] = n + by;
    } else {
      const d1 = at + by, d2 = at - 1;                 // видалено [d1..d2]
      const ov = Math.max(0, Math.min(d2, s0 + n - 1) - Math.max(d1, s0) + 1);
      o[P[1]] = n - ov;
      if (s0 > d2) o[P[0]] = s0 + by;
      else if (s0 >= d1) o[P[0]] = d1;
    }
    return o;
  }).filter(m => m.rs >= 1 && m.cs >= 1 && m.rs * m.cs > 1);
}
function stEnsure(r, c) {
  while (stCur.cols.length <= c) stCur.cols.push({ n: '', t: 'text', w: ST_W });
  stCur.rows.forEach(row => { while (row.length < stCur.cols.length) row.push(''); });
  while (stCur.rows.length <= r) stCur.rows.push(Array(stCur.cols.length).fill(''));
}
function stSet(r, c, v) {
  stEnsure(r, c);
  const t = stCur.cols[c].t;
  if (t === 'check' && typeof v === 'string' && !v.startsWith('=')) v = /^(1|true|yes|x|✓|так)$/i.test(v.trim());
  stCur.rows[r][c] = v;
}

/* ─────────── ФОРМАТ КЛІТИНОК ───────────
   «перенос рядка + кольори комірок». fmt — {"r:c": {bg, fg, w}}:
   заливка, колір тексту, перенос. Ключ — адреса, тому вставка/видалення
   рядків і стовпців зсуває формат слідом (stShiftFmt), а сортування
   переносить його разом із рядком. */
const ST_BG = ['rgba(239,68,68,.30)', 'rgba(249,115,22,.30)', 'rgba(234,179,8,.32)', 'rgba(34,197,94,.28)',
               'rgba(20,184,166,.28)', 'rgba(59,130,246,.30)', 'rgba(139,92,246,.32)', 'rgba(236,72,153,.30)', 'rgba(148,163,184,.28)'];
const ST_FG = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#2dd4bf', '#60a5fa', '#a78bfa', '#f472b6', '#94a3b8'];
const stFmt = (r, c) => (stCur.fmt && stCur.fmt[r + ':' + c]) || {};
function stFmtSet(r, c, patch) {
  if (!stCur.fmt) stCur.fmt = {};
  const k = r + ':' + c, o = { ...(stCur.fmt[k] || {}), ...patch };
  Object.keys(o).forEach(x => { if (o[x] === null || o[x] === false || o[x] === '') delete o[x]; });
  if (Object.keys(o).length) stCur.fmt[k] = o; else delete stCur.fmt[k];
}
function stEachSel(f) {
  const { r1, r2, c1, c2 } = stRange();
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
    const m = stMergeAt(r, c);
    if (m && (m.r !== r || m.c !== c)) continue;             // формат об'єднаної живе в лівій верхній
    f(r, c);
  }
}
function stRangeWrapped() { let all = true; stEachSel((r, c) => { if (!stFmt(r, c).w) all = false; }); return all; }
function stRangeHasFmt() { let any = false; stEachSel((r, c) => { if (Object.keys(stFmt(r, c)).length) any = true; }); return any; }
window.stWrapToggle = function () {
  const on = !stRangeWrapped();
  stSnap(); stEachSel((r, c) => stFmtSet(r, c, { w: on })); stTouch(); stPaint(); stFocus();
};
window.stFmtApply = function (kind, color) {
  stSnap(); stEachSel((r, c) => stFmtSet(r, c, { [kind]: color || null })); stTouch(); stPaint(); stFocus();
};
function stFmtClear() { stSnap(); stEachSel((r, c) => { if (stCur.fmt) delete stCur.fmt[r + ':' + c]; }); stTouch(); stPaint(); stFocus(); }
window.stPalette = function (kind, btn, x, y) {
  document.getElementById('st-pal')?.remove();
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  if (btn) { const b = btn.getBoundingClientRect(); x = b.left * z; y = b.bottom * z + 4; }
  const list = kind === 'bg' ? ST_BG : ST_FG;
  const p = document.createElement('div');
  p.id = 'st-pal'; p.className = 'st-menu st-pal';
  p.innerHTML = `<div class="st-pal-t">${kind === 'bg' ? 'Fill' : 'Text colour'}</div><div class="st-pal-g">`
    + list.map(c => `<button class="st-pal-c" data-c="${c}" title="${c}" style="${kind === 'bg' ? 'background:' + c : 'color:' + c}">${kind === 'bg' ? '' : 'A'}</button>`).join('')
    + `</div><button class="st-pal-none" data-c="">${kind === 'bg' ? 'No fill' : 'Default colour'}</button>`
    + `<label class="st-pal-own">Own <input type="color" value="${kind === 'bg' ? '#334155' : '#ffffff'}"></label>`;
  document.body.appendChild(p);
  const W = p.offsetWidth * z, H = p.offsetHeight * z;
  p.style.left = Math.min(x, innerWidth - W - 8) / z + 'px';
  p.style.top = Math.min(y, innerHeight - H - 8) / z + 'px';
  p.onclick = e => { const b = e.target.closest('button[data-c]'); if (!b) return; p.remove(); stFmtApply(kind, b.dataset.c); };
  p.querySelector('input[type=color]').onchange = e => { const v = e.target.value; p.remove();
    stFmtApply(kind, kind === 'bg' ? v + '55' : v); };                 // своя заливка — напівпрозора, щоб текст читався
  setTimeout(() => document.addEventListener('mousedown', function off(e) { if (!p.contains(e.target)) { p.remove(); document.removeEventListener('mousedown', off); } }), 0);
};
/* Вставили/прибрали рядки чи стовпці — формат їде слідом, як об'єднання. */
function stShiftFmt(kind, at, by) {
  const out = {};
  for (const [k, f] of Object.entries(stCur.fmt || {})) {
    let [r, c] = k.split(':').map(Number);
    let v = kind === 'r' ? r : c;
    if (by > 0) { if (v >= at) v += by; }
    else { const d1 = at + by; if (v >= d1 && v < at) continue; if (v >= at) v += by; }
    if (kind === 'r') r = v; else c = v;
    out[r + ':' + c] = f;
  }
  stCur.fmt = out;
}
/* Редактор росте разом із текстом — видно всі рядки, набрані через Alt+Enter. */
function stEdFit(el) {
  el.style.height = 'auto';
  el.style.height = Math.max(el.parentElement ? el.parentElement.clientHeight : 26, el.scrollHeight) + 'px';
}

/* ─────────── МАЛЮВАННЯ ─────────── */
function stMount() {
  ['sh-frame', 'sh-empty', 'sh-table', 'sh-filebar', 'sh-sum', 'ct-wrap'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
  const open = document.getElementById('sh-open'); if (open) open.style.display = 'none';
  const del = document.querySelector('#sheets-panel .sh-del'); if (del) del.style.display = 'none';
  let w = document.getElementById('st-wrap');
  if (!w) {
    w = document.createElement('div');
    w.id = 'st-wrap'; w.className = 'st-wrap';
    document.getElementById('sheets-panel')?.insertBefore(w, document.getElementById('sh-frame'));
  }
  w.classList.remove('hidden');
}

function stPaint() {
  const w = document.getElementById('st-wrap');
  if (!w || !stCur) return;
  const mine = !stCur.created_by || stCur.created_by === stMe;
  /* Таблицю перемальовуємо цілком — фокус клавіатури мусить лишитись
     на ній, інакше Ctrl+Z / стрілки після правки йдуть у нікуди. */
  const hadFocus = w.contains(document.activeElement) && !document.activeElement.matches('.st-name, .st-fx');
  const keepScroll = w.querySelector('.st-grid-box');
  const sx = keepScroll ? keepScroll.scrollLeft : 0, sy = keepScroll ? keepScroll.scrollTop : 0;
  const { r1, r2, c1, c2 } = stRange();
  const cols = stCur.cols;
  const head = cols.map((c, i) => `<th style="width:${c.w || ST_W}px;min-width:${c.w || ST_W}px" data-c="${i}" class="${i >= c1 && i <= c2 ? 'is-hl' : ''}">
      <div class="st-th"><span class="st-th-l">${stLetter(i)}</span><span class="st-th-n" title="Double-click to rename">${stEsc(c.n || '')}</span>
      ${c.t !== 'text' ? `<span class="st-th-t">${{ num: '#', money: '$', pct: '%', date: 'D', check: '✓' }[c.t] || ''}</span>` : ''}
      <button class="st-th-m" data-cm="${i}" title="Column menu">▾</button></div><i class="st-rs" data-rs="${i}"></i></th>`).join('');
  const body = stCur.rows.map((row, r) => `<tr><td class="st-n${r >= r1 && r <= r2 ? ' is-hl' : ''}" data-rn="${r}">${r + 1}</td>`
    + cols.map((col, c) => {
      const mg = stMergeAt(r, c);
      if (mg && (mg.r !== r || mg.c !== c)) return '';        // схована під об'єднаною
      const span = mg ? (mg.rs > 1 ? ` rowspan="${mg.rs}"` : '') + (mg.cs > 1 ? ` colspan="${mg.cs}"` : '') : '';
      const sel = r >= r1 && r <= r2 && c >= c1 && c <= c2;
      const cur = stSel && r === stSel.r && c === stSel.c;
      const raw = row[c];
      let inner;
      if (stEditing && stEditing.r === r && stEditing.c === c) inner = '';
      else if (col.t === 'check' && !(typeof raw === 'string' && raw[0] === '=')) inner = `<span class="st-chk${raw === true || raw === 'true' ? ' is-on' : ''}"></span>`;
      else inner = stEsc(stShow(stEval(r, c), col.t));
      const fm = stFmt(r, c);
      const sty = (fm.bg ? 'background-color:' + fm.bg + ';' : '') + (fm.fg ? 'color:' + fm.fg + ';' : '');
      const cls = (sel ? ' is-sel' : '') + (cur ? ' is-cur' : '') + (stNumeric(col.t) ? ' is-num' : '') + (fm.w ? ' is-wrap' : '')
        + (typeof raw === 'string' && raw[0] === '=' ? ' is-f' : '') + (col.t === 'check' ? ' is-chk' : '') + (mg ? ' is-merged' : '');
      return `<td data-r="${r}" data-c="${c}"${span} class="${cls.trim()}"${sty ? ` style="${sty}"` : ''}>${inner}</td>`;
    }).join('') + '</tr>').join('');
  const sums = cols.map((col, c) => {
    if (!stNumeric(col.t)) return '<td></td>';
    let s = 0, n = 0;
    stCur.rows.forEach((_, r) => { const v = stEval(r, c); const x = typeof v === 'number' ? v : stNum(v); if (v !== '' && Number.isFinite(x)) { s += x; n++; } });
    return `<td class="is-num">${n ? stEsc(stShow(col.t === 'pct' ? s / n : s, col.t)) : ''}</td>`;
  }).join('');
  const hasSum = cols.some(c => stNumeric(c.t));

  w.innerHTML = `<div class="st-bar">
      <input class="st-name" id="st-name" value="${stEsc(stCur.name)}" ${mine ? '' : 'readonly'} title="Table name"
        onchange="stRename(this.value)">
      <span class="st-fx-l">fx</span><input class="st-fx" id="st-fx" placeholder="Value or =SUM(B2:B10)"
        onkeydown="stFxKey(event)" oninput="stFxLive(this.value)">
      <button class="sh-btn" onclick="stAddRows(10)" title="Add 10 rows at the bottom">+ Rows</button>
      <button class="sh-btn" onclick="stAddCol()" title="Add a column on the right">+ Column</button>
      <button class="sh-btn" onclick="stMergeToggle()" title="Merge the selected cells into one — or split a merged cell back">Merge / Split</button>
      <button class="sh-btn st-fbtn" onclick="stWrapToggle()" title="Wrap text: long text goes onto several lines (Alt+Enter inside a cell — new line)">↵ Wrap</button>
      <button class="sh-btn st-fbtn" onclick="stPalette('bg', this)" title="Fill colour of the selected cells"><i class="st-sw st-sw-bg"></i>Fill</button>
      <button class="sh-btn st-fbtn" onclick="stPalette('fg', this)" title="Text colour of the selected cells"><b class="st-sw-fg">A</b>Text</button>
      ${mine ? `<label class="st-share" title="Your team sees and can edit this table"><input type="checkbox" ${stCur.shared ? 'checked' : ''} onchange="stShare(this.checked)"> Share with team</label>` : '<span class="st-share is-ro">Team table</span>'}
      <button class="sh-btn" onclick="stCsv()" title="Download as CSV (opens in Excel / Google Sheets)">Export CSV</button>
      ${mine ? '<button class="sh-btn sh-del" onclick="stDelete()">Delete table</button>' : ''}
      <span id="st-status" class="st-status"></span>
    </div>
    <div class="st-grid-box" tabindex="0"><table class="st-grid"><thead><tr><th class="st-n st-corner" title="Select all"></th>${head}</tr></thead>
      <tbody>${body}</tbody>${hasSum ? `<tfoot><tr><td class="st-n">Σ</td>${sums}</tr></tfoot>` : ''}</table></div>
    <div class="st-foot" id="st-foot"></div>`;
  const box = w.querySelector('.st-grid-box');
  box.scrollLeft = sx; box.scrollTop = sy;
  stBind(box);
  stStatus();
  stFootPaint();
  stFxSync();
  if (stEditing) stEditorOpen(stEditing.r, stEditing.c, stEditing.init);
  else if (hadFocus) stFocus();
}

/* Підсумок виділеного — як у таблицях: кількість, сума, середнє. */
function stFootPaint() {
  const el = document.getElementById('st-foot'); if (!el || !stCur) return;
  const { r1, r2, c1, c2 } = stRange();
  let n = 0, s = 0, k = 0;
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
    const v = stEval(r, c); if (v === '' || v == null) continue;
    k++; const x = typeof v === 'number' ? v : stNum(v); if (Number.isFinite(x)) { n++; s += x; }
  }
  const cells = (r2 - r1 + 1) * (c2 - c1 + 1);
  el.innerHTML = `<span class="st-ref">${stLetter(c1)}${r1 + 1}${cells > 1 ? ':' + stLetter(c2) + (r2 + 1) : ''}</span>`
    + (k ? `<span>Count <b>${k}</b></span>` : '')
    + (n ? `<span>Sum <b>${stEsc(Math.round(s * 100) / 100)}</b></span><span>Avg <b>${stEsc(Math.round(s / n * 100) / 100)}</b></span>` : '')
    + `<span class="st-hint">Type to edit · Enter · Tab · arrows · Ctrl+C / Ctrl+V from Excel · Alt+Enter — new line in a cell · right-click for rows and columns · =SUM(B2:B9)</span>`;
}
function stFxSync() {
  const fx = document.getElementById('st-fx'); if (!fx || !stCur || !stSel) return;
  const v = (stCur.rows[stSel.r] || [])[stSel.c];
  if (document.activeElement !== fx) fx.value = v === true ? 'TRUE' : v === false ? 'FALSE' : (v == null ? '' : String(v));
}
function stSelPaint() {
  // Легке перемальовування лише виділення — без перебудови таблиці.
  const w = document.getElementById('st-wrap'); if (!w) return;
  const { r1, r2, c1, c2 } = stRange();
  w.querySelectorAll('td[data-r]').forEach(td => {
    const r = +td.dataset.r, c = +td.dataset.c;
    td.classList.toggle('is-sel', r >= r1 && r <= r2 && c >= c1 && c <= c2);
    td.classList.toggle('is-cur', r === stSel.r && c === stSel.c);
  });
  w.querySelectorAll('td[data-rn]').forEach(td => td.classList.toggle('is-hl', +td.dataset.rn >= r1 && +td.dataset.rn <= r2));
  w.querySelectorAll('th[data-c]').forEach(th => th.classList.toggle('is-hl', +th.dataset.c >= c1 && +th.dataset.c <= c2));
  const cur = w.querySelector('td.is-cur');
  if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  stFootPaint(); stFxSync();
}

/* ─────────── РЕДАГУВАННЯ КЛІТИНКИ ─────────── */
function stEditorOpen(r, c, init) {
  const w = document.getElementById('st-wrap'); if (!w) return;
  const td = w.querySelector(`td[data-r="${r}"][data-c="${c}"]`); if (!td) return;
  td.classList.add('is-edit');
  const raw = (stCur.rows[r] || [])[c];
  const inp = document.createElement('textarea');
  inp.className = 'st-ed';
  inp.rows = 1;
  inp.value = init !== undefined ? init : (raw === true ? 'TRUE' : raw === false ? '' : raw == null ? '' : String(raw));
  td.innerHTML = ''; td.appendChild(inp);
  inp.focus();
  const L = inp.value.length; inp.setSelectionRange(L, L);
  inp.onkeydown = e => {
    e.stopPropagation();             // інакше той самий Tab/Enter ще раз піде в таблицю
    if (e.key === 'Enter' && (e.altKey || e.ctrlKey || e.metaKey)) {   // Alt+Enter — новий рядок у клітинці, як в Excel
      e.preventDefault();
      const a = inp.selectionStart, b = inp.selectionEnd;
      inp.value = inp.value.slice(0, a) + '\n' + inp.value.slice(b);
      inp.setSelectionRange(a + 1, a + 1); stEdFit(inp); inp.oninput();
    }
    else if (e.key === 'Enter') { e.preventDefault(); stCommit(inp.value, e.shiftKey ? -1 : 1, 0); }
    else if (e.key === 'Tab') { e.preventDefault(); stCommit(inp.value, 0, e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); stEditing = null; stPaint(); stFocus(); }
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && init !== undefined) { e.preventDefault(); stCommit(inp.value, e.key === 'ArrowUp' ? -1 : 1, 0); }
  };
  inp.oninput = () => { const fx = document.getElementById('st-fx'); if (fx) fx.value = inp.value; stEdFit(inp); };
  stEdFit(inp);
  inp.onblur = () => { if (stEditing && stEditing.r === r && stEditing.c === c) stCommit(inp.value, 0, 0, true); };
}
function stCommit(v, dr, dc, quiet) {
  if (!stEditing) return;
  const { r, c } = stEditing;
  stEditing = null;
  const old = (stCur.rows[r] || [])[c];
  if (String(old == null ? '' : old) !== String(v)) {
    stSnap(); stSet(r, c, v);
    if (typeof v === 'string' && v.includes('\n')) stFmtSet(r, c, { w: true });   // є перенос — показуємо в кілька рядків
    stTouch();
  }
  if (dr || dc) {
    const nr = Math.max(0, r + dr), nc = Math.max(0, Math.min(stCur.cols.length - 1, c + dc));
    if (nr >= stCur.rows.length) stEnsure(nr, nc);
    stSel = { r: nr, c: nc, r2: nr, c2: nc };
  }
  stPaint();
  if (!quiet) stFocus();
}
function stFocus() { document.querySelector('#st-wrap .st-grid-box')?.focus({ preventScroll: true }); }

window.stFxKey = function (e) {
  if (e.key === 'Enter' && stSel) {
    e.preventDefault();
    stSnap(); stSet(stSel.r, stSel.c, e.target.value); stTouch(); stPaint(); stFocus();
  } else if (e.key === 'Escape') { stFxSync(); stFocus(); }
};
window.stFxLive = function () {};

/* ─────────── ПОДІЇ ─────────── */
function stBind(box) {
  box.onmousedown = e => {
    const rs = e.target.closest('.st-rs');
    if (rs) return stResizeStart(e, +rs.dataset.rs);
    const cm = e.target.closest('[data-cm]');
    if (cm) { e.preventDefault(); return stColMenu(+cm.dataset.cm, cm); }
    if (e.target.closest('.st-ed')) return;
    const td = e.target.closest('td[data-r]');
    const rn = e.target.closest('td[data-rn]');
    const th = e.target.closest('th[data-c]');
    if (e.button === 2) return;
    if (stEditing) stCommit(document.querySelector('#st-wrap .st-ed')?.value ?? '', 0, 0, true);
    if (e.target.closest('.st-corner')) { stSel = { r: 0, c: 0, r2: stCur.rows.length - 1, c2: stCur.cols.length - 1 }; stSelPaint(); return; }
    if (td) {
      const r = +td.dataset.r, c = +td.dataset.c;
      if (stCur.cols[c].t === 'check' && e.target.closest('.st-chk')) {
        stSnap(); const v = stCur.rows[r][c]; stSet(r, c, !(v === true || v === 'true')); stTouch();
        stSel = { r, c, r2: r, c2: c }; stPaint(); stFocus(); return;
      }
      if (e.shiftKey && stSel) stSel = { ...stSel, r2: r, c2: c };
      else stSel = { r, c, r2: r, c2: c };
      stDrag = true;
      stSelPaint(); e.preventDefault(); box.focus({ preventScroll: true });
    } else if (rn) {
      const r = +rn.dataset.rn;
      stSel = e.shiftKey && stSel ? { ...stSel, r2: r, c2: stCur.cols.length - 1 } : { r, c: 0, r2: r, c2: stCur.cols.length - 1 };
      stDrag = 'row'; stSelPaint(); e.preventDefault(); box.focus({ preventScroll: true });
    } else if (th) {
      const c = +th.dataset.c;
      stSel = e.shiftKey && stSel ? { ...stSel, c2: c, r2: stCur.rows.length - 1 } : { r: 0, c, r2: stCur.rows.length - 1, c2: c };
      stSelPaint(); e.preventDefault(); box.focus({ preventScroll: true });
    }
  };
  box.onmouseover = e => {
    if (!stDrag) return;
    const td = e.target.closest('td[data-r]'), rn = e.target.closest('td[data-rn]');
    if (stDrag === 'row' && (td || rn)) { stSel = { ...stSel, r2: +(td || rn).dataset[td ? 'r' : 'rn'] }; stSelPaint(); }
    else if (stDrag === true && td) { stSel = { ...stSel, r2: +td.dataset.r, c2: +td.dataset.c }; stSelPaint(); }
  };
  box.ondblclick = e => {
    const td = e.target.closest('td[data-r]');
    if (td && stCur.cols[+td.dataset.c].t !== 'check') { stEditing = { r: +td.dataset.r, c: +td.dataset.c }; stPaint(); return; }
    const th = e.target.closest('th[data-c]');
    if (th && !e.target.closest('[data-cm]')) stRenameCol(+th.dataset.c);
  };
  box.oncontextmenu = e => {
    const td = e.target.closest('td[data-r], td[data-rn]');
    if (!td) return;
    e.preventDefault();
    const r = +(td.dataset.r ?? td.dataset.rn), c = td.dataset.c !== undefined ? +td.dataset.c : 0;
    const { r1, r2, c1, c2 } = stRange();
    if (!(r >= r1 && r <= r2 && c >= c1 && c <= c2)) { stSel = { r, c, r2: r, c2: c }; stSelPaint(); }
    stCellMenu(e.clientX, e.clientY);
  };
  box.onkeydown = stKey;
  box.oncopy = e => { if (stEditing) return; e.preventDefault(); e.clipboardData.setData('text/plain', stCopyText()); };
  box.oncut = e => { if (stEditing) return; e.preventDefault(); e.clipboardData.setData('text/plain', stCopyText()); stClear(); };
  box.onpaste = e => { if (stEditing) return; e.preventDefault(); stPaste(e.clipboardData.getData('text/plain')); };
}
document.addEventListener('mouseup', () => { stDrag = false; });

function stKey(e) {
  if (!stCur || stEditing) return;
  const mod = e.ctrlKey || e.metaKey;
  const { r, c } = stSel;
  const R = stCur.rows.length - 1, C = stCur.cols.length - 1;
  const move = (dr, dc) => {
    e.preventDefault();
    if (e.shiftKey && !['Tab', 'Enter'].includes(e.key)) {
      stSel = { ...stSel, r2: Math.max(0, Math.min(R, stSel.r2 + dr)), c2: Math.max(0, Math.min(C, stSel.c2 + dc)) };
    } else {
      /* З об'єднаної виходимо з її краю, а не з лівої верхньої. */
      const m0 = stMergeAt(r, c);
      const br = m0 && dr > 0 ? m0.r + m0.rs - 1 : r, bc = m0 && dc > 0 ? m0.c + m0.cs - 1 : c;
      let nr = Math.max(0, Math.min(R, br + dr)), nc = Math.max(0, Math.min(C, bc + dc));
      const m1 = stMergeAt(nr, nc);
      if (m1) { nr = m1.r; nc = m1.c; }
      stSel = { r: nr, c: nc, r2: nr, c2: nc };
    }
    stSelPaint();
  };
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? stRestore(stRedo, stUndo) : stRestore(stUndo, stRedo); }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); return stRestore(stRedo, stUndo); }
  if (mod && e.altKey && e.code === 'KeyM') { e.preventDefault(); return stMergeToggle(); }
  if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); stSel = { r: 0, c: 0, r2: R, c2: C }; return stSelPaint(); }
  if (mod) return;                          // Ctrl+C / Ctrl+V — події copy/paste вище
  switch (e.key) {
    case 'ArrowUp': return move(-1, 0);
    case 'ArrowDown': return move(1, 0);
    case 'ArrowLeft': return move(0, -1);
    case 'ArrowRight': return move(0, 1);
    case 'Tab': return move(0, e.shiftKey ? -1 : 1);
    case 'Enter': case 'F2':
      e.preventDefault();
      if (stCur.cols[c].t === 'check') { stSnap(); const v = stCur.rows[r][c]; stSet(r, c, !(v === true || v === 'true')); stTouch(); return stPaint(); }
      stEditing = { r, c }; return stPaint();
    case 'Delete': case 'Backspace': e.preventDefault(); return stClear();
    case ' ':
      if (stCur.cols[c].t === 'check') { e.preventDefault(); stSnap(); const v = stCur.rows[r][c]; stSet(r, c, !(v === true || v === 'true')); stTouch(); return stPaint(); }
  }
  if (e.key.length === 1 && !e.altKey) {
    e.preventDefault();
    stEditing = { r, c, init: e.key };
    stPaint();
  }
}

function stClear() {
  const { r1, r2, c1, c2 } = stRange();
  stSnap();
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) stCur.rows[r][c] = stCur.cols[c].t === 'check' ? false : '';
  stTouch(); stPaint();
}
function stCopyText() {
  const { r1, r2, c1, c2 } = stRange();
  const out = [];
  for (let r = r1; r <= r2; r++) {
    const line = [];
    for (let c = c1; c <= c2; c++) { const v = stEval(r, c); line.push(String(v === '' ? '' : stShow(v, stCur.cols[c].t)).replace(/[\t\n]/g, ' ')); }
    out.push(line.join('\t'));
  }
  return out.join('\n');
}
/* Вставка з Excel / Google: рядки — переносом, клітинки — табуляцією.
   Таблиця сама росте, якщо вставили більше, ніж є. Одне значення на
   виділений діапазон — заповнює весь діапазон. */
function stPaste(txt) {
  if (!txt) return;
  const lines = String(txt).replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map(l => l.split('\t'));
  const { r1, r2, c1, c2 } = stRange();
  stSnap();
  if (lines.length === 1 && lines[0].length === 1 && (r2 > r1 || c2 > c1)) {
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) stSet(r, c, lines[0][0]);
  } else {
    lines.forEach((l, i) => l.forEach((v, j) => stSet(r1 + i, c1 + j, v)));
    stSel = { r: r1, c: c1, r2: r1 + lines.length - 1, c2: c1 + Math.max(...lines.map(l => l.length)) - 1 };
  }
  stTouch(); stPaint();
}

/* ─────────── РЯДКИ, СТОВПЦІ, МЕНЮ ─────────── */
window.stAddRows = function (n) {
  stSnap();
  for (let i = 0; i < n; i++) stCur.rows.push(Array(stCur.cols.length).fill(''));
  stTouch(); stPaint();
  const b = document.querySelector('#st-wrap .st-grid-box'); if (b) b.scrollTop = b.scrollHeight;
};
window.stAddCol = function (at) {
  stSnap();
  const i = at === undefined ? stCur.cols.length : at;
  stCur.cols.splice(i, 0, { n: '', t: 'text', w: ST_W });
  stCur.rows.forEach(r => r.splice(i, 0, ''));
  stShiftRefs('c', i, 1);
  stShiftMerges('c', i, 1); stShiftFmt('c', i, 1);
  stTouch(); stPaint();
};
function stInsRow(at, n) {
  stSnap();
  for (let k = 0; k < n; k++) stCur.rows.splice(at, 0, Array(stCur.cols.length).fill(''));
  stShiftRefs('r', at, n);
  stShiftMerges('r', at, n); stShiftFmt('r', at, n);
  stTouch(); stPaint();
}
function stDelRows(r1, r2) {
  stSnap();
  stCur.rows.splice(r1, r2 - r1 + 1);
  if (!stCur.rows.length) stCur.rows.push(Array(stCur.cols.length).fill(''));
  stShiftRefs('r', r2 + 1, -(r2 - r1 + 1));
  stShiftMerges('r', r2 + 1, -(r2 - r1 + 1)); stShiftFmt('r', r2 + 1, -(r2 - r1 + 1));
  stClampSel(); stTouch(); stPaint();
}
function stDelCols(c1, c2) {
  if (c2 - c1 + 1 >= stCur.cols.length) { toast('A table needs at least one column', 'warn'); return; }
  stSnap();
  stCur.cols.splice(c1, c2 - c1 + 1);
  stCur.rows.forEach(r => r.splice(c1, c2 - c1 + 1));
  stShiftRefs('c', c2 + 1, -(c2 - c1 + 1));
  stShiftMerges('c', c2 + 1, -(c2 - c1 + 1)); stShiftFmt('c', c2 + 1, -(c2 - c1 + 1));
  stClampSel(); stTouch(); stPaint();
}
/* Вставили/прибрали рядок чи стовпець — посилання у формулах їдуть
   слідом, як у звичайних таблицях. */
function stShiftRefs(kind, from, by) {
  const fix = ref => {
    const m = /^([A-Z]+)(\d+)$/.exec(ref);
    let c = stColIdx(m[1]), r = Number(m[2]) - 1;
    if (kind === 'r' && r >= from) r = Math.max(0, r + by);
    if (kind === 'c' && c >= from) c = Math.max(0, c + by);
    return stLetter(c) + (r + 1);
  };
  stCur.rows.forEach(row => row.forEach((v, i) => {
    if (typeof v === 'string' && v[0] === '=')
      row[i] = v.replace(/(?<![A-Za-z"])([A-Z]+\d+)(?![A-Za-z(])/g, (_, ref) => fix(ref));
  }));
}

function stMenu(x, y, items) {
  document.getElementById('st-menu')?.remove();
  const m = document.createElement('div');
  m.id = 'st-menu'; m.className = 'st-menu';
  m.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button data-i="${i}" class="${it.bad ? 'is-bad' : ''}">${stEsc(it.l)}</button>`).join('');
  document.body.appendChild(m);
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  const W = m.offsetWidth * z, H = m.offsetHeight * z;
  m.style.left = Math.min(x, innerWidth - W - 8) / z + 'px';
  m.style.top = Math.min(y, innerHeight - H - 8) / z + 'px';
  m.onclick = e => { const b = e.target.closest('button'); if (!b) return; m.remove(); items[+b.dataset.i].f(); };
  setTimeout(() => document.addEventListener('mousedown', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', off); } }), 0);
}
function stCellMenu(x, y) {
  const { r1, r2, c1, c2 } = stRange();
  const nr = r2 - r1 + 1, nc = c2 - c1 + 1;
  stMenu(x, y, [
    { l: 'Insert row above', f: () => stInsRow(r1, 1) },
    { l: 'Insert row below', f: () => stInsRow(r2 + 1, 1) },
    { l: 'Insert column left', f: () => stAddCol(c1) },
    { l: 'Insert column right', f: () => stAddCol(c2 + 1) },
    '-',
    ...(nr * nc > 1 && !(stHasMerge({ r1, r2, c1, c2 }) && (stCur.merges || []).some(m => m.r === r1 && m.c === c1 && m.rs === nr && m.cs === nc))
      ? [{ l: 'Merge cells', f: stMerge }] : []),
    ...(stHasMerge({ r1, r2, c1, c2 }) ? [{ l: 'Split merged cells', f: stUnmerge }] : []),
    { l: stRangeWrapped() ? 'Unwrap text' : 'Wrap text', f: stWrapToggle },
    { l: 'Fill colour…', f: () => stPalette('bg', null, x, y) },
    { l: 'Text colour…', f: () => stPalette('fg', null, x, y) },
    ...(stRangeHasFmt() ? [{ l: 'Clear formatting', f: stFmtClear }] : []),
    { l: 'Clear', f: stClear },
    { l: nr > 1 ? 'Delete ' + nr + ' rows' : 'Delete row', bad: true, f: () => stDelRows(r1, r2) },
    { l: nc > 1 ? 'Delete ' + nc + ' columns' : 'Delete column', bad: true, f: () => stDelCols(c1, c2) }]);
}
function stColMenu(c, btn) {
  const r = btn.getBoundingClientRect();
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  const col = stCur.cols[c];
  stMenu(r.left * z, r.bottom * z + 4, [
    { l: 'Rename…', f: () => stRenameCol(c) },
    ...ST_TYPES.map(t => ({ l: (col.t === t.k ? '● ' : '○ ') + t.l, f: () => { stSnap(); col.t = t.k; if (t.k === 'check') stCur.rows.forEach(row => { if (typeof row[c] === 'string' && row[c][0] !== '=') row[c] = /^(1|true|yes|x|✓|так)$/i.test(row[c].trim()); }); stTouch(); stPaint(); } })),
    '-',
    { l: 'Sort A → Z', f: () => stSort(c, 1) },
    { l: 'Sort Z → A', f: () => stSort(c, -1) },
    '-',
    { l: 'Insert column left', f: () => stAddCol(c) },
    { l: 'Insert column right', f: () => stAddCol(c + 1) },
    { l: 'Delete column', bad: true, f: () => stDelCols(c, c) }]);
}
async function stRenameCol(c) {
  const v = await ask({ title: 'Column ' + stLetter(c), body: 'Name of the column', ok: 'Save', input: { value: stCur.cols[c].n || '', placeholder: 'e.g. Spend' } });
  if (v === false) return;
  stSnap(); stCur.cols[c].n = String(v).trim(); stTouch(); stPaint();
}
/* Сортуємо за показаним значенням; порожні — вниз завжди. Формули з
   посиланнями на інші рядки після сортування дивляться туди ж, куди й
   раніше (за адресою) — як і в Excel. */
function stSort(c, dir) {
  if ((stCur.merges || []).some(m => m.rs > 1)) {
    toast('Split the merged cells that span several rows first — sorting would tear them apart', 'warn', 7000);
    return;
  }
  stSnap();
  const t = stCur.cols[c].t;
  const keyed = stCur.rows.map((row, r) => ({ row, v: stEval(r, c), r }));
  keyed.sort((a, b) => {
    const ea = a.v === '' || a.v == null, eb = b.v === '' || b.v == null;
    if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
    if (stNumeric(t) || t === 'check' || (typeof a.v === 'number' && typeof b.v === 'number')) return (stNum(a.v) - stNum(b.v)) * dir;
    return String(a.v).localeCompare(String(b.v), 'uk', { numeric: true }) * dir;
  });
  stCur.rows = keyed.map(k => k.row);
  const nf = {}, to = new Map(keyed.map((k, i) => [k.r, i]));
  for (const [key, f] of Object.entries(stCur.fmt || {})) { const [r0, c0] = key.split(':').map(Number); nf[to.get(r0) + ':' + c0] = f; }
  stCur.fmt = nf;
  stTouch(); stPaint();
}

function stResizeStart(e, c) {
  e.preventDefault();
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  const x0 = e.clientX, w0 = stCur.cols[c].w || ST_W;
  const th = document.querySelector(`#st-wrap th[data-c="${c}"]`);
  const mv = ev => { const w = Math.max(50, Math.round(w0 + (ev.clientX - x0) / z)); stCur.cols[c].w = w; if (th) { th.style.width = w + 'px'; th.style.minWidth = w + 'px'; } };
  const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); stTouch(); };
  document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
}

/* ─────────── ТАБЛИЦЯ ЦІЛКОМ ─────────── */
window.stRename = function (v) { stCur.name = String(v || '').trim() || 'Untitled'; stTouch(); stOptsRefresh(); };
window.stShare = function (on) { stCur.shared = !!on; stTouch(); stOptsRefresh(); toast(on ? 'Your team sees this table now' : 'Only you see this table now'); };
window.stDelete = async function () {
  if (!stCur) return;
  if (!await ask({ title: 'Delete the table?', danger: true, ok: 'Delete',
    body: '“' + stCur.name + '” and everything in it will be deleted' + (stCur.shared ? ' — for your team too' : '') + '.' })) return;
  const id = stCur.id;
  clearTimeout(stSaveT); stCur.__dirty = false;
  const { error } = await sb.from('crm_sheets').delete().eq('id', id);
  if (error) { toast('Not deleted: ' + error.message, 'error'); return; }
  stList = stList.filter(s => s.id !== id);
  stClose();
  if (typeof sheetsPick === 'function') sheetsPick('cre');
};
window.stCsv = function () {
  const q = v => /[",;\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  const head = stCur.cols.map((c, i) => q(c.n || stLetter(i))).join(',');
  const body = stCur.rows.map((row, r) => stCur.cols.map((c, i) => { const v = stEval(r, i); return q(v === '' ? '' : typeof v === 'number' ? v : v); }).join(','));
  const blob = new Blob(['﻿' + [head, ...body].join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (stCur.name || 'table').replace(/[\\/:*?"<>|]+/g, '_') + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
function stOptsRefresh() {
  const sel = document.getElementById('sh-select');
  if (!sel || !stCur) return;
  const keep = [...sel.options].filter(o => !o.value.startsWith('my:') && o.parentElement === sel).map(o => o.outerHTML).join('');
  sel.innerHTML = keep + stOpts(stCur.id);
  sel.value = 'my:' + stCur.id;
}

/* Відкритий CSV/XLSX → своя таблиця (кнопка в смузі файла). */
window.stFromRows = async function (name, head, body) {
  const nc = Math.max(head.length, ...body.map(r => r.length), 1);
  const cols = Array.from({ length: nc }, (_, i) => ({ n: String(head[i] ?? ''), t: 'text', w: ST_W }));
  /* Стовпці, де все — числа, одразу числові: інакше сума знизу не
     з'явиться, і доведеться клацати тип для кожного. */
  cols.forEach((c, i) => {
    const vals = body.map(r => r[i]).filter(v => v !== '' && v != null);
    if (vals.length && vals.every(v => Number.isFinite(stNum(v)))) c.t = vals.some(v => /\$/.test(String(v))) ? 'money' : 'num';
  });
  const rows = body.map(r => Array.from({ length: nc }, (_, i) => r[i] == null ? '' : String(r[i])));
  return stCreate({ name, cols, rows });
};

/* ═══════════ ПОСИЛАННЯ НА ТАБЛИЦЮ У ЗВІТАХ ═══════════

   «в звіти щоб можна було залишати типу посилання на таблиці,
   наприклад прописувати # і вибирати таблицю». Пишеш «#» у звіті —
   випадає список твоїх і командних таблиць, вибір вставляє «#[Назва]».
   У готовому звіті це чип, клік відкриває таблицю в Sheets.

   У тексті лежить назва, а не id: звіт правлять руками, і
   «#[Payments]» там читається, а uuid — ні. Тому перейменована
   таблиця посилання губить (чип стає блідим «not found»). */
window.stRefFind = function (name) {
  const n = String(name || '').trim().toLowerCase();
  return stList.find(s => String(s.name || '').trim().toLowerCase() === n) || null;
};
/* HTML чипа для parseReportBlocks. */
window.stRefChip = function (name, esc) {
  const t = stRefFind(name);
  const e = esc || stEsc;
  if (!t) return '<span class="rp-tbl is-off" contenteditable="false" title="No table with this name (renamed or not shared with you)">▦ ' + e(name) + '</span>';
  return '<span class="rp-tbl" contenteditable="false" onmousedown="event.preventDefault();event.stopPropagation()"'
    + ' onclick="event.stopPropagation();stGo(\'' + t.id + '\')" title="Open the table in Sheets">▦ ' + e(t.name) + '</span>';
};
window.stGo = async function (id) {
  location.hash = '#/sheets';
  await stLoadList();
  for (let i = 0; i < 20 && document.getElementById('sheets-panel')?.classList.contains('hidden'); i++) await new Promise(r => setTimeout(r, 50));
  if (typeof sheetsPick === 'function') sheetsPick('my:' + id);
};

/* Список таблиць потрібен звітам ще до того, як хтось відкрив Sheets:
   тягнемо його після входу й перемальовуємо звіти, щоб чипи ожили. */
(function stRefBoot() {
  let tries = 0;
  const go = async () => {
    tries++;
    try {
      const { data } = await sb.auth.getSession();
      if (!data || !data.session) { if (tries < 30) setTimeout(go, 4000); return; }
      await stLoadList(true);
      if (stList.length && typeof renderReports === 'function') { try { renderReports(); } catch (e) {} }
    } catch (e) { if (tries < 30) setTimeout(go, 4000); }
  };
  setTimeout(go, 2500);
})();

/* ─── підказка після «#» ─── */
let stAc = null;   // {el, start, items, i}
function stAcTarget(el) {
  return el && (el.id === 'new-report-input'
    || (el.isContentEditable && el.closest && el.closest('#report-list-container')));
}
/* Текст перед кареткою — і для textarea, і для contenteditable. */
function stAcBefore(el) {
  if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return el.value.slice(0, el.selectionStart);
  const s = getSelection(); if (!s.rangeCount) return '';
  const r = s.getRangeAt(0).cloneRange(); r.selectNodeContents(el); r.setEnd(s.anchorNode, s.anchorOffset);
  return r.toString();
}
function stAcQuery(el) {
  const before = stAcBefore(el);
  const m = /(?:^|[\s(])#([^\s#\[\]][^#\[\]\n]{0,40})?$/.exec(before);
  if (!m) return null;
  return m[1] || '';
}
function stAcClose() { document.getElementById('st-ac')?.remove(); stAc = null; }
function stAcPaint() {
  if (!stAc) return;
  let box = document.getElementById('st-ac');
  if (!box) { box = document.createElement('div'); box.id = 'st-ac'; box.className = 'st-menu st-ac'; document.body.appendChild(box); }
  box.innerHTML = '<div class="st-ac-h">Link a table</div>' + (stAc.items.length
    ? stAc.items.map((t, i) => `<button data-i="${i}" class="${i === stAc.i ? 'is-on' : ''}">▦ ${stEsc(t.name)}${t.created_by && t.created_by !== stMe ? ' <i>team</i>' : ''}</button>`).join('')
    : '<div class="st-ac-e">No tables' + (stList.length ? ' with this name' : ' yet — create one in Sheets') + '</div>');
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  const r = stAc.el.getBoundingClientRect();
  box.style.left = (r.left * z) / z + 'px';
  box.style.top = Math.min(r.bottom * z + 4, innerHeight - 240) / z + 'px';
  box.onmousedown = e => { e.preventDefault(); const b = e.target.closest('button'); if (b) stAcPick(+b.dataset.i); };
}
function stAcPick(i) {
  const t = stAc && stAc.items[i]; if (!t) return stAcClose();
  const el = stAc.el, q = stAcQuery(el) ?? '';
  const ins = '#[' + t.name + '] ';
  if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
    const end = el.selectionStart, start = end - q.length - 1;
    el.value = el.value.slice(0, start) + ins + el.value.slice(end);
    const p = start + ins.length; el.setSelectionRange(p, p);
  } else {
    const s = getSelection(); const node = s.anchorNode, off = s.anchorOffset;
    if (node && node.nodeType === 3 && off >= q.length + 1) {
      const r = document.createRange(); r.setStart(node, off - q.length - 1); r.setEnd(node, off);
      r.deleteContents(); const tn = document.createTextNode(ins); r.insertNode(tn);
      s.removeAllRanges(); const after = document.createRange(); after.setStartAfter(tn); after.collapse(true); s.addRange(after);
    } else document.execCommand('insertText', false, ins.slice(q.length + 1));
  }
  stAcClose();
  el.focus();
}
document.addEventListener('input', e => {
  const el = e.target;
  if (!stAcTarget(el)) { if (stAc) stAcClose(); return; }
  const q = stAcQuery(el);
  if (q === null) return stAcClose();
  if (!stLoaded) stLoadList().then(() => { if (stAc) { stAc.items = stAcItems(stAc.q); stAcPaint(); } });
  stAc = { el, q, items: stAcItems(q), i: 0 };
  stAcPaint();
}, true);
function stAcItems(q) {
  const n = String(q || '').toLowerCase();
  return stList.filter(t => !n || String(t.name).toLowerCase().includes(n)).slice(0, 8);
}
document.addEventListener('keydown', e => {
  if (!stAc || e.target !== stAc.el) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); e.stopPropagation();
    const n = stAc.items.length; if (!n) return;
    stAc.i = (stAc.i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; stAcPaint();
  } else if ((e.key === 'Enter' || e.key === 'Tab') && stAc.items.length) {
    e.preventDefault(); e.stopPropagation(); stAcPick(stAc.i);
  } else if (e.key === 'Escape') { e.preventDefault(); stAcClose(); }
}, true);
document.addEventListener('focusout', e => { if (stAc && e.target === stAc.el) setTimeout(stAcClose, 120); }, true);
