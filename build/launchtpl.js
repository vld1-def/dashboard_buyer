/* ══════════════════════════════════════════════════════════════════
   ШАБЛОНИ ЗАПУСКІВ.

   «Зберігаєш набір (гео, бюджет, креативи, апка, домен) під назвою і
   запускаєш його в новий кабінет одним кліком. … ми пробували, але
   щось нічого не вийшло».

   Як це тепер:
     1. На рядку кампанії у FB LIVE — «☆ Template». CRM бере в Facebook
        ЗНІМОК кампанії (адсети, таргетинг, піксель/апка, креативи) і
        кладе його в базу. Шаблон живе далі сам — навіть коли кабінет-
        зразок забанили.
     2. Кнопка «Templates» у FB LIVE — список шаблонів. «Launch» — вибрав
        кабінети, за потреби поміняв назву, бюджет на день і гео.
     3. «Check» — для кожного кабінета видно, що він бачить із
        потрібного: Сторінку поста, піксель, апку, валюту. Саме на цьому
        копії й ламались раніше — тепер це видно ДО запуску, і зрозуміло,
        що зробити. Піксель, якого кабінет не бачить, замінюється його
        власним; аудиторії старого кабінета прибираються.
     4. «Launch paused» — кампанія створюється в кожному кабінеті, ЗАВЖДИ
        на паузі. Вмикаєш сам.
   ══════════════════════════════════════════════════════════════════ */

const ltEsc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ltNum = v => String(v == null ? '' : v).replace(/\D/g, '');
let ltRows = [], ltCols = true, ltCur = null, ltRes = {}, ltBusy = false;

async function ltFn(body) {
  const { data: s } = await sb.auth.getSession();
  const res = await fetch(SUPABASE_URL + '/functions/v1/fb-launch', {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + (s?.session?.access_token || '') },
    // Ключ Drive — для креативів із бібліотеки Google Drive; ніде не зберігається.
    body: JSON.stringify(Object.assign({}, body, typeof _driveKey === 'function' && (body.spec || {}).ads ? { drive_key: _driveKey() } : {}))
  });
  const j = await res.json().catch(() => ({}));
  if (res.status === 404 && !j.error) throw new Error('the launch function is not deployed — deploy fb-launch');
  return { ok: res.ok && j.ok, status: res.status, j };
}

/* ── опис шаблону з самого знімка ── */
function ltSummary(spec) {
  const c = spec.campaign || {}, sets = spec.adsets || [], ads = spec.ads || [];
  const cur = spec.currency || '';
  const money = cents => {
    const v = Number(cents) / 100;
    if (!(v > 0)) return '';
    const sign = { USD: '$', EUR: '€', GBP: '£' }[cur];
    return sign ? sign + (v % 1 ? v.toFixed(2) : v) : v + ' ' + cur;
  };
  const cbo = Number(c.daily_budget) > 0;
  const budget = cbo ? money(c.daily_budget)
    : money(sets.reduce((a, s) => a + (Number(s.daily_budget) || 0), 0));
  const countries = [...new Set(sets.flatMap(s => (s.targeting && s.targeting.geo_locations && s.targeting.geo_locations.countries) || []))];
  const pixel = sets.some(s => s.promoted_object && s.promoted_object.pixel_id);
  const app = sets.some(s => s.promoted_object && s.promoted_object.application_id);
  const goal = String(c.objective || '').replace(/^OUTCOME_/, '').toLowerCase();
  return { sets: sets.length, ads: ads.length, budget, budgetVal: cbo ? Number(c.daily_budget) / 100
    : (sets.length ? sets.reduce((a, s) => a + (Number(s.daily_budget) || 0), 0) / 100 / sets.length : 0),
    cbo, countries, pixel, app, goal, cur };
}

function ltFlag(geo) {
  const g = String(geo || '').toLowerCase();
  return /^[a-z]{2}$/.test(g) && typeof tdFlag === 'function' ? tdFlag(g) : '';
}

/* ── 1. зберегти кампанію як шаблон ── */
window.ltSave = async function (campaignId, nameEnc) {
  const src = typeof cdAcc !== 'undefined' ? cdAcc : '';
  const name = decodeURIComponent(nameEnc || '');
  if (!src || !campaignId) return;
  const guess = (String(name).split(/[_\s-]+/).find(x => /^[A-Z]{2}$/.test(x)) || '');
  const v = await ask({ title: 'Save as template', ok: 'Save template',
    body: '“' + name + '”\n\nCRM takes a snapshot of this campaign — ad sets, targeting, pixel or app, creatives — '
      + 'and keeps it. You can launch it into any cabinet later, even if this one gets banned.',
    fields: [{ key: 'name', label: 'Template name', need: true, full: true, value: name },
             { key: 'geo', label: 'Geo (2 letters)', value: guess },
             { key: 'note', label: 'Note', value: '' }] });
  if (!v) return;
  const step = toastStep();
  step.say('Taking a snapshot from Facebook…');
  try {
    const r = await ltFn({ source_account: src, campaign_id: String(campaignId), snapshot: true });
    if (!r.ok) throw new Error(r.j.error || 'HTTP ' + r.status);
    const row = { team_name: currentTeam, name: String(v.name || name).trim().slice(0, 120),
      geo: String(v.geo || '').toUpperCase().trim().slice(0, 2) || null, note: String(v.note || '').trim() || null,
      source_account: ltNum(src), source_campaign: String(campaignId), spec: r.j.spec };
    if (window.myUid) row.created_by = window.myUid;
    const { error } = await sb.from('launch_templates').insert([row]);
    if (error) throw new Error(/launch_templates/.test(error.message) ? 'templates are not set up — run LAUNCH_TEMPLATES.sql' : error.message);
    const s = ltSummary(r.j.spec);
    step.done('Template saved: ' + row.name + ' · ' + s.sets + ' ad set(s), ' + s.ads + ' ad(s). Open it from Templates.', 'ok');
  } catch (e) {
    step.done('Template not saved: ' + e.message, 'error');
  }
};

/* ── 2. список ── */
async function ltLoad() {
  const { data, error } = await sb.from('launch_templates')
    .select('id,name,geo,note,source_account,source_campaign,spec,uses,last_used_at,created_at')
    .eq('team_name', currentTeam).order('created_at', { ascending: false }).limit(200);
  ltCols = !error;
  ltRows = error ? [] : (data || []);
  return error;
}

function ltBox() {
  let el = document.getElementById('lt-modal');
  if (!el) {
    el = document.createElement('div');
    el.id = 'lt-modal';
    el.className = 'lt-modal hidden';
    el.innerHTML = '<div class="lt-back" onclick="ltClose()"></div><div class="lt-card" role="dialog" aria-label="Launch templates"></div>';
    document.body.appendChild(el);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.classList.contains('hidden') && !ltBusy) ltClose(); });
  }
  return el;
}
/* ЧЕРНЕТКА ЗАПУСКУ: «коли закриваю вікно, щоб не витиралось все, а
   зберігалось там, де я зупинився». Закрив — стан (кабінети, апки, назви,
   правки оголошень, вибраний вузол, результати) лишається; знову відкрив
   «Templates» чи цей шаблон — повертаєшся туди ж. Переживає й
   перезавантаження сторінки (браузер, по команді). «Start over» — з нуля. */
const ltDrafts = {};
const LT_DRAFT = () => 'lt-draft:' + String(typeof currentTeam !== 'undefined' ? currentTeam : '');
const ltSer = v => JSON.stringify(v, (k, x) => x instanceof Set ? { __set: [...x] } : (k === 'r' ? undefined : x));
const ltDeser = t => JSON.parse(t, (k, x) => x && typeof x === 'object' && Array.isArray(x.__set) ? new Set(x.__set) : x);
let ltAtList = true;
function ltDraftSave() {
  if (!ltCur || !ltCur.r || ltBusy) return;
  const d = { id: ltCur.r.id, cur: ltSer(ltCur), res: ltSer(ltRes || {}) };
  ltDrafts[d.id] = d;
  try { localStorage.setItem(LT_DRAFT(), JSON.stringify({ ...d, list: ltAtList })); } catch (e) { /* немає місця — лишається в пам'яті */ }
}
function ltDraftGet(id) {
  if (ltDrafts[id]) return ltDrafts[id];
  try { const d = JSON.parse(localStorage.getItem(LT_DRAFT()) || 'null'); return d && d.id === id ? d : null; } catch (e) { return null; }
}
function ltDraftLoad(id) {
  const r = ltRows.find(x => x.id === id), d = ltDraftGet(id);
  if (!r || !d) return false;
  try { ltCur = ltDeser(d.cur); ltRes = ltDeser(d.res) || {}; } catch (e) { return false; }
  ltCur.r = r;
  Object.values(ltRes).forEach(x => { if (x && x.busy) delete x.busy; (x && x.runs || []).forEach(q => { if (q.busy) { q.busy = false; q.ok = false; q.error = 'stopped — the window was closed'; } }); });
  ltAtList = false;
  if (ltCur.view === 'preview') ltPaintPreview(); else ltPaintLaunch();
  return true;
}
window.ltStartOver = async function () {
  if (!ltCur || !ltCur.r) return;
  if (!await ask({ title: 'Start over?', danger: true, ok: 'Start over', body: 'Picked cabinets, apps, names and ad changes of this launch are dropped.' })) return;
  const id = ltCur.r.id;
  delete ltDrafts[id];
  try { localStorage.removeItem(LT_DRAFT()); } catch (e) {}
  ltOpen(id, true);
};
window.addEventListener('beforeunload', () => { try { if (document.getElementById('lt-modal')) ltDraftSave(); } catch (e) {} });
window.ltClose = function () { ltDraftSave(); const el = document.getElementById('lt-modal'); if (el) el.classList.add('hidden'); };

window.ltPanel = async function () {
  const el = ltBox();
  el.classList.remove('hidden');
  ltCur = null;
  el.querySelector('.lt-card').innerHTML = '<div class="lt-empty">Loading templates…</div>';
  const err = await ltLoad();
  /* Там, де зупинився: останній відкритий шаблон, якщо вікно закрили не
     зі списку. */
  let last = null;
  try { last = JSON.parse(localStorage.getItem(LT_DRAFT()) || 'null'); } catch (e) {}
  if (!err && last && !last.list && ltDraftLoad(last.id)) return;
  ltPaintList(err);
};

function ltPaintList(err) {
  if (ltCur && ltCur.r) { ltAtList = true; ltDraftSave(); }
  ltAtList = true;
  const card = ltBox().querySelector('.lt-card');
  card.classList.remove('is-wide');
  const head = `<div class="lt-head"><div><h3>Launch templates</h3>
      <p>Saved campaigns you can launch into any cabinet.</p></div>
      <button type="button" class="lt-btn is-ghost" onclick="ltHistory()" title="Every autolaunch: when, which template, geo, into which cabinet, how it went">History</button>
      <button type="button" class="lt-x" onclick="ltClose()" title="Close (Esc)">×</button></div>`;
  if (err) {
    card.innerHTML = head + `<div class="lt-empty">${/launch_templates/.test(err.message || '')
      ? 'Templates are not set up yet — run <b>LAUNCH_TEMPLATES.sql</b> in Supabase.' : ltEsc(err.message)}</div>`;
    return;
  }
  if (!ltRows.length) {
    card.innerHTML = head + `<div class="lt-empty lt-howto">
      <div class="lt-howto-n">1</div><div>Open a cabinet in FB LIVE and press <b>☆ Template</b> on a campaign row.</div>
      <div class="lt-howto-n">2</div><div>Come back here and press <b>Launch</b> — pick cabinets, check what they can see, launch paused.</div></div>`;
    return;
  }
  card.innerHTML = head + `<div class="lt-list">${ltRows.map(r => {
    const s = ltSummary(r.spec || {});
    const when = r.last_used_at ? 'last launched ' + new Date(r.last_used_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
      : 'saved ' + new Date(r.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return `<div class="lt-item">
      <div class="lt-item-geo">${ltFlag(r.geo)}<span>${ltEsc(r.geo || '—')}</span></div>
      <div class="lt-item-main">
        <div class="lt-item-name">${ltEsc(r.name)}</div>
        <div class="lt-item-meta">
          <span>${s.sets} ad set${s.sets === 1 ? '' : 's'} · ${s.ads} ad${s.ads === 1 ? '' : 's'}</span>
          ${s.budget ? `<span>${ltEsc(s.budget)}/day${s.cbo ? ' (campaign)' : ''}</span>` : ''}
          ${s.countries.length ? `<span>${ltEsc(s.countries.join(', '))}</span>` : ''}
          ${s.goal ? `<span>${ltEsc(s.goal)}</span>` : ''}
          ${s.app ? '<span>app</span>' : s.pixel ? '<span>pixel</span>' : ''}
        </div>
        <div class="lt-item-sub">${ltEsc(when)}${r.uses ? ' · launched ' + r.uses + '×' : ''}${r.note ? ' · ' + ltEsc(r.note) : ''}</div>
      </div>
      <div class="lt-item-act">
        <button type="button" class="lt-btn is-go" onclick="ltOpen(${Number(r.id)})">Launch</button>
        <button type="button" class="lt-btn is-ghost" onclick="ltEdit(${Number(r.id)})" title="Edit what gets copied">Edit</button>
        <button type="button" class="lt-btn is-ghost is-del" onclick="ltDelete(${Number(r.id)})" title="Delete template">×</button>
      </div></div>`;
  }).join('')}</div>`;
}

window.ltRename = async function (id) {
  const r = ltRows.find(x => x.id === id); if (!r) return;
  const v = await ask({ title: 'Template', ok: 'Save', fields: [
    { key: 'name', label: 'Name', need: true, full: true, value: r.name },
    { key: 'geo', label: 'Geo', value: r.geo || '' }, { key: 'note', label: 'Note', value: r.note || '' }] });
  if (!v) return;
  const patch = { name: String(v.name).trim(), geo: String(v.geo || '').toUpperCase().trim().slice(0, 2) || null, note: String(v.note || '').trim() || null };
  const { error } = await sb.from('launch_templates').update(patch).eq('id', id);
  if (error) { toast('Not saved: ' + error.message, 'error'); return; }
  Object.assign(r, patch); ltPaintList();
};
window.ltDelete = async function (id) {
  const r = ltRows.find(x => x.id === id); if (!r) return;
  if (!await ask({ title: 'Delete template?', danger: true, ok: 'Delete', body: '“' + r.name + '” — campaigns launched from it stay as they are.' })) return;
  const { error } = await sb.from('launch_templates').delete().eq('id', id);
  if (error) { toast('Not deleted: ' + error.message, 'error'); return; }
  ltRows = ltRows.filter(x => x.id !== id); ltPaintList();
};

/* ── 3. запуск: кабінети, перевірка, запуск ── */
/* Часовий пояс кабінета коротко: «Bishkek +6». */
function ltTz(tz) {
  if (!tz) return '';
  let off = '';
  try { off = (new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(new Date())
    .find(p => p.type === 'timeZoneName') || {}).value || ''; } catch (e) {}
  return String(tz).split('/').pop().replace(/_/g, ' ') + (off ? ' ' + (off.replace(/^GMT/, '') || '±0') : '');
}
function ltTargets() {
  const all = (typeof cabAll !== 'undefined' && Array.isArray(cabAll)) ? cabAll : [];
  return all.filter(c => c && c.fb && (typeof CAB_LIVE !== 'function' || CAB_LIVE(c)))
    .map(c => ({ id: ltNum(c.id), name: (c.row && (c.row.profile || c.row.provider_name)) || c.fb.name || '',
                 fbName: c.fb.name || '', cur: c.fb.currency || '', state: c.state || '', tz: c.fb.timezone_name || '' }))
    .filter(t => t.id);
}

window.ltOpen = function (id, fresh) {
  const r = ltRows.find(x => x.id === id); if (!r) return;
  if (!fresh && ltDraftLoad(id)) return;
  ltAtList = false;
  const s = ltSummary(r.spec || {});
  /* «я налаштував назву кампанії, а в превʼю підтягується назва
     шаблону». Назва кампанії — з шаблону (Campaign name), а не його ім'я. */
  ltCur = { r, s, picked: new Set(), q: '', name: String(((r.spec || {}).campaign || {}).name || '').trim() || r.name, budget: s.budgetVal ? String(Math.round(s.budgetVal * 100) / 100) : '',
            countries: s.countries.join(', '), camps: 1, adCopies: 1, pagesOf: {}, pageFor: {}, appsOf: {}, appFor: {}, pixelsOf: {}, pixelFor: {}, names: {},
            spec: JSON.parse(JSON.stringify(r.spec || {})), off: new Set() };
  ltRes = {};
  ltPaintLaunch();
};

function ltPaintLaunch() {
  ltCur.view = 'launch'; ltAtList = false;
  const card = ltBox().querySelector('.lt-card');
  /* «коли вибираю каб, мене постійно вгору перекидає»: перемальовка
     скидала прокрутку списку кабінетів — запамʼятовуємо й повертаємо. */
  const keep = { list: (card.querySelector('.lt-cabs') || {}).scrollTop || 0, card: card.scrollTop || 0 };
  requestAnimationFrame(() => { const l = card.querySelector('.lt-cabs'); if (l) l.scrollTop = keep.list; card.scrollTop = keep.card; });
  card.classList.remove('is-wide');
  const { r, s } = ltCur;
  const targets = ltTargets();
  const q = ltCur.q.toLowerCase();
  const shown = targets.filter(t => !q || (t.id + ' ' + t.name + ' ' + t.fbName).toLowerCase().includes(q));
  const curWarn = t => s.cur && t.cur && t.cur !== s.cur;
  const res = id => ltRes[id];
  const badge = id => {
    const x = res(id);
    if (!x) return '';
    if (x.busy) return '<span class="lt-st is-busy">checking…</span>';
    if (x.done) return `<span class="lt-st ${x.done.ok ? 'is-ok' : 'is-fail'}">${x.done.ok ? (x.done.complete ? 'launched' : 'launched, partly') : 'not launched'}</span>`;
    if (x.err) return '<span class="lt-st is-fail">error</span>';
    const f = (x.checks || []).filter(c => c.level === 'fail').length, w = (x.checks || []).filter(c => c.level === 'warn').length;
    return `<span class="lt-st ${f ? 'is-fail' : w ? 'is-warn' : 'is-ok'}">${f ? f + ' problem' + (f > 1 ? 's' : '') : w ? 'ready, ' + w + ' note' + (w > 1 ? 's' : '') : 'ready'}</span>`;
  };
  const detail = id => {
    const x = res(id);
    if (!x || x.busy) return '';
    const icon = { ok: '✓', warn: '!', fail: '✕', unknown: '?' };
    const rows = [];
    if (x.err) rows.push(`<li class="is-fail"><i>✕</i>${ltEsc(x.err)}</li>`);
    (x.checks || []).forEach(c => rows.push(`<li class="is-${c.level}"><i>${icon[c.level] || '·'}</i>${ltEsc(c.text)}</li>`));
    if (x.done) {
      const d = x.done;
      (d.warnings || []).filter(w => /placeholder|no page|already in this cabinet|dynamic creative/.test(w)).forEach(w => rows.push(`<li class="is-warn"><i>!</i>${ltEsc(w)}</li>`));
      rows.push(d.ok ? `<li class="is-ok"><i>✓</i>Campaign created paused: ${d.adsets.made}/${d.adsets.of} ad sets${d.ads.of ? ', ' + d.ads.made + '/' + d.ads.of + ' ads' : ', no ads'}</li>`
        : `<li class="is-fail"><i>✕</i>${ltEsc(d.error || 'not launched')}</li>`);
      (d.problems || []).forEach(p => rows.push(`<li class="is-warn"><i>!</i>${ltEsc(p)}</li>`));
    }
    return rows.length ? `<ul class="lt-checks">${rows.join('')}</ul>` : '';
  };
  const picked = [...ltCur.picked];
  const checked = picked.filter(id => ltRes[id] && ltRes[id].checks && !ltRes[id].done);
  const blocked = picked.filter(id => ltRes[id] && (ltRes[id].checks || []).some(c => c.level === 'fail'));
  card.innerHTML = `<div class="lt-head"><div>
      <button type="button" class="lt-back-btn" onclick="ltPaintList()" ${ltBusy ? 'disabled' : ''}>← Templates</button>
      <h3>${ltFlag(r.geo)} ${ltEsc(r.name)}</h3>
      <p>${s.sets} ad set${s.sets === 1 ? '' : 's'} · ${s.ads} ad${s.ads === 1 ? '' : 's'}${s.budget ? ' · ' + ltEsc(s.budget) + '/day' : ''}${s.cur ? ' · ' + ltEsc(s.cur) : ''} · the <b>campaign</b> is created paused, ad sets and ads on</p></div>
      <div class="lt-head-r">
        <button type="button" class="lt-x" onclick="ltClose()" title="Close (Esc)" ${ltBusy ? 'disabled' : ''}>×</button>
        <button type="button" class="lt-md-btn" onclick="ltStartOver()" ${ltBusy ? 'disabled' : ''} title="Drop this launch’s settings and start from the template">Start over</button>
        <input class="lt-search" placeholder="Search cabinet…" value="${ltEsc(ltCur.q)}" oninput="ltCur.q=this.value;ltPaintLaunch();document.querySelector('.lt-search').focus();document.querySelector('.lt-search').setSelectionRange(this.value.length,this.value.length)">
      </div></div>
    <div class="lt-form">
      <label><span>Campaign name</span><input id="lt-f-name" value="${ltEsc(ltCur.name)}" oninput="ltCur.name=this.value"></label>
      <label title="Daily budget${s.cbo ? ' of the campaign' : ' of each ad set'}"><span>Budget / day</span><input id="lt-f-budget" inputmode="decimal" value="${ltEsc(ltCur.budget)}" oninput="ltCur.budget=this.value" placeholder="as in template"></label>
      <label><span>Countries</span><input id="lt-f-geo" value="${ltEsc(ltCur.countries)}" oninput="ltCur.countries=this.value" placeholder="as in template"></label>
      <label class="lt-f-start"><span>Start (your time)</span><button type="button" id="lt-f-start" class="lt-dt-btn${ltCur.start ? ' is-set' : ''}"
        onclick="ltDtpOpen(this)" ${ltBusy ? 'disabled' : ''}
        title="When the ad sets may start. Empty — as soon as you switch them on. Set it here: after publishing Facebook does not let you change it">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>
        <span>${ltEsc(ltDtLabel(ltCur.start))}</span></button></label>
    </div>
    <div class="lt-form lt-form2">
      <label title="How many copies of the campaign go into each cabinet — names are numbered, you can edit them in the preview"><span>Campaigns per cabinet</span>
        <input type="number" min="1" max="20" value="${ltCur.camps}" oninput="ltCur.camps=Math.max(1,Math.min(20,Math.round(+this.value||1)))"></label>
    </div>
    <div class="lt-pick-h"><span>Cabinets · ${picked.length} picked</span></div>
    <div class="lt-cabs lt-cabs-cards">${shown.length ? shown.map(t => `
      <div class="lt-cab lt-cabc${ltCur.picked.has(t.id) ? ' is-on' : ''}${curWarn(t) ? ' is-cur' : ''}">
        <label class="lt-cab-row"><input type="checkbox" ${ltCur.picked.has(t.id) ? 'checked' : ''} ${ltBusy ? 'disabled' : ''} onchange="ltPick('${t.id}', this.checked)">
          <span class="lt-cabc-tick" aria-hidden="true"></span>
          <span class="lt-cabc-main">
            <span class="lt-cab-name">${ltEsc(t.name || t.fbName || t.id)}</span>
            <span class="lt-cab-id">${ltEsc(t.id)}</span>
            <span class="lt-cabc-meta">${t.cur ? `<i>${ltEsc(t.cur)}</i>` : ''}${t.state ? `<i class="is-${ltEsc(t.state)}">${ltEsc(t.state)}</i>` : ''}${t.tz ? `<i class="is-tz" title="Cabinet timezone: ${ltEsc(t.tz)}">${ltEsc(ltTz(t.tz))}</i>` : '<i class="is-notz" title="Facebook has not sent this cabinet a timezone — press Sync now">no timezone</i>'}</span>
          </span>
          ${curWarn(t) ? '<span class="lt-st is-fail" title="Budgets are numbers in the cabinet’s currency">other currency</span>' : badge(t.id)}</label>
        ${ltCur.picked.has(t.id) ? detail(t.id) : ''}
      </div>`).join('') : '<div class="lt-empty">No live cabinets match.</div>'}</div>
    <div class="lt-foot">
      <span>${blocked.length ? blocked.length + ' cabinet(s) will be skipped' : checked.length ? 'Checked — ready to launch' : 'Check shows what each cabinet will get — or launch right away'}</span>
      <button type="button" class="lt-btn is-ghost" onclick="ltCheck()" ${!picked.length || ltBusy ? 'disabled' : ''}>Check</button>
      <button type="button" class="lt-btn is-go" onclick="ltPreview()" ${!picked.length || ltBusy ? 'disabled' : ''}>Preview →</button>
    </div>`;
  const l2 = card.querySelector('.lt-cabs'); if (l2) l2.scrollTop = keep.list;
  card.scrollTop = keep.card;
}

window.ltPick = function (id, on) {
  if (on) ltCur.picked.add(id); else ltCur.picked.delete(id);
  ltPaintLaunch();
};

function ltOverrides() {
  const b = Number(String(ltCur.budget || '').replace(',', '.'));
  const countries = String(ltCur.countries || '').split(/[\s,;]+/).map(x => x.toUpperCase()).filter(x => /^[A-Z]{2}$/.test(x));
  const s = ltCur.s;
  const o = {};
  if (b > 0 && Math.abs(b - s.budgetVal) > 0.004) o.daily_budget = b;
  if (countries.length && countries.join(',') !== s.countries.join(',')) o.countries = countries;
  /* «Schedule, Start date — бо міняти не можу, кампанія опублікована».
     Час із поля — у поясі браузера; у Facebook іде точна мить (ISO). */
  if (ltCur.start) { const t = new Date(ltCur.start); if (!isNaN(t)) o.start_time = t.toISOString(); }
  return o;
}

/* Попередження запуску, які треба бачити, а не шукати в підказці:
   мови не пішли, Instagram вимкнено, заготовка замість креатива. */
const ltLoud = ws => (ws || []).filter(w => /WITHOUT languages|YOUR creative was refused|Instagram placements|placeholder|existing (post|creative)/.test(String(w)));

window.ltCheck = async function () {
  if (ltBusy) return;
  ltBusy = true;
  const ids = [...ltCur.picked];
  ids.forEach(id => { ltRes[id] = { busy: true }; });
  ltPaintLaunch();
  await Promise.all(ids.map(async id => {
    try {
      const r = await ltFn({ spec: ltLaunchSpec(), target_account: id, check: true, page_id: ltCur.pageFor[id] || '',
                             app_id: (ltCur.appFor || {})[id] || '', pixel_id: (ltCur.pixelFor || {})[id] || '',
                             app_store_url: (ltCur.appStoreFor || {})[id] || '', app_name: (ltCur.appNameFor || {})[id] || '' });
      ltRes[id] = r.ok ? { checks: r.j.checks || [] } : { err: r.j.error || 'HTTP ' + r.status, checks: r.j.checks || [] };
      if (r.ok) {
        if (Array.isArray(r.j.pages)) ltCur.pagesOf[id] = r.j.pages;
        else if (!ltCur.pagesOf[id]) ltCur.pagesOf[id] = [];
        if (!ltCur.pageFor[id] && r.j.page) ltCur.pageFor[id] = r.j.page;
        /* Апки й пікселі, які бачить кабінет, — щоб вибрати при запуску. */
        ltCur.appsOf = ltCur.appsOf || {}; ltCur.appFor = ltCur.appFor || {};
        ltCur.pixelsOf = ltCur.pixelsOf || {}; ltCur.pixelFor = ltCur.pixelFor || {};
        ltCur.appsOf[id] = Array.isArray(r.j.apps) ? r.j.apps : [];
        ltCur.appsErr = ltCur.appsErr || {}; ltCur.appsErr[id] = r.j.apps_err || '';
        ltCur.hasApp = !!r.j.has_app;
        ltCur.eventFor = ltCur.eventFor || {};
        if (!ltCur.eventFor[id] && r.j.event) ltCur.eventFor[id] = r.j.event;
        if (!ltCur.appFor[id] && r.j.app) ltCur.appFor[id] = r.j.app;
        ltCur.pixelsOf[id] = Array.isArray(r.j.pixels) ? r.j.pixels : [];
        if (!ltCur.pixelFor[id] && r.j.pixel) ltCur.pixelFor[id] = r.j.pixel;
        ltCur.pagesErr = ltCur.pagesErr || {};
        ltCur.pagesErr[id] = r.j.pages_err || '';
      }
    } catch (e) { ltRes[id] = { err: e.message }; }
  }));
  ltBusy = false;
  ltPaintLaunch();
};

/* ── ПЕРЕГЛЯД ПЕРЕД ЗАПУСКОМ ──
   «коли нажимаю запуск, щоб спочатку прев'ю було з налаштуваннями і з
   можливістю редагувати, вибирати page, … скільки дублікатів кампанії
   робити (з можливістю редагування назви)». Тут видно кожен кабінет:
   Сторінку (вибір), назви ВСІХ кампаній, що підуть у нього (правляться),
   і що саме створиться. Запуск — лише звідси. */
function ltNumbered(base, count) {
  base = String(base || '').trim() || 'Campaign';
  if (count <= 1) return [base];
  const m = base.match(/^(.*?)(\d+)$/);
  const out = [];
  for (let k = 0; k < count; k++) {
    if (m) out.push(m[1] + String(Number(m[2]) + k).padStart(m[2].length, '0'));
    else out.push(base + ' ' + String(k + 1).padStart(3, '0'));
  }
  return out;
}
function ltLaunchable() {
  const s = ltCur.s;
  return [...ltCur.picked].filter(id => {
    const t = ltTargets().find(x => x.id === id);
    if (t && s.cur && t.cur && t.cur !== s.cur) return false;
    return !((ltRes[id] && ltRes[id].checks) || []).some(c => c.level === 'fail');
  });
}

/* Що піде в запуск: робоча копія мінус вимкнене галочками в перегляді. */
function ltLaunchSpec(id) {
  const sp = JSON.parse(JSON.stringify(ltCur.spec || ltCur.r.spec || {}));
  /* «вибираю кабінет і редагую креатив — зберігається всюди»: кабінет
     може мати СВОЇ оголошення (ltCur.specFor[id]) — тоді в запуск іде їх
     копія зі своїми вимкненими. */
  const own = id && ltOwnReal(id);
  if (own) { sp.ads = JSON.parse(JSON.stringify(own.ads)).filter((d, i) => !own.off.has('a' + i)); return sp; }
  sp.ads = (sp.ads || []).filter((d, i) => !ltCur.off.has('a' + i));
  return sp;
}
/* «краще я вибиратиму кабінет і так редагувати»: вибрав кабінет — правиш
   його копію оголошень одразу, без кнопок. Копія, в якій нічого не
   змінили, нічого не важить: кабінет і далі бере спільні оголошення (і
   свіжі спільні правки), а копія оновлюється при наступному виборі. */
const ltOwn = id => (id && ltCur && ltCur.specFor && ltCur.specFor[id]) || null;
const ltSnap = o => JSON.stringify(o.ads) + '|' + [...o.off].sort().join();
const ltOwnReal = id => { const o = ltOwn(id); return o && ltSnap(o) !== o.snap ? o : null; };
function ltOwnEnsure(id) {
  const o = ltOwn(id);
  if (o && ltSnap(o) !== o.snap) return o;
  ltCur.specFor = ltCur.specFor || {};
  const n = { adsets: ltCur.spec.adsets, ads: JSON.parse(JSON.stringify(ltCur.spec.ads || [])), off: new Set(ltCur.off) };
  n.snap = ltSnap(n);
  ltCur.specFor[id] = n;
  return n;
}
const ltEff = id => !id ? null : id === ltCur.scope ? ltOwn(id) : ltOwnReal(id);
const ltAdsOf = id => { const o = ltEff(id); return o ? o.ads : ((ltCur.spec || {}).ads || []); };
const ltOffOf = id => { const o = ltEff(id); return o ? o.off : ltCur.off; };
window.ltPvShared = async function (id) {
  if (!await ask({ title: 'Back to the shared ads?', danger: true, ok: 'Drop own ads', body: 'The changes made only for this cabinet are dropped; it gets the same ads as the others.' })) return;
  delete ltCur.specFor[id];
  ltOwnEnsure(id);
  ltPaintPreview();
};
/* РЯДОК «AD SET»: апка, піксель і подія — там само, де їх вибирають у
   Ads Manager. «а де ми питаємо про прілку? вона в адсеті, і там подію
   вибираємо». Списки — те, що Facebook віддав для ЦЬОГО кабінета;
   не віддав — пишемо чому, а не мовчимо. Подія — з шаблону, можна змінити. */
const LT_EVENTS = ['PURCHASE', 'COMPLETE_REGISTRATION', 'ADD_PAYMENT_INFO', 'INITIATED_CHECKOUT', 'LEAD', 'START_TRIAL', 'SUBSCRIBE', 'ACHIEVEMENT_UNLOCKED', 'LEVEL_ACHIEVED', 'CONTENT_VIEW', 'OTHER'];
/* Піксель потрібен, коли він є в адсетах АБО {pixel} стоїть в URL-параметрах
   (апочний шаблон: у адсеті пікселя нема, а в посиланні треба). */
function ltNeedPx() {
  const sp = ltCur.spec || {};
  return (sp.adsets || []).some(a => a.promoted_object && a.promoted_object.pixel_id)
    || /(^|[^{])\{pixel\}(?!\})/i.test(JSON.stringify(sp.ads || []));
}
function ltPvAdsetRow(id) {
  const apps = (ltCur.appsOf || {})[id] || [], pixels = (ltCur.pixelsOf || {})[id] || [];
  const ev = (ltCur.eventFor || {})[id] || '';
  const err = (ltCur.appsErr || {})[id] || '';
  const dis = ltBusy ? 'disabled' : '';
  const hasPx = ltNeedPx();
  if (!ltCur.hasApp && !hasPx && !ev) return '';
  const sel = (arr, cur, set) => `<select class="lt-ed-in" onchange="${set}['${id}']=this.value" ${dis}>${arr.map(o =>
    `<option value="${ltEsc(o.id)}"${cur === o.id ? ' selected' : ''}>${ltEsc(o.name)}</option>`).join('')}</select>`;
  const evs = LT_EVENTS.includes(ev) || !ev ? LT_EVENTS : [ev, ...LT_EVENTS];
  return `<div class="lt-pv-adset"><span class="lt-pv-adset-h">Ad set</span>
    ${ltCur.hasApp ? ltPvAppBox(id) : ''}
    ${hasPx ? `<label class="lt-pv-page"><span>Pixel</span>${pixels.length ? sel(pixels, (ltCur.pixelFor || {})[id], 'ltCur.pixelFor') : '<em>no pixel list</em>'}</label>` : ''}
    ${ev ? `<label class="lt-pv-page"><span>Event</span><select class="lt-ed-in" onchange="ltCur.eventFor['${id}']=this.value" ${dis}>${evs.map(e =>
      `<option value="${e}"${ev === e ? ' selected' : ''}>${e.toLowerCase().replace(/_/g, ' ')}</option>`).join('')}</select></label>` : ''}
  </div>`;
}
/* АПКА — ПОШУКОМ У МАГАЗИНІ, як «App name» в Ads Manager. «воно
   підтягує апку, яку я створював, щоб токен працював, а треба додатки,
   які доступні в Плей Маркеті». Вводиш назву, package або посилання з
   Google Play — fb-launch питає Facebook (matched_search_applications)
   саме для цього кабінета. Вибрана апка йде в адсети разом із її
   посиланням на магазин. Не вибрали — лишається апка шаблону. */
function ltPvAppBox(id) {
  ltCur.appFor = ltCur.appFor || {}; ltCur.appNameFor = ltCur.appNameFor || {}; ltCur.appStoreFor = ltCur.appStoreFor || {};
  ltCur.appQ = ltCur.appQ || {}; ltCur.appHits = ltCur.appHits || {};
  const picked = ltCur.appStoreFor[id] ? ltCur.appNameFor[id] : '';
  const hits = ltCur.appHits[id];
  const dis = ltBusy ? 'disabled' : '';
  return `<div class="lt-pv-app"><span class="lt-pv-app-l">App</span>
    <span class="lt-pv-app-cur${picked ? ' is-on' : ''}">${picked ? ltEsc(picked) : 'template’s app'}</span>
    ${((ltCur.appsOf || {})[id] || []).length ? `<select class="lt-ed-in lt-pv-app-sel" onchange="ltAppFromList('${id}', this.value)" ${dis}>
        <option value="">Available to this cabinet (${ltCur.appsOf[id].length})…</option>${ltCur.appsOf[id].map(a =>
        `<option value="${ltEsc(a.id)}"${ltCur.appFor[id] === a.id && picked ? ' selected' : ''}>${ltEsc(a.name)}</option>`).join('')}</select>`
      : (ltCur.appsAuto || {})[id] === 'busy' ? '<em>looking for apps this cabinet can use…</em>'
      : `<em title="${ltEsc((ltCur.appsErr || {})[id] || '')}">${(ltCur.appsErr || {})[id] ? 'no app list — Facebook: ' + ltEsc(String(ltCur.appsErr[id]).slice(0, 90)) : 'Facebook lists no app for this cabinet — search below'}</em>`}
    <input class="lt-ed-in lt-pv-app-q" placeholder="Google Play name, package or link — or the Facebook App ID" value="${ltEsc(ltCur.appQ[id] || '')}"
      oninput="ltCur.appQ['${id}']=this.value" onkeydown="if(event.key==='Enter'){event.preventDefault();ltAppSearch('${id}')}" ${dis}>
    <button type="button" class="lt-md-btn" onclick="ltAppSearch('${id}')" ${dis}>Search</button>
    ${hits === 'busy' ? '<em>searching…</em>' : typeof hits === 'string' ? `<em>${ltEsc(hits)}</em>` : ''}
    ${Array.isArray(hits) ? `<div class="lt-pv-app-hits">${hits.length ? hits.map((a, k) => `<button type="button" class="lt-pv-app-hit" onclick="ltAppPick('${id}', ${k})">
        ${a.icon ? `<img src="${ltEsc(a.icon)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<b>${ltEsc(a.name)}</b><small>${ltEsc((a.url.match(/id=([\w.]+)/) || [])[1] || a.store)}</small></button>`).join('')
      : `<em>nothing found${(ltCur.appNote || {})[id] ? ' — ' + ltEsc(ltCur.appNote[id]) : ''}. Paste the Facebook App ID (digits) instead</em>`}</div>` : ''}
  </div>`;
}
/* Вибір зі списку доступних кабінету апок (з перевірки). */
/* Запасний автоматичний список: packages прілок з вікна Apps → у
   Facebook лише серед апок з доступом для кабінета. Раз на кабінет. */
let ltPkgs = null;
async function ltAppsAuto(ids) {
  if (!ltCur.hasApp) return;
  /* Шукаємо для КОЖНОГО кабінета, а не лише з порожнім списком: нову
     пошарену апку Facebook часто віддає лише пошуком з доступом. */
  const need = ids.filter(id => !(ltCur.appsAuto || {})[id]);
  if (!need.length) return;
  if (!ltPkgs) {
    try {
      const { data } = await sb.from('funnels_mapping').select('app_id,status,app_gone_since').eq('is_app', true);
      ltPkgs = [...new Set((data || []).filter(f => f.app_id && /\./.test(f.app_id) && f.status !== 'ban' && !f.app_gone_since).map(f => String(f.app_id)))];
    } catch (e) { ltPkgs = []; }
  }
  if (!ltPkgs.length) return;
  ltCur.appsAuto = ltCur.appsAuto || {};
  await Promise.all(need.map(async id => {
    ltCur.appsAuto[id] = 'busy';
    try {
      const r = await ltFn({ spec: ltLaunchSpec(), target_account: id, app_avail: ltPkgs });
      const list = r.ok ? (r.j.apps || []) : [];
      ltCur.appsOf = ltCur.appsOf || {};
      ltCur.appsOf[id] = (ltCur.appsOf[id] || []).concat(list.filter(a => !(ltCur.appsOf[id] || []).some(b => b.id === a.id)));
      ltCur.appsAuto[id] = 'done';
    } catch (e) { ltCur.appsAuto[id] = 'done'; }
  }));
}
/* ↻ Оновити апки: «пошарив нові прілки, а в срм не підтягнулись». Заново
   питає Facebook про апки кожного кабінета (без повної перевірки), потім —
   пошук за packages з вікна Apps. Вибране не скидається. */
window.ltPvRefreshApps = async function () {
  if (ltBusy) return;
  const ids = ltLaunchable();
  ltPkgs = null; ltCur.appsAuto = {};
  ids.forEach(id => { ltCur.appsAuto[id] = 'busy'; });
  ltPaintPreview();
  await Promise.all(ids.map(async id => {
    try {
      const r = await ltFn({ spec: ltLaunchSpec(), target_account: id, check: true, page_id: ltCur.pageFor[id] || '',
                             app_id: (ltCur.appFor || {})[id] || '', pixel_id: (ltCur.pixelFor || {})[id] || '',
                             app_store_url: (ltCur.appStoreFor || {})[id] || '', app_name: (ltCur.appNameFor || {})[id] || '' });
      if (r.ok && Array.isArray(r.j.apps)) { ltCur.appsOf[id] = r.j.apps; ltCur.appsErr[id] = r.j.apps_err || ''; }
    } catch (e) { /* лишаємо старий список */ }
    ltCur.appsAuto[id] = '';
  }));
  await ltAppsAuto(ids);
  const n = ids.reduce((a, id) => a + ((ltCur.appsOf || {})[id] || []).length, 0);
  toast('Apps refreshed — ' + n + ' available across ' + ids.length + ' cabinet(s)', 'ok', 3000);
  ltPaintPreview();
};
window.ltAppFromList = function (id, appId) {
  const a = ((ltCur.appsOf || {})[id] || []).find(x => x.id === appId);
  if (!a) { ltCur.appFor[id] = ''; ltCur.appNameFor[id] = ''; ltCur.appStoreFor[id] = ''; ltPaintPreview(); return; }
  ltCur.appFor[id] = a.id; ltCur.appNameFor[id] = a.name; ltCur.appStoreFor[id] = a.store || '';
  ltPaintPreview();
};
window.ltAppSearch = async function (id) {
  const q = String((ltCur.appQ || {})[id] || '').trim();
  if (q.length < 2) return;
  ltCur.appHits[id] = 'busy'; ltPaintPreview();
  try {
    const r = await ltFn({ spec: ltLaunchSpec(), target_account: id, app_search: q });
    ltCur.appHits[id] = r.ok ? (r.j.apps || []) : 'Facebook: ' + (r.j.error || 'HTTP ' + r.status);
    ltCur.appNote = ltCur.appNote || {}; ltCur.appNote[id] = r.j.note || '';
  } catch (e) { ltCur.appHits[id] = e.message; }
  ltPaintPreview();
};
window.ltAppPick = function (id, k) {
  const a = (ltCur.appHits[id] || [])[k]; if (!a) return;
  /* Та сама апка — одразу в усі кабінети цього запуску, де її ще не вибрали:
     зазвичай заливають одну апку в кілька кабінетів. */
  [...ltCur.picked].forEach(cid => {
    if (cid !== id && ltCur.appStoreFor[cid]) return;
    ltCur.appFor[cid] = a.id; ltCur.appNameFor[cid] = a.name; ltCur.appStoreFor[cid] = a.url;
  });
  ltCur.appHits[id] = null;
  if (ltCur.appOpen) ltCur.appOpen[id] = false;
  if (/\{app\}/i.test(ltCur.namePat || '')) ltCabNames(true);
  ltPaintPreview();
};
/* ═══ ТАБЛИЦЯ КАБІНЕТІВ — масовий запуск ═══
   «щоб було комфортно масово запускати з різними кабінетами різними
   додатками». Рядок — кабінет: апка (доступні йому, або пошук), подія,
   Сторінка, бюджет, назва, стан. Галочки зліва — для групових дій
   («Set for selected»): апка, подія, Сторінка, бюджет, шаблон назви.
   «Auto-match apps by geo» сам ставить кожному кабінету апку його гео з
   доступних йому. Запускаються лише READY; NO APP чекає вибору. */
const ltCabT = id => ltTargets().find(x => x.id === id) || { id };
function ltCabGeo(id) {
  const c = (typeof cabAll !== 'undefined' && Array.isArray(cabAll)) ? cabAll.find(x => ltNum(x.id) === id) : null;
  const g = c && typeof cabGeoList === 'function' ? cabGeoList(c)[0] : '';
  return String(g || (ltCur.s.countries || [])[0] || '').toUpperCase();
}
function ltCabReady(id) {
  if (ltCur.hasApp && !(ltCur.appFor || {})[id]) return false;
  return true;
}
function ltCabStatus(id) {
  const x = ltRes[id] || {};
  if (x.runs) {
    if (x.runs.some(q => q.busy)) return '<span class="lt-st is-busy">creating…</span>';
    const ok = x.runs.filter(q => q.ok).length;
    const tip = x.runs.map(q => q.ok ? ((q.j.problems || []).concat(ltLoud(q.j.warnings)).join('\n') || 'ok') : q.error).join('\n');
    const ads = x.runs.filter(q => q.ok && q.j.ads).reduce((a, q) => [a[0] + q.j.ads.made, a[1] + q.j.ads.of], [0, 0]);
    const loud = x.runs.some(q => q.ok && ltLoud((q.j || {}).warnings).length);
    const st = ok !== x.runs.length || (ads[1] && !ads[0]) ? 'is-fail' : ads[0] < ads[1] || loud ? 'is-warn' : 'is-ok';
    return `<span class="lt-st ${st}" title="${ltEsc(tip)}">${ok}/${x.runs.length} launched${ads[1] ? ' · ' + ads[0] + '/' + ads[1] + ' ads' : ''}</span>`;
  }
  if (!ltCabReady(id)) return '<span class="lt-st is-warn">no app</span>';
  return '<span class="lt-st is-ok">ready</span>';
}
/* «хай сразу в превю підтягують дані в макроси»: під кабінетом — його
   посилання й URL-параметри вже з {acc} і {pixel}, як піде в Facebook. */
const LT_MACRO = /(^|[^{])\{(acc|pixel)\}(?!\})/gi;
function ltMacroSrc(id) {
  const out = [];
  const off = ltOffOf(id);
  ltAdsOf(id).forEach((d, i) => {
    if (off && off.has('a' + i)) return;
    const m = d.media || ltAdDefaults(d);
    const ut = d.url_tags !== undefined && d.url_tags !== null ? String(d.url_tags) : String((d.creative || {}).url_tags || '');
    [m.link, ut].forEach(v => { v = String(v || '').trim(); LT_MACRO.lastIndex = 0; if (v && LT_MACRO.test(v) && !out.includes(v)) out.push(v); });
  });
  return out;
}
function ltMacroFill(v, id) {
  const sets = (ltCur.spec || {}).adsets || [];
  const tplPx = (sets.find(a => a.promoted_object && a.promoted_object.pixel_id) || {}).promoted_object;
  const px = (ltCur.pixelFor || {})[id] || (tplPx ? String(tplPx.pixel_id) : '');
  return v.replace(LT_MACRO, (_m, pre, k) => {
    const val = k.toLowerCase() === 'acc' ? id : px;
    return pre + (val ? `<b>${ltEsc(val)}</b>` : '<b class="is-miss">no pixel</b>');
  });
}
function ltMacroLine(id) {
  const src = ltMacroSrc(id);
  if (!src.length) return '';
  return `<tr class="lt-ct-mac"><td></td><td colspan="9">${src.map(v =>
    `<code>${ltMacroFill(ltEsc(v), id)}</code>`).join('')}</td></tr>`;
}
function ltCabTable(ids, kind) {
  kind = kind || 'all';
  const K = c => kind === 'all' || kind === c;
  if (!ids.length) return '<div class="lt-empty">Nothing to launch — pick cabinets on the previous step.</div>';
  ltCur.sel = ltCur.sel || new Set();
  ltCur.appFor = ltCur.appFor || {}; ltCur.appNameFor = ltCur.appNameFor || {}; ltCur.appStoreFor = ltCur.appStoreFor || {};
  ltCur.eventFor = ltCur.eventFor || {}; ltCur.budgetFor = ltCur.budgetFor || {}; ltCur.appOpen = ltCur.appOpen || {};
  const dis = ltBusy ? 'disabled' : '';
  const allOn = ids.every(id => ltCur.sel.has(id));
  const ev0 = Object.values(ltCur.eventFor).find(Boolean) || '';
  const evOpts = (cur) => (LT_EVENTS.includes(cur) || !cur ? LT_EVENTS : [cur, ...LT_EVENTS]).map(e =>
    `<option value="${e}"${cur === e ? ' selected' : ''}>${e.toLowerCase().replace(/_/g, ' ')}</option>`).join('');
  const appSel = id => {
    const list = (ltCur.appsOf || {})[id] || [];
    const cur = ltCur.appFor[id] || '';
    const extra = cur && !list.some(a => a.id === cur) ? [{ id: cur, name: ltCur.appNameFor[id] || ('app ' + cur) }] : [];
    return `<select class="lt-ed-in lt-ct-app${cur ? '' : ' is-warn'}" onchange="ltCabApp('${id}', this.value)" ${dis}>
      <option value="">${(ltCur.appsAuto || {})[id] === 'busy' ? 'looking…' : 'pick app…'}</option>
      ${extra.concat(list).map(a => `<option value="${ltEsc(a.id)}"${cur === a.id ? ' selected' : ''}>${ltEsc(a.name)}</option>`).join('')}
      <option value="__search">Search Google Play / App ID…</option></select>`;
  };
  const pageSel = id => {
    const pages = ltCur.pagesOf[id] || [];
    return pages.length ? `<select class="lt-ed-in" onchange="ltCur.pageFor['${id}']=this.value" ${dis}>${pages.map(p =>
      `<option value="${ltEsc(p.id)}"${ltCur.pageFor[id] === p.id ? ' selected' : ''}>${ltEsc(p.name)}</option>`).join('')}</select>`
      : `<em class="lt-ct-em" title="${ltEsc((ltCur.pagesErr || {})[id] || '')}">template’s page</em>`;
  };
  const selN = ids.filter(id => ltCur.sel.has(id)).length;
  const hasPx = ltNeedPx();
  const head = `<div class="lt-ct-bar">
      ${selN ? `<b>${selN} selected</b><span class="lt-ct-mu">set for selected:</span>
        ${K('s') && ltCur.hasApp ? `<select class="lt-ed-in lt-ct-g" onchange="ltCabGroup('app', this.value); this.value=''" ${dis}><option value="">App…</option>${ltCabAppUnion(ids).map(a => `<option value="${ltEsc(a.id)}">${ltEsc(a.name)}</option>`).join('')}</select>` : ''}
        ${K('s') && ev0 ? `<select class="lt-ed-in lt-ct-g" onchange="ltCabGroup('event', this.value); this.value=''" ${dis}><option value="">Event…</option>${evOpts('')}</select>` : ''}
        ${K('c') ? `<select class="lt-ed-in lt-ct-g" onchange="ltCabGroup('page', this.value); this.value=''" ${dis}><option value="">Page…</option>${ltCabPageUnion(ids).map(p => `<option value="${ltEsc(p.name)}">${ltEsc(p.name)}</option>`).join('')}</select>
        <input class="lt-ed-in lt-ct-g lt-ct-bud" placeholder="Budget/day" inputmode="decimal" onchange="ltCabGroup('budget', this.value); this.value=''" ${dis}>` : ''}`
        : '<span class="lt-ct-mu">Tick cabinets to change them together</span>'}
      <span class="lt-ct-sp"></span>
      ${K('c') ? `<input class="lt-ed-in lt-ct-pat" value="${ltEsc(ltCur.namePat || '')}" placeholder="Name: {app} {acc} {geo} {date} {n}" oninput="ltCur.namePat=this.value;ltCur.name=this.value" ${dis}>
      <button type="button" class="lt-md-btn" onclick="ltCabNames()" ${dis} title="Name every campaign by the pattern: {app} — KTID of the cabinet’s app, {acc} — cabinet ID, {geo}, {cab} — cabinet name, {date} — today, {n} — 001, 002…">Apply names</button>
      <label class="lt-ct-num-sw" title="Add 001, 002… to the names when several campaigns would get the same name"><input type="checkbox" ${ltCur.noNum ? '' : 'checked'} onchange="ltCur.noNum=!this.checked;ltCabNames()" ${dis}><i></i>Auto numbering</label>` : ''}
      ${kind === 'all' && ltCur.hasApp ? `<button type="button" class="lt-md-btn" onclick="ltCabAuto()" ${dis} title="Give every cabinet without an app an app of its geo — from the apps Facebook says it can use">Auto-match apps by geo</button>` : ''}
    </div>`;
  const rows = ids.map(id => {
    const t = ltCabT(id);
    const names = ltCur.names[id] || [];
    return `<tr class="${ltCur.sel.has(id) ? 'is-sel' : ''}">
      <td><input type="checkbox" ${ltCur.sel.has(id) ? 'checked' : ''} onchange="ltCabSel('${id}', this.checked)" ${dis}></td>
      <td><b>${ltEsc(t.name || t.fbName || id)}</b><div class="lt-cab-id">${ltEsc(id)}</div></td>
      ${kind === 'all' ? `<td>${ltEsc(ltCabGeo(id))}</td>` : ''}
      ${K('s') && ltCur.hasApp ? `<td>${appSel(id)}</td>` : ''}
      ${K('s') && (ev0 || ltCur.eventFor[id]) ? `<td><select class="lt-ed-in" onchange="ltCur.eventFor['${id}']=this.value" ${dis}>${evOpts(ltCur.eventFor[id] || '')}</select></td>` : ''}
      ${K('c') ? `<td>${pageSel(id)}</td>` : ''}
      ${K('s') && hasPx ? `<td>${((ltCur.pixelsOf || {})[id] || []).length ? `<select class="lt-ed-in" onchange="ltCur.pixelFor['${id}']=this.value;ltPaintPreview()" ${dis}>${ltCur.pixelsOf[id].map(p =>
        `<option value="${ltEsc(p.id)}"${(ltCur.pixelFor || {})[id] === p.id ? ' selected' : ''}>${ltEsc(p.name)}</option>`).join('')}</select>` : '<em class="lt-ct-em">template’s</em>'}</td>` : ''}
      ${K('c') ? `<td><input class="lt-ed-in lt-ct-num" inputmode="decimal" placeholder="${ltEsc(ltCur.budget || '—')}" value="${ltEsc(ltCur.budgetFor[id] || '')}" oninput="ltCur.budgetFor['${id}']=this.value" ${dis}></td>` : ''}
      ${K('c') ? `<td>${names.map((n, k) => `<input class="lt-ed-in lt-ct-name" value="${ltEsc(n)}" oninput="ltCur.names['${id}'][${k}]=this.value" ${dis}>`).join('')}</td>` : ''}
      <td>${ltCabStatus(id)}</td></tr>
      ${ltCur.appOpen[id] ? `<tr class="lt-ct-sub"><td></td><td colspan="8">${ltPvAppBox(id)}</td></tr>` : ''}
      ${ltMacroLine(id)}`;
  }).join('');
  return head + `<div class="lt-ct-wrap"><table class="lt-ct"><thead><tr>
      <th><input type="checkbox" ${allOn ? 'checked' : ''} onchange="ltCabSelAll(this.checked)" ${dis}></th><th>Cabinet</th>${kind === 'all' ? '<th>Geo</th>' : ''}
      ${K('s') && ltCur.hasApp ? '<th>App</th>' : ''}${K('s') && ev0 ? '<th>Event</th>' : ''}${K('c') ? '<th>Page</th>' : ''}${K('s') && hasPx ? '<th>Pixel</th>' : ''}${K('c') ? '<th>Budget/day</th><th>Campaign name</th>' : ''}<th>Status</th>
    </tr></thead><tbody>${rows}</tbody></table></div>`;
}
function ltCabAppUnion(ids) {
  const m = new Map();
  ids.forEach(id => ((ltCur.appsOf || {})[id] || []).forEach(a => { if (!m.has(a.id)) m.set(a.id, a); }));
  ids.forEach(id => { const a = ltCur.appFor[id]; if (a && !m.has(a)) m.set(a, { id: a, name: ltCur.appNameFor[id] || a, store: ltCur.appStoreFor[id] || '' }); });
  return [...m.values()];
}
function ltCabPageUnion(ids) {
  const m = new Map();
  ids.forEach(id => (ltCur.pagesOf[id] || []).forEach(p => { if (!m.has(p.name)) m.set(p.name, p); }));
  return [...m.values()];
}
window.ltCabSel = function (id, on) { ltCur.sel = ltCur.sel || new Set(); on ? ltCur.sel.add(id) : ltCur.sel.delete(id); ltPaintPreview(); };
window.ltCabSelAll = function (on) { ltCur.sel = new Set(on ? ltLaunchable() : []); ltPaintPreview(); };
function ltCabSetApp(id, a) {
  if (!a) { ltCur.appFor[id] = ''; ltCur.appNameFor[id] = ''; ltCur.appStoreFor[id] = ''; return; }
  ltCur.appFor[id] = a.id; ltCur.appNameFor[id] = a.name; ltCur.appStoreFor[id] = a.store || ltCur.appStoreFor[id] || '';
}
window.ltCabApp = function (id, v) {
  if (v === '__search') { ltCur.appOpen[id] = true; ltPaintPreview(); return; }
  const a = ltCabAppUnion([id]).find(x => x.id === v);
  ltCabSetApp(id, a || null);
  if (/\{app\}/i.test(ltCur.namePat || '')) ltCabNames(true);
  ltCur.appOpen[id] = false;
  ltPaintPreview();
};
window.ltCabGroup = function (k, v) {
  if (!v) return;
  const ids = ltLaunchable().filter(id => ltCur.sel.has(id));
  if (k === 'app') { const a = ltCabAppUnion(ltLaunchable()).find(x => x.id === v); ids.forEach(id => ltCabSetApp(id, a)); if (/\{app\}/i.test(ltCur.namePat || '')) ltCabNames(true); }
  if (k === 'event') ids.forEach(id => { ltCur.eventFor[id] = v; });
  if (k === 'budget') { const n = Number(String(v).replace(',', '.')); if (n > 0) ids.forEach(id => { ltCur.budgetFor[id] = String(n); }); }
  if (k === 'page') {
    let miss = 0;
    ids.forEach(id => { const p = (ltCur.pagesOf[id] || []).find(x => x.name === v); if (p) ltCur.pageFor[id] = p.id; else miss++; });
    if (miss && typeof toast === 'function') toast(miss + ' cabinet(s) do not have the page “' + v + '” — left as they were', 'warn');
  }
  ltPaintPreview();
};
/* Назви за шаблоном: {app} {geo} {cab} {n}. Номер — наскрізний по всіх
   кампаніях запуску, як і було (001, 002…). */
/* Підстановки в назві кампанії — для КОЖНОГО кабінета окремо:
   {app}  — KTID апки (воронка з цим package у вікні Apps); нема — назва апки;
   {acc}  — ID кабінета; {geo} — його гео; {cab} — назва кабінета;
   {date} / {date:DD/MM} — сьогоднішня дата; {n} — номер 001, 002…
   Без {n} і з кількома кампаніями на кабінет номер дописується в кінець. */
let ltKtidOf = null;
async function ltKtidLoad() {
  if (ltKtidOf) return;
  ltKtidOf = {};
  try {
    const { data } = await sb.from('funnels_mapping').select('app_id,ktid').eq('is_app', true);
    (data || []).forEach(f => { if (f.app_id && f.ktid) ltKtidOf[String(f.app_id)] = String(f.ktid); });
  } catch (e) { /* без KTID — підставимо назву апки */ }
}
function ltAppPkg(id) { return ((String((ltCur.appStoreFor || {})[id] || '')).match(/id=([\w.]+)/) || [])[1] || ''; }
function ltNameFill(pat, id, n) {
  const t = ltCabT(id);
  const pkg = ltAppPkg(id);
  const app = (ltKtidOf && pkg && ltKtidOf[pkg]) || (ltCur.appNameFor || {})[id] || '';
  const date = (f) => { const d = new Date(), p2 = x => String(x).padStart(2, '0');
    return String(f || 'DD.MM').replace(/YYYY/g, d.getFullYear()).replace(/YY/g, p2(d.getFullYear() % 100)).replace(/DD/g, p2(d.getDate())).replace(/MM/g, p2(d.getMonth() + 1)); };
  return String(pat).replace(/\{app\}/gi, app).replace(/\{acc\}/gi, id).replace(/\{geo\}/gi, ltCabGeo(id))
    .replace(/\{cab\}/gi, t.name || t.fbName || id).replace(/\{date(?::([^}]*))?\}/gi, (m, f) => date(f))
    .replace(/\{n\}/gi, String(n).padStart(3, '0')).trim();
}
window.ltCabNames = function (silent) {
  const pat = String(ltCur.namePat || '').trim();
  if (!pat) { if (!silent && typeof toast === 'function') toast('Type a pattern, e.g. {app} {geo} {n}', 'warn'); return; }
  const hasN = /\{n\}/i.test(pat);
  let n = 0;
  const ids = ltLaunchable();
  const many = ids.length * (ltCur.camps || 1) > 1;
  ids.forEach(id => {
    ltCur.names[id] = Array.from({ length: ltCur.camps || 1 }, () => {
      n++;
      const v = ltNameFill(pat, id, n);
      /* «можливість відключати авто нумерацію назв кампаній» — тоді назва
         рівно за шаблоном ({n}, якщо вписаний, працює й далі). */
      if (hasN || !many || ltCur.noNum) return v;
      /* Як і було: «… 001» в кінці ШАБЛОНУ рахується далі (002, 003…).
         Число з підстановки ({acc}) не чіпаємо. Назви, що вже різні по
         кабінетах ({acc}/{cab}), нумеруємо лише всередині кабінета. */
      if (/\d+$/.test(pat)) {
        const m = v.match(/^(.*?)(\d+)$/);
        return m[1] + String(Number(m[2]) + n - 1).padStart(m[2].length, '0');
      }
      const uniq = /\{(acc|cab)\}/i.test(pat);
      if (uniq && (ltCur.camps || 1) <= 1) return v;
      return v + ' ' + String(uniq ? ((n - 1) % (ltCur.camps || 1)) + 1 : n).padStart(3, '0');
    });
  });
  if (!silent) ltPaintPreview();
};
/* Автопідбір: апка гео кабінета з доступних йому; різним кабінетам того
   самого гео — по черзі різні апки, щоб не лити всім одне й те саме. */
let ltAppGeo = null;
window.ltCabAuto = async function () {
  if (!ltAppGeo) {
    try {
      const { data } = await sb.from('funnels_mapping').select('app_id,geo,status,app_gone_since').eq('is_app', true);
      ltAppGeo = {};
      (data || []).filter(f => f.app_id && f.status !== 'ban' && !f.app_gone_since).forEach(f => { ltAppGeo[String(f.app_id)] = String(f.geo || '').toUpperCase(); });
    } catch (e) { ltAppGeo = {}; }
  }
  const used = {};
  let set = 0, miss = 0;
  ltLaunchable().forEach(id => {
    if (ltCur.appFor[id] && ltCur.appStoreFor[id]) return;
    const geo = ltCabGeo(id);
    const pkgOf = a => ((a.store || '').match(/id=([\w.]+)/) || [])[1] || a.pkg || '';
    const fit = ((ltCur.appsOf || {})[id] || []).filter(a => ltAppGeo[pkgOf(a)] === geo);
    if (!fit.length) { miss++; return; }
    fit.sort((x, y) => (used[x.id] || 0) - (used[y.id] || 0));
    ltCabSetApp(id, fit[0]); used[fit[0].id] = (used[fit[0].id] || 0) + 1; set++;
  });
  if (/\{app\}/i.test(ltCur.namePat || '')) ltCabNames(true);
  if (typeof toast === 'function') toast('Apps set: ' + set + (miss ? ' · ' + miss + ' cabinet(s) have no app of their geo — pick by hand' : ''), miss ? 'warn' : 'ok');
  ltPaintPreview();
};
window.ltPvToggle = function (k, on) {
  /* У вибраному кабінеті перемикач діє лише на нього: кабінет одразу
     отримує свою копію оголошень. */
  const sc = ltCur.scope;
  const off = sc ? ltOwnEnsure(sc).off : ltCur.off;
  if (on) off.delete(k); else off.add(k);
  ltPaintPreview();
};
/* Правки цього запуску — у шаблон, якщо людина хоче їх лишити. */
window.ltPvSaveTpl = async function () {
  const sp = ltLaunchSpec();
  const { error } = await sb.from('launch_templates').update({ spec: sp }).eq('id', ltCur.r.id);
  if (error) { toast('Not saved: ' + error.message, 'error'); return; }
  ltCur.r.spec = sp;
  toast('Saved into the template', 'ok', 2500);
};

window.ltPreview = async function () {
  if (ltBusy) return;
  // Сторінки кабінетів приходять з перевірки — без неї вибору не буде.
  if ([...ltCur.picked].some(id => !ltCur.pagesOf[id])) await ltCheck();
  const ids = ltLaunchable();
  /* Апки, доступні кабінетам, — у фоні: Preview не чекає. */
  ltAppsAuto(ids).then(() => { if (document.querySelector('#lt-modal .lt-pv')) ltPaintPreview(); });
  // Назва з першого кроку — це і є шаблон назви (поле в таблиці — те саме).
  ltCur.namePat = String(ltCur.name || '').trim() || ltCur.r.name;
  await ltKtidLoad();
  ltCabNames(true);
  ltPaintPreview();
};

/* ══ ВІКНО ЗАПУСКУ (варіант 4C, кабінети як у 4B) ══
   «3 варіант але тільки кабінети візьми з другого варіанту». Три колонки:
   кабінети · структура (Campaign › Ad set › Ads) · налаштування вибраного.
   Зверху шлях і «Застосувати до»: всі кабінети разом (таблиця) або один
   кабінет (лише його поля). Знизу — прогрес запуску й «Зупинити». */
window.ltPvScope = function (v) { ltCur.scope = v || ''; ltPaintPreview(); };
window.ltPvNode = function (v) { ltCur.node = v; ltPaintPreview(); };
window.ltPvStop = function () { ltCur.stop = true; toast('Stopping after the current campaign…', 'warn', 2500); };
function ltPvCabRow(id) {
  const t = ltCabT(id), geo = ltCabGeo(id) || '··';
  const x = ltRes[id] || {};
  const ran = !!x.runs;
  const ready = ltCabReady(id);
  const aid = (ltCur.appFor || {})[id];
  const app = aid ? ((ltCur.appNameFor || {})[id] || (((ltCur.appsOf || {})[id] || []).find(a => a.id === aid) || {}).name || 'app ' + aid) : '';
  const sub = ran ? ltCabStatus(id) : `${ltEsc(geo)} · ${ltEsc(id)}${ltCur.hasApp ? ' · ' + (app ? ltEsc(app) : '<span class="lt-x-wa">no app</span>') : ''}`;
  const dot = (ltOwnReal(id) ? '<span class="lt-x-dot is-ac" title="Own ads"></span>' : '') + (ran ? '' : `<span class="lt-x-dot ${ready ? 'is-ok' : 'is-wa'}"></span>`);
  return `<button type="button" class="lt-x-cab${ltCur.scope === id ? ' is-on' : ''}" onclick="ltPvScope('${id}')">
    <span class="lt-x-cn"><b>${ltEsc(t.name || t.fbName || id)}</b><small>${sub}</small></span>${dot}</button>`;
}
function ltPvTree() {
  const sp = ltCur.spec || {}, sets = sp.adsets || [], ads = ltAdsOf(ltCur.scope);
  const offS = ltOffOf(ltCur.scope);
  const dis = ltBusy ? 'disabled' : '';
  const node = ltCur.node;
  const camp = sp.campaign || {};
  const rows = [`<button type="button" class="lt-x-tn${node === 'c' ? ' is-on' : ''}" onclick="ltPvNode('c')"><i>C</i><span>${ltEsc(camp.name || 'Campaign')}</span></button>`];
  sets.forEach((a, si) => {
    rows.push(`<button type="button" class="lt-x-tn is-l2${node === 's' + si ? ' is-on' : ''}" onclick="ltPvNode('s${si}')"><i>AS</i><span>${ltEsc(a.name || 'Ad set')}</span></button>`);
    ads.forEach((d, i) => {
      if (String(d.adset_id) !== String(a.id)) return;
      const off = offS.has('a' + i);
      rows.push(`<div class="lt-x-tn is-l3 lt-tree-ad${node === 'a' + i ? ' is-on' : ''}${off ? ' is-off' : ''}" onclick="ltPvNode('a${i}')"><i>AD</i><span>${ltEsc(d.name || 'Ad')}</span>
        <label class="lt-x-sw" onclick="event.stopPropagation()" title="${off ? 'Switched off for this launch' : 'In this launch'}"><input type="checkbox" ${off ? '' : 'checked'} onchange="ltPvToggle('a${i}', this.checked)" ${dis}><i></i></label></div>`);
    });
    rows.push(`<button type="button" class="lt-x-add" onclick="ltAdAdd(${si})" ${dis}>+ Ad</button>`);
  });
  return rows.join('');
}
function ltPvPane(ids) {
  const node = ltCur.node, sc = ltCur.scope, dis = ltBusy ? 'disabled' : '';
  const sp = ltCur.spec || {};
  if (node[0] === 'a') {
    const i = Number(node.slice(1)), d = ltAdsOf(sc)[i];
    if (!d) return '';
    const cn = sc ? ltEsc(ltCabT(sc).name || sc) : '';
    const bar = !sc
      ? `<div class="lt-x-own"><span>Editing <b>all cabinets</b> — pick a cabinet on the left to change only it</span></div>`
      : `<div class="lt-x-own is-own"><span class="lt-x-dot is-ac"></span><span>Editing only <b>${cn}</b>${ltOwnReal(sc) ? ' · has its own changes' : ''}</span><span class="lt-x-sp"></span>${ltOwnReal(sc) ? `<button type="button" class="lt-md-btn" onclick="ltPvShared('${sc}')" ${dis}>Back to shared</button>` : ''}</div>`;
    return `${bar}${sc ? `<table class="lt-ct lt-x-one"><tbody>${ltMacroLine(sc)}</tbody></table>` : ''}
      ${ltAdCard(d, i, { off: ltOffOf(sc), toggle: 'ltPvToggle' })}`;
  }
  if (node[0] === 's') {
    const a = (sp.adsets || [])[Number(node.slice(1))] || {};
    const tg = a.targeting || {}, geo = (tg.geo_locations || {}).countries || [];
    const pl = tg.publisher_platforms || [];
    const info = `<div class="lt-x-facts"><span><em>Geo</em>${ltEsc(geo.join(', ') || '—')}</span><span><em>Age</em>${ltEsc((tg.age_min || 18) + ' – ' + (tg.age_max || 65))}</span>
      <span><em>Platforms</em>${ltEsc(pl.length ? pl.join(', ') : 'Advantage+ (all)')}</span><span class="lt-x-mu">change these in the template editor</span></div>`;
    if (!sc) return info + ltCabTable(ids, 's');
    const id = sc;
    const pixels = (ltCur.pixelsOf || {})[id] || [];
    const ev = (ltCur.eventFor || {})[id] || '';
    const evs = LT_EVENTS.includes(ev) || !ev ? LT_EVENTS : [ev, ...LT_EVENTS];
    return info + `<div class="lt-x-g">
      ${ltCur.hasApp ? `<div class="lt-x-f is-wide"><span>App</span>${ltPvAppBox(id)}</div>` : ''}
      ${ev ? `<label class="lt-x-f"><span>Event</span><select class="lt-ed-in" onchange="ltCur.eventFor['${id}']=this.value" ${dis}>${evs.map(e => `<option value="${e}"${ev === e ? ' selected' : ''}>${e.toLowerCase().replace(/_/g, ' ')}</option>`).join('')}</select></label>` : ''}
      ${ltNeedPx() ? `<label class="lt-x-f"><span>Pixel</span>${pixels.length ? `<select class="lt-ed-in" onchange="ltCur.pixelFor['${id}']=this.value;ltPaintPreview()" ${dis}>${pixels.map(p => `<option value="${ltEsc(p.id)}"${(ltCur.pixelFor || {})[id] === p.id ? ' selected' : ''}>${ltEsc(p.name)}</option>`).join('')}</select>` : '<em class="lt-x-mu">template’s pixel</em>'}</label>` : ''}
    </div><table class="lt-ct lt-x-one"><tbody>${ltMacroLine(id)}</tbody></table>`;
  }
  // Campaign
  /* «тумблер до кампаній, щоб вони могли публікуватись увімкненими одразу» —
     один на весь запуск. */
  const act = `<label class="lt-x-act${ltCur.active ? ' is-on' : ''}" title="Off — campaigns are created paused (as before). On — switched on right after the ads are made"><input type="checkbox" ${ltCur.active ? 'checked' : ''} onchange="ltCur.active=this.checked;ltPaintPreview()" ${dis}><i></i>
    <span><b>${ltCur.active ? 'Campaigns go live right away' : 'Campaigns are created paused'}</b><small>${ltCur.active ? 'switched on once its ads are made — money starts going at once' : 'switch on to publish them active'}</small></span></label>`;
  if (!sc) return act + ltCabTable(ids, 'c');
  const id = sc, names = ltCur.names[id] || [];
  const pages = ltCur.pagesOf[id] || [];
  return act + `<div class="lt-x-g">
    <div class="lt-x-f is-wide"><span>Campaign name${names.length > 1 ? 's · ' + names.length : ''}</span>${names.map((n, k) =>
      `<input class="lt-ed-in lt-ct-name" value="${ltEsc(n)}" oninput="ltCur.names['${id}'][${k}]=this.value" ${dis}>`).join('')}</div>
    <label class="lt-x-f"><span>Budget / day</span><input class="lt-ed-in" inputmode="decimal" placeholder="${ltEsc(ltCur.budget || '—')}" value="${ltEsc((ltCur.budgetFor || {})[id] || '')}" oninput="ltCur.budgetFor['${id}']=this.value" ${dis}></label>
    <label class="lt-x-f"><span>Page</span>${pages.length ? `<select class="lt-ed-in" onchange="ltCur.pageFor['${id}']=this.value" ${dis}>${pages.map(p =>
      `<option value="${ltEsc(p.id)}"${ltCur.pageFor[id] === p.id ? ' selected' : ''}>${ltEsc(p.name)}</option>`).join('')}</select>` : `<em class="lt-x-mu">template’s page</em>`}</label>
    <div class="lt-x-f"><span>Status</span><div>${ltCabStatus(id)}</div></div>
  </div><table class="lt-ct lt-x-one"><tbody>${ltMacroLine(id)}</tbody></table>`;
}
function ltPaintPreview() {
  ltCur.view = 'preview'; ltAtList = false;
  const card = ltBox().querySelector('.lt-card');
  card.classList.add('is-wide');
  const { r, s } = ltCur;
  const ids = ltLaunchable();
  const ov = ltOverrides();
  if (ltCur.scope && !ids.includes(ltCur.scope)) ltCur.scope = '';
  if (ltCur.scope) ltOwnEnsure(ltCur.scope);
  const nAds = ltAdsOf(ltCur.scope).length, nSets = (ltCur.spec.adsets || []).length;
  if (!ltCur.node || (ltCur.node[0] === 'a' && Number(ltCur.node.slice(1)) >= nAds) || (ltCur.node[0] === 's' && Number(ltCur.node.slice(1)) >= nSets))
    ltCur.node = ltCur.hasApp && nSets ? 's0' : 'c';
  const total = ids.filter(ltCabReady).reduce((a, id) => a + (ltCur.names[id] || []).length, 0);
  ltCur.adCopies = 1;   // «Copies of each ad — цей інпут видали»
  const adsEach = s.ads;
  const facts = [s.sets + ' ad set' + (s.sets === 1 ? '' : 's'), adsEach + ' ad' + (adsEach === 1 ? '' : 's'),
    ov.daily_budget ? ov.daily_budget + ' ' + s.cur + '/day' : s.budget ? s.budget + '/day' : '',
    (ov.countries || s.countries).join(', '),
    ov.start_time ? 'start ' + new Date(ov.start_time).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'starts when switched on']
    .filter(Boolean).join(' · ');
  const skipped = [...ltCur.picked].filter(id => !ids.includes(id));
  const node = ltCur.node, sp = ltCur.spec;
  const nodeName = node === 'c' ? 'Campaign' : node[0] === 's' ? 'Ad set ' + ((sp.adsets || [])[Number(node.slice(1))] || {}).name
    : 'Ad ' + (ltAdsOf(ltCur.scope)[Number(node.slice(1))] || {}).name;
  const runs = ids.flatMap(id => ((ltRes[id] || {}).runs || []));
  const doneN = runs.filter(q => !q.busy).length;
  const notReady = ids.filter(id => !ltCabReady(id)).length;
  const dis = ltBusy ? 'disabled' : '';
  card.innerHTML = `<div class="lt-head lt-x-head">
      <button type="button" class="lt-back-btn" onclick="ltPaintLaunch()" ${dis}>← Settings</button>
      <div class="lt-x-crumb"><span>${ltEsc(r.name)}</span><i>›</i>${node !== 'c' ? '<span>Campaign</span><i>›</i>' : ''}<b>${ltEsc(nodeName)}</b></div>
      <label class="lt-x-to"><span>Apply to</span><select class="lt-ed-in" onchange="ltPvScope(this.value)" ${dis}>
        <option value="">All cabinets (${ids.length})</option>${ids.map(id => `<option value="${id}"${ltCur.scope === id ? ' selected' : ''}>${ltEsc(ltCabT(id).name || id)}</option>`).join('')}</select></label>
      <button type="button" class="lt-md-btn" onclick="ltStartOver()" ${dis} title="Drop this launch’s settings and start from the template">Start over</button>
      <div class="lt-head-r"><button type="button" class="lt-x" onclick="ltClose()" title="Close (Esc)" ${dis}>×</button></div></div>
    <div class="lt-pv lt-x-body">
      <div class="lt-x-col lt-x-cabs">
        <div class="lt-x-ch">Cabinets · ${ids.length}<span class="lt-x-sp"></span>${ltCur.hasApp ? `<button type="button" class="lt-md-btn" onclick="ltPvRefreshApps()" ${dis} title="Ask Facebook again which apps each cabinet can use — after you shared new apps">↻ Apps</button><button type="button" class="lt-md-btn" onclick="ltCabAuto()" ${dis} title="Give every cabinet without an app an app of its geo">Auto apps</button>` : ''}</div>
        <div class="lt-x-scroll">
          <button type="button" class="lt-x-cab${!ltCur.scope ? ' is-on' : ''}" onclick="ltPvScope('')"><span class="lt-x-cn"><b>All cabinets</b><small>${ids.length} · shared settings</small></span></button>
          ${ids.map(ltPvCabRow).join('')}
          ${skipped.length ? `<p class="lt-pv-skip">Skipped: ${skipped.map(ltEsc).join(', ')} — another currency or a problem in the check.</p>` : ''}
        </div>
      </div>
      <div class="lt-x-col lt-x-tree">
        <div class="lt-x-ch">Structure</div>
        <div class="lt-x-scroll">${ltPvTree()}</div>
        <div class="lt-x-tf"><span>Campaigns per cabinet <b>${ltCur.camps || 1}</b></span></div>
      </div>
      <div class="lt-x-col lt-x-pane">
        <div class="lt-x-ph"><b>${ltEsc(nodeName)}</b><span class="lt-x-mu">${ltCur.scope ? 'only for ' + ltEsc(ltCabT(ltCur.scope).name || ltCur.scope) : node[0] === 'a' ? 'this launch, every cabinet' : 'every cabinet'}</span>
          <span class="lt-x-sp"></span>${node[0] === 'a' && !ltCur.scope ? `<button type="button" class="lt-md-btn" onclick="ltPvSaveTpl()" ${dis} title="Keep these ad changes in the template too">Save to template</button>` : ''}</div>
        <div class="lt-x-scroll">${(() => { ltW = ltOwn(ltCur.scope) || ltCur.spec; ltRepaintW = () => ltPaintPreview(); return ltPvPane(ids); })()}</div>
      </div>
    </div>
    <div class="lt-foot lt-x-foot">
      ${runs.length ? `<div class="lt-x-prog"><i style="width:${Math.round(doneN / runs.length * 100)}%"></i></div><span>${doneN} of ${runs.length} launched</span>`
        : `<span>${ids.length - notReady} ready${notReady ? ' · ' + notReady + ' without app' : ''} · ${ltEsc(facts)} · ${ltCur.active ? '<b class="lt-x-live">campaigns go live</b>' : 'campaign paused, ad sets and ads on'}</span>`}
      <span class="lt-x-sp"></span>
      ${ltBusy ? `<button type="button" class="lt-btn is-ghost" onclick="ltPvStop()">Stop</button>` : `<button type="button" class="lt-btn is-ghost" onclick="ltPaintLaunch()">Back</button>`}
      <button type="button" class="lt-btn is-go${ltCur.active ? ' is-live' : ''}" onclick="ltLaunch()" ${!total || ltBusy ? 'disabled' : ''}>${ltCur.active ? 'Launch ' + total + ' live' : 'Launch ' + total + ' ready'}</button>
    </div>`;
}

/* ══ HISTORY ══
   «кнопку Library заміни на History — історія: коли останній раз був
   автозалив, яке гео, на який кабінет». Кожна створена (чи невдала)
   кампанія — рядок у launch_log; History показує їх по днях. */
function ltLogGeo() {
  const ov = ltOverrides();
  if (Array.isArray(ov.countries) && ov.countries.length) return ov.countries.join(', ');
  return String(ltCur.r.geo || (ltCur.s.countries || [])[0] || '').toUpperCase();
}
function ltLog(id, name, r) {
  try {
    const j = (r && r.j) || {}, t = ltCabT(id);
    sb.from('launch_log').insert([{ team_name: typeof currentTeam !== 'undefined' ? currentTeam : null,
      /* Гео ЗАПУСКУ (Countries з кроку Settings або шаблону), а не гео,
         прив'язане до кабінета: «чому в історії TJ, якщо заливав темплейт під KG». */
      template_id: ltCur.r.id, template_name: ltCur.r.name, geo: ltLogGeo(),
      account_id: id, account_name: t.name || t.fbName || '', campaign_id: j.campaign_id || null,
      campaign_name: j.name || name, ok: !!(r && r.ok), live: j.status === 'ACTIVE',
      ads_made: j.ads ? j.ads.made : null, ads_of: j.ads ? j.ads.of : null,
      error: r && r.ok ? ((j.problems || [])[0] || null) : String(j.error || ('HTTP ' + (r && r.status))).slice(0, 500) }])
      .then(() => {}, () => {});
  } catch (e) { /* історія не важливіша за сам запуск */ }
}
let ltHist = { rows: null, q: '', err: '' };
window.ltHistory = async function () {
  const card = ltBox().querySelector('.lt-card');
  card.classList.add('is-wide');
  ltHist.rows = null; ltHist.err = '';
  ltPaintHistory();
  try {
    const { data, error } = await sb.from('launch_log').select('*').order('created_at', { ascending: false }).limit(500);
    if (error) throw error;
    ltHist.rows = data || [];
  } catch (e) { ltHist.err = /launch_log/.test(e.message || '') ? 'History is not set up yet — run LAUNCH_LOG.sql in Supabase.' : (e.message || String(e)); ltHist.rows = []; }
  ltPaintHistory();
};
function ltPaintHistory() {
  const card = ltBox().querySelector('.lt-card');
  const q = ltHist.q.trim().toLowerCase();
  const rows = (ltHist.rows || []).filter(x => !q || [x.template_name, x.geo, x.account_id, x.account_name, x.campaign_name].join(' ').toLowerCase().includes(q));
  const day = d => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const tm = d => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const groups = [];
  rows.forEach(x => { const k = day(x.created_at); let g = groups.find(y => y.k === k); if (!g) groups.push(g = { k, list: [] }); g.list.push(x); });
  const st = x => !x.ok ? `<span class="lt-st is-fail" title="${ltEsc(x.error || '')}">failed</span>`
    : x.ads_of && !x.ads_made ? `<span class="lt-st is-fail" title="${ltEsc(x.error || '')}">0/${x.ads_of} ads</span>`
    : `<span class="lt-st ${x.ads_made < x.ads_of ? 'is-warn' : 'is-ok'}" title="${ltEsc(x.error || '')}">${x.live ? 'live' : 'paused'}${x.ads_of ? ' · ' + x.ads_made + '/' + x.ads_of + ' ads' : ''}</span>`;
  // зведення: останній залив по кожному гео
  const lastGeo = {};
  (ltHist.rows || []).forEach(x => { const g = x.geo || '—'; if (!lastGeo[g]) lastGeo[g] = x; });
  card.innerHTML = `<div class="lt-head"><div>
      <button type="button" class="lt-back-btn" onclick="ltPaintList()">← Templates</button>
      <h3>Launch history</h3>
      <p>Every autolaunch — when, which template, geo and cabinet, how it went.</p></div>
      <div class="lt-head-r"><button type="button" class="lt-x" onclick="ltClose()" title="Close (Esc)">×</button>
        <input class="lt-search" placeholder="Search template, geo, cabinet, campaign…" value="${ltEsc(ltHist.q)}" oninput="ltHist.q=this.value;ltPaintHistory();const e=document.querySelector('.lt-search');e.focus();e.setSelectionRange(e.value.length,e.value.length)"></div></div>
    ${ltHist.rows === null ? '<div class="lt-empty">Loading history…</div>' : ltHist.err ? `<div class="lt-empty">${ltEsc(ltHist.err)}</div>` : !ltHist.rows.length
      ? '<div class="lt-empty">No autolaunches yet — they appear here after the first Launch.</div>' : `
    <div class="lt-h-geo">${Object.entries(lastGeo).slice(0, 12).map(([g, x]) => `<button type="button" class="lt-h-gchip" onclick="ltHist.q='${ltEsc(g)}';ltPaintHistory()">${ltFlag(g)} <b>${ltEsc(g)}</b><span>last ${ltEsc(day(x.created_at))}, ${ltEsc(tm(x.created_at))}</span></button>`).join('')}</div>
    <div class="lt-h-list">${groups.map(g => `<div class="lt-h-day">${ltEsc(g.k)} · ${g.list.length}</div>
      <table class="lt-h-t"><tbody>${g.list.map(x => `<tr>
        <td class="lt-h-tm">${tm(x.created_at)}</td>
        <td><b>${ltFlag(x.geo)} ${ltEsc(x.geo || '—')}</b></td>
        <td><div class="lt-h-cab">${ltEsc(x.account_name || x.account_id)}</div><small>${ltEsc(x.account_id)}</small></td>
        <td><div class="lt-h-camp">${ltEsc(x.campaign_name || '')}</div><small>${ltEsc(x.template_name || '')}</small></td>
        <td>${st(x)}</td></tr>`).join('')}</tbody></table>`).join('') || '<div class="lt-empty">Nothing matches.</div>'}</div>`}`;
}

window.ltLaunch = async function () {
  if (ltBusy) return;
  const ids = ltLaunchable().filter(ltCabReady);
  const ov = { ...ltOverrides(), ad_copies: 1, active: !!ltCur.active };
  if (ids.every(id => !ltLaunchSpec(id).ads.length)) { toast('Every ad is switched off for this launch.', 'warn'); return; }
  ltBusy = true; ltCur.stop = false;
  let good = 0;
  /* «так довго створює»: кабінети йдуть по 3 одночасно (кожен — окремий
     виклик fb-launch), кампанії одного кабінета — по черзі, щоб друга
     взяла вже залиті в кабінет відео. */
  const queue = ids.slice();
  const one = async id => {
    const names = (ltCur.names[id] || []).map(n => String(n).trim()).filter(Boolean);
    const prev = ltRes[id] || {};
    const runs = names.map(() => ({ busy: true }));
    ltRes[id] = Object.assign({}, prev, { runs });
    for (let k = 0; k < names.length; k++) {
      if (ltCur.stop) { runs.splice(k); break; }
      ltPaintPreview();
      try {
        const bud = Number(String((ltCur.budgetFor || {})[id] || '').replace(',', '.'));
        const spec = ltLaunchSpec(id);
        if (!spec.ads.length) throw new Error('every ad is switched off for this cabinet');
        const r = await ltFn({ spec, target_account: id, name: names[k], overrides: { ...ov, ...(bud > 0 ? { daily_budget: bud } : {}), event: (ltCur.eventFor || {})[id] || '' }, page_id: ltCur.pageFor[id] || '',
                               app_id: (ltCur.appFor || {})[id] || '', pixel_id: (ltCur.pixelFor || {})[id] || '',
                               app_store_url: (ltCur.appStoreFor || {})[id] || '', app_name: (ltCur.appNameFor || {})[id] || '' });
        runs[k] = r.ok ? { ok: true, j: r.j } : { ok: false, error: r.j.error || 'HTTP ' + r.status };
        if (r.ok) good++;
        ltLog(id, names[k], r);
      } catch (e) { runs[k] = { ok: false, error: e.message }; }
      const last = runs[k];
      ltRes[id] = Object.assign({}, prev, { runs, done: last.ok ? last.j : { ok: false, error: last.error } });
    }
    ltPaintPreview();
  };
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
    while (queue.length && !ltCur.stop) await one(queue.shift());
  }));
  ltBusy = false;
  if (good) {
    const r = ltCur.r;
    r.uses = (r.uses || 0) + good; r.last_used_at = new Date().toISOString();
    await sb.from('launch_templates').update({ uses: r.uses, last_used_at: r.last_used_at }).eq('id', r.id);
    toast('Launched ' + good + ' campaign(s), ' + (ltCur.active ? 'switched on' : 'paused') + '. Press Sync now to see them in FB LIVE.', 'ok', 6000);
  }
  ltPaintPreview();
};


/* ── КАЛЕНДАР У НАШОМУ СТИЛІ ──
   «календар і час зроби в нашому стилі дизайну». Системний
   datetime-local у кожному браузері свій і з темою сторінки не
   дружить. Тут — склянна панель: місяць зі стрілками, дні (минулі
   недоступні), час годинами й хвилинами, і швидкі кнопки. Значення —
   той самий рядок 'YYYY-MM-DDTHH:mm' у поясі браузера, що й раніше. */
const LT_MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ltPad = n => String(n).padStart(2, '0');
const ltDtStr = d => d.getFullYear() + '-' + ltPad(d.getMonth() + 1) + '-' + ltPad(d.getDate()) + 'T' + ltPad(d.getHours()) + ':' + ltPad(d.getMinutes());
function ltDtLabel(v) {
  if (!v) return 'When switched on';
  const d = new Date(v);
  if (isNaN(d)) return 'When switched on';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + ltPad(d.getHours()) + ':' + ltPad(d.getMinutes());
}
let ltDtp = null;   // { y, m, d: Date|null, h, mi, anchor }

window.ltDtpOpen = function (btn) {
  const cur = ltCur.start ? new Date(ltCur.start) : null;
  const base = cur && !isNaN(cur) ? cur : new Date(Date.now() + 864e5);
  ltDtp = { y: base.getFullYear(), m: base.getMonth(), d: cur && !isNaN(cur) ? new Date(cur) : null,
            h: cur && !isNaN(cur) ? cur.getHours() : 0, mi: cur && !isNaN(cur) ? cur.getMinutes() : 0, anchor: btn };
  let el = document.getElementById('lt-dtp');
  if (!el) {
    el = document.createElement('div'); el.id = 'lt-dtp';
    document.body.appendChild(el);
    document.addEventListener('pointerdown', e => {
      const p = document.getElementById('lt-dtp');
      if (p && p.classList.contains('is-on') && !p.contains(e.target) && !(e.target.closest && e.target.closest('#lt-f-start'))) ltDtpClose();
    }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('#lt-dtp.is-on')) { e.stopPropagation(); ltDtpClose(); } }, true);
  }
  ltDtpPaint();
  el.classList.add('is-on');
  ltDtpPlace();
};
window.ltDtpClose = function () { const el = document.getElementById('lt-dtp'); if (el) el.classList.remove('is-on'); };

function ltDtpPlace() {
  const el = document.getElementById('lt-dtp'), btn = ltDtp && document.getElementById('lt-f-start');
  if (!el || !btn) return;
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  const r = btn.getBoundingClientRect();
  const w = el.offsetWidth, h = el.offsetHeight, vw = innerWidth / z, vh = innerHeight / z;
  let left = r.right / z - w, top = r.bottom / z + 8;
  if (top + h > vh - 8) top = r.top / z - h - 8;
  el.style.left = Math.max(8, Math.min(vw - w - 8, left)) + 'px';
  el.style.top = Math.max(8, top) + 'px';
}

function ltDtpPaint() {
  const el = document.getElementById('lt-dtp'); if (!el || !ltDtp) return;
  const { y, m, d, h, mi } = ltDtp;
  const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;                   // тиждень з понеділка
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let n = 1; n <= days; n++) {
    const dt = new Date(y, m, n);
    const past = dt < today;
    const sel = d && d.getFullYear() === y && d.getMonth() === m && d.getDate() === n;
    const isT = dt.getTime() === today.getTime();
    cells.push(`<button type="button" class="lt-dtp-d${sel ? ' is-sel' : ''}${isT ? ' is-today' : ''}" ${past ? 'disabled' : ''}
      onclick="ltDtpDay(${n})">${n}</button>`);
  }
  const canPrev = new Date(y, m, 1) > new Date(today.getFullYear(), today.getMonth(), 1);
  el.innerHTML = `
    <div class="lt-dtp-h">
      <button type="button" class="lt-dtp-nav" onclick="ltDtpMonth(-1)" ${canPrev ? '' : 'disabled'} aria-label="Previous month">‹</button>
      <b>${LT_MON[m]} ${y}</b>
      <button type="button" class="lt-dtp-nav" onclick="ltDtpMonth(1)" aria-label="Next month">›</button>
    </div>
    <div class="lt-dtp-w">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(x => `<span>${x}</span>`).join('')}</div>
    <div class="lt-dtp-g">${cells.join('')}</div>
    <div class="lt-dtp-t">
      <span class="lt-dtp-tl">Time</span>
      <div class="lt-dtp-spin"><button type="button" onclick="ltDtpStep('h',-1)">−</button><b>${ltPad(h)}</b><button type="button" onclick="ltDtpStep('h',1)">+</button></div>
      <span class="lt-dtp-colon">:</span>
      <div class="lt-dtp-spin"><button type="button" onclick="ltDtpStep('mi',-1)">−</button><b>${ltPad(mi)}</b><button type="button" onclick="ltDtpStep('mi',1)">+</button></div>
      <div class="lt-dtp-q">${[0, 6, 9, 12, 18].map(x => `<button type="button" class="${h === x && mi === 0 ? 'is-on' : ''}" onclick="ltDtpTime(${x})">${ltPad(x)}:00</button>`).join('')}</div>
    </div>
    <div class="lt-dtp-f">
      <button type="button" class="lt-dtp-l" onclick="ltDtpQuick('tomorrow')">Tomorrow 00:00</button>
      <button type="button" class="lt-dtp-l" onclick="ltDtpQuick('clear')">When switched on</button>
      <button type="button" class="lt-btn is-go lt-dtp-ok" onclick="ltDtpSave()" ${d ? '' : 'disabled'}>Set</button>
    </div>`;
}
window.ltDtpMonth = function (k) { const t = new Date(ltDtp.y, ltDtp.m + k, 1); ltDtp.y = t.getFullYear(); ltDtp.m = t.getMonth(); ltDtpPaint(); };
window.ltDtpDay = function (n) { ltDtp.d = new Date(ltDtp.y, ltDtp.m, n); ltDtpPaint(); };
window.ltDtpStep = function (k, s) {
  if (k === 'h') ltDtp.h = (ltDtp.h + s + 24) % 24;
  else ltDtp.mi = (ltDtp.mi + s * 5 + 60) % 60 - ((ltDtp.mi + s * 5 + 60) % 60) % 5;
  ltDtpPaint();
};
window.ltDtpTime = function (h) { ltDtp.h = h; ltDtp.mi = 0; ltDtpPaint(); };
window.ltDtpQuick = function (q) {
  if (q === 'clear') { ltCur.start = ''; ltDtpClose(); ltPaintLaunch(); return; }
  const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(0, 0, 0, 0);
  ltCur.start = ltDtStr(t); ltDtpClose(); ltPaintLaunch();
};
window.ltDtpSave = function () {
  if (!ltDtp.d) return;
  const t = new Date(ltDtp.d); t.setHours(ltDtp.h, ltDtp.mi, 0, 0);
  if (t.getTime() < Date.now()) { toast('That time has already passed — pick a later one.', 'warn'); return; }
  ltCur.start = ltDtStr(t); ltDtpClose(); ltPaintLaunch();
};


/* ── РЕДАКТОР ШАБЛОНУ ──
   «щоб коли я роблю template я міг редагувати його, типу що ми будемо
   копіювати, можливо щось там лишнє». Видно все, що піде в новий
   кабінет: кампанію, адсети, оголошення. Зайве — знімаєш галочку (воно
   зникає зі знімка після Save). Назви, бюджети, країни, вік — правиш.
   У оголошення є Post ID: вставив ID готового допису Сторінки, яку
   бачить кабінет, — оголошення робиться з нього, і режим розробки
   додатка тут не заважає (він блокує лише НОВІ дописи). */
let ltEd = null;
const ltMoney2 = cents => { const v = Number(cents) / 100; return v > 0 ? String(Math.round(v * 100) / 100) : ''; };
const ltCreativeKind = cr => !cr ? 'no creative'
  : cr.asset_feed_spec ? (cr.asset_feed_spec.optimization_type === 'LANGUAGE' ? 'languages' : 'dynamic creative') : (cr.effective_object_story_id || cr.object_story_id) ? 'post'
  : cr.object_story_spec ? 'creative description' : 'no creative';

/* Робоча копія, з якою працюють картки оголошень: у редакторі — знімок
   шаблону (ltEd.spec), у перегляді перед запуском — копія лише для цього
   запуску (ltCur.spec). Картка одна на обидва місця. */
let ltW = null, ltRepaintW = () => {};

window.ltEdit = function (id) {
  const r = ltRows.find(x => x.id === id); if (!r) return;
  ltEd = { r, spec: JSON.parse(JSON.stringify(r.spec || {})), off: new Set() };
  ltW = ltEd.spec; ltRepaintW = () => ltPaintEdit();
  ltPaintEdit();
};

/* Картка оголошення: назва, мови, свій креатив, URL-параметри, Post ID.
   offSet — множина вимкнених ('a'+i / 's'+i), toggle — що викликати на
   галочці; без них галочки немає. */
function ltAdCard(d, i, o) {
  const sets = ltW.adsets || [];
  const si = sets.findIndex(s2 => String(s2.id) === String(d.adset_id));
  const offA = o.off && o.off.has('a' + i);
  const on = !offA && !(o.off && o.off.has('s' + si));
  return `<div class="lt-ed-row${on ? '' : ' is-off'}">
      ${o.toggle ? `<label class="lt-ed-chk"><input type="checkbox" ${offA ? '' : 'checked'} onchange="${o.toggle}('a${i}', this.checked)"></label>` : '<span></span>'}
      <div class="lt-ed-main">
        <div class="lt-ed-line">
          <input class="lt-ed-in is-name" value="${ltEsc(d.name || '')}" oninput="ltW.ads[${i}].name=this.value" placeholder="Ad name">
          <button type="button" class="lt-md-btn" onclick="ltAdDup(${i})" title="Add a copy of this ad">Duplicate</button>
          <button type="button" class="lt-md-btn lt-del" onclick="ltAdDel(${i})" title="Delete this ad from the template (switching off only skips it)">Delete</button>
        </div>
        <div class="lt-ed-fields">
          <span class="lt-ed-meta">template creative: ${ltEsc(ltCreativeKind(d.creative))}${sets.length > 1 ? ' · in “' + ltEsc((sets[si] || {}).name || '?') + '”' : ''}</span>
        </div>
        ${ltCreoBlock(d, i, (ltW.ads || []).length)}
        <details class="lt-ed-more"><summary>Post ID instead (optional)</summary>
          <input class="lt-ed-in" value="${ltEsc(d.post_id || '')}" oninput="ltW.ads[${i}].post_id=this.value.trim()" placeholder="PAGEID_POSTID — a ready post the cabinet can use"></details>
      </div></div>`;
}
const ltNewId = () => 'new_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
window.ltAdDup = function (i) {
  const d = JSON.parse(JSON.stringify(ltW.ads[i]));
  d.id = ltNewId(); d.name = String(d.name || 'Ad') + ' copy';
  ltW.ads.push(d);
  ltRepaintW();
};
/* ВИДАЛИТИ, А НЕ ЛИШЕ ВИМКНУТИ. Галочка пропускає оголошення в цьому
   запуску / при збереженні; Delete прибирає його зі знімка зовсім. У
   редакторі шаблону зміна йде в базу з «Save» (як і решта правок), у
   попередньому перегляді — лише для цього запуску. Вимкнені позначки
   ('a'+індекс) після видалення зсуваються, щоб не перескочити на сусіда. */
window.ltAdDel = async function (i) {
  const d = (ltW && ltW.ads || [])[i]; if (!d) return;
  if (!await ask({ title: 'Delete this ad?', danger: true, ok: 'Delete', body: '“' + (d.name || 'Ad') + '” is removed from this list. In the template editor it is gone after Save.' })) return;
  ltW.ads.splice(i, 1);
  const off = ltW === (ltEd && ltEd.spec) ? ltEd.off : (ltW && ltW.off) || (ltCur && ltCur.off);
  if (off) {
    const next = new Set();
    off.forEach(k => {
      if (k[0] !== 'a') { next.add(k); return; }
      const n = Number(k.slice(1));
      if (n < i) next.add(k); else if (n > i) next.add('a' + (n - 1));
    });
    off.clear(); next.forEach(k => off.add(k));
  }
  ltRepaintW();
};
window.ltAdAdd = function (setIdx) {
  const set = (ltW.adsets || [])[setIdx]; if (!set) return;
  const like = (ltW.ads || []).find(d => String(d.adset_id) === String(set.id));
  const d = like ? JSON.parse(JSON.stringify(like)) : { creative: {} };
  d.id = ltNewId(); d.adset_id = set.id; d.name = 'New ad';
  delete d.post_id;
  ltW.ads.push(d);
  ltRepaintW();
};
window.ltSetDup = function (i) {
  const a = JSON.parse(JSON.stringify(ltW.adsets[i]));
  const oldId = String(a.id);
  a.id = ltNewId(); a.name = String(a.name || 'Ad set') + ' copy';
  ltW.adsets.push(a);
  // Оголошення адсету копіюються разом із ним.
  (ltW.ads || []).filter(d => String(d.adset_id) === oldId).forEach(d => {
    const c = JSON.parse(JSON.stringify(d)); c.id = ltNewId(); c.adset_id = a.id; ltW.ads.push(c);
  });
  ltRepaintW();
};

function ltPaintEdit() {
  const card = ltBox().querySelector('.lt-card');
  card.classList.remove('is-wide');
  const { r, spec, off } = ltEd;
  const c = spec.campaign || {}, sets = spec.adsets || [], ads = spec.ads || [];
  const cbo = Number(c.daily_budget) > 0;
  const cur = spec.currency || '';
  const setRow = (a, i) => {
    const t = a.targeting || {}, g = t.geo_locations || {};
    const on = !off.has('s' + i);
    return `<div class="lt-ed-row${on ? '' : ' is-off'}">
      <label class="lt-ed-chk"><input type="checkbox" ${on ? 'checked' : ''} onchange="ltEdToggle('s${i}', this.checked)"></label>
      <div class="lt-ed-main">
        <div class="lt-ed-line">
          <input class="lt-ed-in is-name" value="${ltEsc(a.name || '')}" oninput="ltEd.spec.adsets[${i}].name=this.value" placeholder="Ad set name">
          <button type="button" class="lt-md-btn" onclick="ltAdAdd(${i})" title="Add an ad into this ad set">+ Ad</button>
          <button type="button" class="lt-md-btn" onclick="ltSetDup(${i})" title="Copy this ad set with its ads">Duplicate</button>
        </div>
        <div class="lt-ed-fields">
          ${cbo ? '' : `<label><span>Budget/day ${ltEsc(cur)}</span><input class="lt-ed-in" inputmode="decimal" value="${ltMoney2(a.daily_budget)}" oninput="ltEdSet(${i},'budget',this.value)"></label>`}
          <label><span>Countries</span><input class="lt-ed-in" value="${ltEsc((g.countries || []).join(', '))}" oninput="ltEdSet(${i},'countries',this.value)"></label>
          <label><span>Age</span><span class="lt-ed-age"><input class="lt-ed-in" inputmode="numeric" value="${ltEsc(t.age_min || '')}" oninput="ltEdSet(${i},'age_min',this.value)" placeholder="18">–<input class="lt-ed-in" inputmode="numeric" value="${ltEsc(t.age_max || '')}" oninput="ltEdSet(${i},'age_max',this.value)" placeholder="65"></span></label>
          ${ltPlatBox(i, t)}
          <span class="lt-ed-meta">${ltEsc(String(a.optimization_goal || '').toLowerCase().replace(/_/g, ' '))}${a.promoted_object && a.promoted_object.custom_event_type ? ' · ' + ltEsc(String(a.promoted_object.custom_event_type).toLowerCase()) : ''}${a.is_dynamic_creative ? ' · dynamic creative (off in copies)' : ''}</span>
        </div>
      </div></div>`;
  };
  const adRow = (d, i) => ltAdCard(d, i, { off, toggle: 'ltEdToggle' });
  card.innerHTML = `<div class="lt-head"><div>
      <button type="button" class="lt-back-btn" onclick="ltPaintList()">← Templates</button>
      <h3>Edit template</h3>
      <p>What gets copied into a new cabinet. Untick what is not needed — it is dropped from the template on Save.</p></div>
      <div class="lt-head-r"><button type="button" class="lt-x" onclick="ltClose()" title="Close (Esc)">×</button></div></div>
    <div class="lt-ed-sec">Template</div>
    <div class="lt-form lt-ed-top">
      <label><span>Template name</span><input value="${ltEsc(r.name)}" oninput="ltEd.name=this.value"></label>
      <label><span>Geo</span><input value="${ltEsc(r.geo || '')}" oninput="ltEd.geo=this.value" maxlength="2"></label>
      <label><span>Campaign name</span><input value="${ltEsc(c.name || '')}" oninput="ltEd.spec.campaign.name=this.value"></label>
      ${cbo ? `<label><span>Budget/day ${ltEsc(cur)}</span><input inputmode="decimal" value="${ltMoney2(c.daily_budget)}" oninput="ltEdCamp(this.value)"></label>` : ''}
    </div>
    <div class="lt-ed-sec">Ad sets · ${sets.length}</div>
    ${sets.map(setRow).join('') || '<div class="lt-empty">No ad sets</div>'}
    <div class="lt-ed-sec">Ads · ${ads.length}</div>
    ${ads.map(adRow).join('') || '<div class="lt-empty">No ads</div>'}
    <div class="lt-foot">
      <span>${off.size ? off.size + ' item(s) will be dropped' : 'Saved into this template; campaigns already launched are not touched'}</span>
      <button type="button" class="lt-btn is-ghost" onclick="ltPaintList()">Cancel</button>
      <button type="button" class="lt-btn is-go" onclick="ltEdSave()">Save</button>
    </div>`;
}

window.ltEdToggle = function (k, on) { if (on) ltEd.off.delete(k); else ltEd.off.add(k); ltPaintEdit(); };
window.ltEdCamp = function (v) {
  const n = Number(String(v).replace(',', '.'));
  ltEd.spec.campaign.daily_budget = n > 0 ? String(Math.round(n * 100)) : ltEd.spec.campaign.daily_budget;
};
/* ПЛАТФОРМИ АДСЕТУ — як «Platforms» в Ads Manager. targeting.
   publisher_platforms; порожньо в шаблоні = Advantage+ (усі). Знята
   платформа забирає й свої позиції (instagram_positions…), інакше
   Facebook відмовить: позиція без платформи. Зняли всі — назад до «усіх». */
const LT_PLATS = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['audience_network', 'Audience Network'], ['messenger', 'Messenger'], ['whatsapp', 'WhatsApp'], ['threads', 'Threads']];
function ltPlatBox(i, t) {
  const pp = Array.isArray(t.publisher_platforms) && t.publisher_platforms.length ? t.publisher_platforms : null;
  return `<div class="lt-plat"><span>Platforms${pp ? '' : ' · all (Advantage+)'}</span><div>${LT_PLATS.map(([k, l]) =>
    `<label class="lt-plat-c"><input type="checkbox" ${!pp || pp.includes(k) ? 'checked' : ''} onchange="ltEdPlat(${i}, '${k}', this.checked)">${l}</label>`).join('')}</div></div>`;
}
window.ltEdPlat = function (i, k, on) {
  const a = ltEd.spec.adsets[i]; a.targeting = a.targeting || {};
  const t = a.targeting;
  let pp = Array.isArray(t.publisher_platforms) && t.publisher_platforms.length ? t.publisher_platforms.slice() : LT_PLATS.map(x => x[0]);
  pp = on ? [...new Set([...pp, k])] : pp.filter(x => x !== k);
  delete t[k + '_positions'];
  if (!pp.length || pp.length === LT_PLATS.length) { delete t.publisher_platforms; LT_PLATS.forEach(([x]) => { if (!pp.length) delete t[x + '_positions']; }); }
  else t.publisher_platforms = pp;
  ltPaintEdit();
};
window.ltEdSet = function (i, k, v) {
  const a = ltEd.spec.adsets[i];
  a.targeting = a.targeting || {};
  if (k === 'budget') { const n = Number(String(v).replace(',', '.')); if (n > 0) a.daily_budget = String(Math.round(n * 100)); }
  if (k === 'countries') {
    const list = String(v).split(/[\s,;]+/).map(x => x.toUpperCase()).filter(x => /^[A-Z]{2}$/.test(x));
    if (list.length) a.targeting.geo_locations = { countries: list };
  }
  if (k === 'age_min' || k === 'age_max') {
    const n = Math.round(Number(v));
    if (n >= 13 && n <= 65) a.targeting[k] = n; else if (!String(v).trim()) delete a.targeting[k];
  }
};

window.ltEdSave = async function () {
  const { r, spec, off } = ltEd;
  const keepSets = spec.adsets.filter((a, i) => !off.has('s' + i));
  if (!keepSets.length) { toast('Keep at least one ad set.', 'warn'); return; }
  const setIds = new Set(keepSets.map(a => String(a.id)));
  const keepAds = spec.ads.filter((d, i) => !off.has('a' + i) && setIds.has(String(d.adset_id)));
  const next = { ...spec, adsets: keepSets, ads: keepAds };
  const patch = { spec: next };
  if (ltEd.name !== undefined && String(ltEd.name).trim()) patch.name = String(ltEd.name).trim();
  if (ltEd.geo !== undefined) patch.geo = String(ltEd.geo).toUpperCase().trim().slice(0, 2) || null;
  const { error } = await sb.from('launch_templates').update(patch).eq('id', r.id);
  if (error) { toast('Not saved: ' + error.message, 'error'); return; }
  Object.assign(r, patch);
  toast('Template saved: ' + keepSets.length + ' ad set(s), ' + keepAds.length + ' ad(s)', 'ok');
  ltPaintList();
};


/* ── СВІЙ КРЕАТИВ ОГОЛОШЕННЯ ──
   «з пост айді щось треба придумати, це зайоб кожен раз створювати й
   витягувати айді». Відео чи картинку заливаєш ОДИН раз у шаблон (у
   сховище launch-media), поруч — текст, заголовок, посилання, кнопка. При
   кожному запуску fb-launch сама заливає файл у новий кабінет і робить
   справжнє оголошення на Сторінці цього кабінета. Текст і посилання
   спершу підставляються з креатива шаблону, якщо там вони були. */
const LT_CTA = ['INSTALL_MOBILE_APP', 'USE_APP', 'PLAY_GAME', 'DOWNLOAD', 'LEARN_MORE', 'SIGN_UP', 'GET_OFFER', 'SHOP_NOW', 'APPLY_NOW', 'CONTACT_US', 'BET_NOW', 'BOOK_TRAVEL', 'SUBSCRIBE', 'ORDER_NOW'];
function ltAdDefaults(d) {
  const cr = d.creative || {}, af = cr.asset_feed_spec || {}, o = cr.object_story_spec || {};
  const ld = o.link_data || {}, vd = o.video_data || {};
  return {
    text: (af.bodies && af.bodies[0] && af.bodies[0].text) || ld.message || vd.message || '',
    title: (af.titles && af.titles[0] && af.titles[0].text) || ld.name || vd.title || '',
    link: (af.link_urls && af.link_urls[0] && af.link_urls[0].website_url) || ld.link || (vd.call_to_action && vd.call_to_action.value && vd.call_to_action.value.link) || '',
    cta: (af.call_to_action_types && af.call_to_action_types[0]) || (vd.call_to_action && vd.call_to_action.type) || (ld.call_to_action && ld.call_to_action.type) || 'LEARN_MORE'
  };
}
function ltMd(i) {
  const d = ltW.ads[i];
  if (!d.media) d.media = ltAdDefaults(d);
  return d.media;
}
/* МОВИ ОГОЛОШЕННЯ (Languages у Ads Manager). «глянь, чи шаблон
   створився з мовами». Видно кожну мову з її текстом, заголовком і
   посиланням — їх можна правити; при запуску оголошення відтворюється
   мовним, а не одномовною копією. */
const ltIsLang = d => !!(d.creative && d.creative.asset_feed_spec && d.creative.asset_feed_spec.optimization_type === 'LANGUAGE');
function ltLangs(d) {
  const af = d.creative.asset_feed_spec;
  const rules = af.asset_customization_rules || [];
  const names = [];
  rules.slice().sort((a, b) => Number(!!b.is_default) - Number(!!a.is_default)).forEach(r => {
    const n = (r.body_label || r.title_label || r.link_url_label || {}).name;
    if (n && !names.includes(n)) names.push(n);
  });
  const of = (arr, n) => (arr || []).find(e => (e.adlabels || []).some(l => l.name === n));
  return names.map((n, k) => ({ n, def: k === 0 && rules.some(r => r.is_default),
    body: of(af.bodies, n), title: of(af.titles, n), link: of(af.link_urls, n) }));
}
function ltLangBlock(d, i) {
  if (!ltIsLang(d)) return '';
  const langs = ltLangs(d);
  window.__ltLang = window.__ltLang || {};
  window.__ltLang[i] = langs;
  return `<div class="lt-lang"><div class="lt-lang-h">Languages · ${langs.length} — kept on launch</div>
    ${langs.map((L, k) => `<div class="lt-lang-row">
      <span class="lt-lang-n">${ltEsc(L.n)}${L.def ? '<em>default</em>' : ''}</span>
      <input class="lt-ed-in" value="${ltEsc(L.body ? L.body.text : '')}" placeholder="Text" ${L.body ? '' : 'disabled'} oninput="__ltLang[${i}][${k}].body.text=this.value">
      <input class="lt-ed-in" value="${ltEsc(L.title ? L.title.text : '')}" placeholder="Headline" ${L.title ? '' : 'disabled'} oninput="__ltLang[${i}][${k}].title.text=this.value">
      <input class="lt-ed-in" value="${ltEsc(L.link ? L.link.website_url : '')}" placeholder="Link" ${L.link ? '' : 'disabled'} oninput="__ltLang[${i}][${k}].link.website_url=this.value.trim()">
      ${(() => { const lm = (d.lang_media || {})[L.n];
        return lm && (lm.path || lm.drive_id)
          ? `<span class="lt-lang-v" title="${ltEsc(lm.name || '')}">▶ ${ltEsc((lm.name || 'video').slice(0, 14))}<button type="button" onclick="ltLangDrop(${i}, '${ltEsc(L.n)}')" title="Remove">×</button></span>`
          : `<span class="lt-lang-vv"><label class="lt-lang-v is-up" title="Upload a separate video for ${ltEsc(L.n)}">+ video<input type="file" accept="video/*" hidden onchange="ltLangPick(${i}, '${ltEsc(L.n)}', this)"></label><button type="button" class="lt-lang-v is-up" onclick="lcPickFor(${i}, '${ltEsc(L.n)}')" title="Pick from the library">lib</button></span>`; })()}
    </div>`).join('')}</div>`;
}

function ltMediaBlock(d, i, total) {
  const m = d.media || ltAdDefaults(d);
  const lang = ltIsLang(d);
  const has = !!(m.path || m.drive_id);
  const file = has
    ? `<div class="lt-md-file"><span class="lt-md-ic">${m.kind === 'video' ? '▶' : '▣'}</span>
        <span class="lt-md-name">${m.drive_id ? '<em class="lt-md-drv">Drive</em>' : ''}${ltEsc(m.name || String(m.path || '').split('/').pop())}${m.size ? ' · ' + (m.size / 1048576).toFixed(1) + ' MB' : ''}</span>
        <label class="lt-md-btn">Replace<input type="file" accept="video/*,image/*" hidden onchange="ltMediaPick(${i}, this)"></label>
        <button type="button" class="lt-md-btn" onclick="lcPickFor(${i}, '')">From library</button>
        <button type="button" class="lt-md-btn" onclick="ltMediaDrop(${i})">Remove</button></div>`
    : `<label class="lt-md-up"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
        <span>${ltIsLang(d) ? 'Upload a video for all languages (optional)' : 'Upload video or image — CRM puts it into every new cabinet'}</span><input type="file" accept="video/*,image/*" hidden onchange="ltMediaPick(${i}, this)"></label>
      <button type="button" class="lt-md-btn lt-md-lib" onclick="lcPickFor(${i}, '')">or pick from the library</button>`;
  return `<div class="lt-md">
    ${file}
    <label class="lt-md-ut" title="{acc} — the cabinet ID, {pixel} — the pixel of the ad set (the cabinet’s own if it was swapped). Filled in at launch."><span>URL parameters <i class="lt-ut-h">{acc} {pixel}</i></span><input class="lt-ed-in" value="${ltEsc(d.url_tags !== undefined ? d.url_tags : ((d.creative || {}).url_tags || ''))}"
      oninput="ltW.ads[${i}].url_tags=this.value.trim()" placeholder="utm_source=fb&sub1={acc}&sub2={pixel}&sub3={{ad.id}}"></label>
    ${lang ? `<p class="lt-md-note">${has ? 'This video goes to every language.' : 'No video here — the template’s own videos are copied from its cabinet while that cabinet is alive. Upload one to be safe.'}</p>` : ''}
    <div class="lt-ed-fields"${lang ? ' hidden' : ''}>
      <label class="is-wide"><span>Text</span><input class="lt-ed-in" value="${ltEsc(m.text || '')}" oninput="ltMd(${i}).text=this.value"></label>
      <label><span>Headline</span><input class="lt-ed-in" value="${ltEsc(m.title || '')}" oninput="ltMd(${i}).title=this.value"></label>
      <label class="is-wide" title="{acc} — the cabinet ID, {pixel} — the pixel of the ad set. Filled in at launch, like in URL parameters."><span>Link <i class="lt-ut-h">{acc} {pixel}</i></span><input class="lt-ed-in" value="${ltEsc(m.link || '')}" oninput="ltMd(${i}).link=this.value.trim()" placeholder="https://pwa.example/?acc={acc}&px={pixel}"></label>
      <label><span>Button</span><select class="lt-ed-in" onchange="ltMd(${i}).cta=this.value">${(LT_CTA.includes(m.cta) || !m.cta ? LT_CTA : [m.cta, ...LT_CTA]).map(c =>
        `<option value="${c}"${(m.cta || 'LEARN_MORE') === c ? ' selected' : ''}>${c.replace(/_/g, ' ').toLowerCase()}</option>`).join('')}</select></label>
    </div>
    ${has && total > 1 ? `<button type="button" class="lt-md-all" onclick="ltMediaAll(${i})">Use this creative for all ${total} ads</button>` : ''}
  </div>`;
}

/* ══ КРЕАТИВ ОГОЛОШЕННЯ — таби мов ══
   «хочу щоб ти комфортніше це зробив з креативами в автозаливі»; «перший
   варіант ок, тільки без правої колонки превю». Кожна мова — свій таб, поля
   на всю ширину (нічого не обрізано), зліва відео, під ним дії. Перемикач
   «одне відео на всі мови»: увімкнено — файл d.media на всі мови; вимкнено —
   своє відео в табі кожної мови (d.lang_media). URL-параметри — з кнопками
   вставки макросів і підсвіткою {acc}/{pixel} та {{…}} Facebook. */
window.__ltTab = window.__ltTab || {};
window.__ltOne = window.__ltOne || {};
const LT_CTA_TXT = c => c.replace(/_/g, ' ').toLowerCase().replace(/^./, x => x.toUpperCase());
function ltLangFlag(n) {
  const cc = String(n || '').split(/[_-]/)[1] || '';
  return /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map(c => 127397 + c.charCodeAt(0))) : '🌐';
}
function ltUtHl(v) {
  return ltEsc(v).replace(/\{\{[^{}]+\}\}/g, t => `<span class="lt-tok is-fb">${t}</span>`)
    .replace(/(^|[^{])\{(acc|pixel)\}(?!\})/gi, (_m, pre, k) => `${pre}<span class="lt-tok">{${k}}</span>`);
}
window.ltUtIns = function (i, tok) {
  const el = document.getElementById('lt-ut-' + i);
  if (!el) return;
  const a = el.selectionStart != null ? el.selectionStart : el.value.length, b = el.selectionEnd != null ? el.selectionEnd : a;
  let v = el.value;
  const ins = (v && a === v.length && !/[&?]$/.test(v) && /=$/.test(tok) ? '&' : '') + tok;
  el.value = v.slice(0, a) + ins + v.slice(b);
  el.focus(); el.selectionStart = el.selectionEnd = a + ins.length;
  el.dispatchEvent(new Event('input'));
};
window.ltUtIn = function (i, el) {
  ltW.ads[i].url_tags = el.value.trim();
  const hl = el.parentNode.querySelector('.lt-cr-uthl');
  if (hl) { hl.innerHTML = ltUtHl(el.value); hl.hidden = !el.value.trim(); }
};
window.ltCreoOne = function (i, on) {
  const d = ltW.ads[i];
  if (on) { if (d.lang_media && Object.keys(d.lang_media).length && !confirm('Drop the separate videos of each language and use one video for all?')) { ltRepaintW(); return; }
    delete d.lang_media; delete __ltOne[i]; }
  else __ltOne[i] = false;
  ltRepaintW();
};
window.ltCreoCta = function (i, v) {
  const d = ltW.ads[i];
  if (ltIsLang(d)) d.creative.asset_feed_spec.call_to_action_types = [v];
  else ltMd(i).cta = v;
};
window.ltCreoCopyAll = function (i, k) {
  const ls = (window.__ltLang || {})[i] || [], L = ls[k];
  if (!L) return;
  ls.forEach((o, j) => {
    if (j === k) return;
    if (o.body && L.body) o.body.text = L.body.text;
    if (o.title && L.title) o.title.text = L.title.text;
    if (o.link && L.link) o.link.website_url = L.link.website_url;
  });
  ltRepaintW();
  toast('Text, headline and link copied to every language', 'ok', 2200);
};
const ltCnt = `this.closest('.lt-cr-f').querySelector('.lt-cr-cnt').textContent=this.value.length+' / 125'`;
function ltCreoThumb(f) {
  if (!f) return '';
  if (f.drive_id) return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(f.drive_id) + '&sz=w400';
  const r = (typeof lcRows !== 'undefined' ? lcRows : []).find(x => x.path === f.path);
  return r ? (lcUrls[r.kind === 'image' ? r.path : r.thumb_path] || '') : '';
}
function ltCreoBlock(d, i, total) {
  const lang = ltIsLang(d);
  const langs = lang ? ltLangs(d) : [];
  if (lang) { window.__ltLang = window.__ltLang || {}; window.__ltLang[i] = langs; }
  const k = Math.min(Number(__ltTab[i]) || 0, Math.max(0, langs.length - 1));
  const L = langs[k];
  const m = d.media || ltAdDefaults(d);
  const lm = d.lang_media || {};
  const one = !lang || (__ltOne[i] === false ? false : !Object.keys(lm).length);
  const per = lang && !one;
  const f0 = per ? lm[L.n] : m;
  const f = f0 && (f0.path || f0.drive_id) ? f0 : null;
  const la = per ? `'${ltEsc(L.n)}'` : `''`;
  const upAct = per ? `ltLangPick(${i}, ${la}, this)` : `ltMediaPick(${i}, this)`;
  const accept = per ? 'video/*' : 'video/*,image/*';
  const th = ltCreoThumb(f);
  const fname = f ? (f.name || String(f.path || '').split('/').pop()) : '';
  const slot = f
    ? `<div class="lt-cr-vid${th ? ' has-th' : ''}"${th ? ` style="background-image:url('${ltEsc(th)}')"` : ''}>
        <span class="lt-cr-pl">${f.kind === 'image' ? '▣' : '▶'}</span>
        <span class="lt-cr-vbt"><label title="Replace">⟳<input type="file" accept="${accept}" hidden onchange="${upAct}"></label><button type="button" title="Remove" onclick="${per ? `ltLangDrop(${i}, ${la})` : `ltMediaDrop(${i})`}">✕</button></span>
        <span class="lt-cr-cap"><span class="lt-md-name">${f.drive_id ? '<em class="lt-md-drv">Drive</em>' : ''}${ltEsc(fname)}</span>${f.size ? `<small>${(f.size / 1048576).toFixed(1)} MB</small>` : ''}</span></div>`
    : `<label class="lt-cr-vid is-empty"><input type="file" accept="${accept}" hidden onchange="${upAct}">
        <span class="lt-cr-up">↑</span><b>${per ? 'Video for ' + ltEsc(L.n) : 'Upload video or image'}</b>
        <small>${lang ? 'No file — the template’s own videos are copied from its cabinet while it is alive' : 'No file — the template’s creative (' + ltEsc(ltCreativeKind(d.creative)) + ') is used'}</small></label>`;
  const ctaCur = lang ? (((d.creative.asset_feed_spec || {}).call_to_action_types || [])[0] || '') : (m.cta || '');
  const ctaList = LT_CTA.includes(ctaCur) || !ctaCur ? LT_CTA : [ctaCur, ...LT_CTA];
  const ctaSel = `<select class="lt-ed-in" onchange="ltCreoCta(${i}, this.value)">${ctaList.map(c =>
    `<option value="${c}"${(ctaCur || 'LEARN_MORE') === c ? ' selected' : ''}>${LT_CTA_TXT(c)}</option>`).join('')}</select>`;
  const tx = lang ? (L.body ? L.body.text : '') : (m.text || '');
  const fld = lang
    ? { tx: `oninput="__ltLang[${i}][${k}].body.text=this.value;${ltCnt}" ${L.body ? '' : 'disabled'}`,
        ti: `value="${ltEsc(L.title ? L.title.text : '')}" oninput="__ltLang[${i}][${k}].title.text=this.value" ${L.title ? '' : 'disabled'}`,
        li: `value="${ltEsc(L.link ? L.link.website_url : '')}" oninput="__ltLang[${i}][${k}].link.website_url=this.value.trim()" ${L.link ? '' : 'disabled'}` }
    : { tx: `oninput="ltMd(${i}).text=this.value;${ltCnt}"`,
        ti: `value="${ltEsc(m.title || '')}" oninput="ltMd(${i}).title=this.value"`,
        li: `value="${ltEsc(m.link || '')}" oninput="ltMd(${i}).link=this.value.trim()"` };
  const ut = d.url_tags !== undefined && d.url_tags !== null ? String(d.url_tags) : String((d.creative || {}).url_tags || '');
  const tabs = lang ? `<div class="lt-cr-tabs">${langs.map((o, j) => `<button type="button" class="lt-cr-tab${j === k ? ' is-on' : ''}" onclick="__ltTab[${i}]=${j};ltRepaintW()">
        <span class="lt-cr-fl">${ltLangFlag(o.n)}</span><span class="lt-lang-n">${ltEsc(o.n)}</span>${o.def ? '<em>default</em>' : ''}${lm[o.n] ? '<i class="lt-cr-dot" title="own video"></i>' : ''}</button>`).join('')}
      <span class="lt-cr-sp"></span>
      <label class="lt-cr-sw"><input type="checkbox" ${one ? 'checked' : ''} onchange="ltCreoOne(${i}, this.checked)"><i></i>One video for all languages</label></div>` : '';
  return `<div class="lt-cr lt-md">
    ${tabs}
    <div class="lt-cr-body">
      ${slot}
      <div class="lt-cr-fs">
        <label class="lt-cr-f"><span>Primary text <em class="lt-cr-cnt">${tx.length} / 125</em></span><textarea class="lt-ed-in" rows="3" ${fld.tx}>${ltEsc(tx)}</textarea></label>
        <div class="lt-cr-2">
          <label class="lt-cr-f"><span>Headline</span><input class="lt-ed-in" ${fld.ti}></label>
          <label class="lt-cr-f"><span>Button</span>${ctaSel}</label>
        </div>
        <label class="lt-cr-f" title="{acc} — the cabinet ID, {pixel} — the pixel of the ad set. Filled in at launch."><span>Link <i class="lt-ut-h">{acc} {pixel}</i></span><input class="lt-ed-in" placeholder="https://pwa.example/?acc={acc}&px={pixel}" ${fld.li}></label>
        <div class="lt-cr-acts">
          <button type="button" class="lt-md-btn is-ac" onclick="lcPickFor(${i}, ${la})">▣ From library</button>
          <label class="lt-md-btn">↑ Upload<input type="file" accept="${accept}" hidden onchange="${upAct}"></label>
          ${lang && langs.length > 1 ? `<button type="button" class="lt-md-btn" onclick="ltCreoCopyAll(${i}, ${k})">Copy text to all languages</button>` : ''}
          ${f && !per && total > 1 ? `<button type="button" class="lt-md-btn" onclick="ltMediaAll(${i})">Use for all ${total} ads</button>` : ''}
        </div>
      </div>
    </div>
    <div class="lt-cr-ut">
      <div class="lt-cr-uth"><span>URL parameters</span><span class="lt-cr-sp"></span>${['{acc}', '{pixel}', '{{campaign.name}}', '{{adset.name}}', '{{ad.name}}', '{{placement}}'].map(t =>
        `<button type="button" class="lt-cr-ins" onclick="ltUtIns(${i}, '${t}')">+ ${t}</button>`).join('')}</div>
      <input id="lt-ut-${i}" class="lt-ed-in lt-cr-utin" value="${ltEsc(ut)}" oninput="ltUtIn(${i}, this)" placeholder="utm_source=fb&sub1={acc}&sub2={pixel}&sub3={{ad.id}}" spellcheck="false">
      <div class="lt-cr-uthl"${ut.trim() ? '' : ' hidden'}>${ltUtHl(ut)}</div>
    </div>
  </div>`;
}

window.ltMediaPick = async function (i, input) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  const kind = /^video\//.test(file.type) ? 'video' : /^image\//.test(file.type) ? 'image' : '';
  if (!kind) { toast('Pick a video or an image.', 'warn'); return; }
  if (file.size > 200 * 1048576) { toast('The file is over 200 MB — too big to keep in a template.', 'warn'); return; }
  const step = toastStep();
  step.say('Uploading ' + file.name + '…');
  try {
    const m = await ltUploadFile(file, kind);
    Object.assign(ltMd(i), { path: m.path, kind, name: m.name, size: m.size });
    step.done('Uploaded — press Save to keep it in the template', 'ok');
    ltRepaintW();
  } catch (e) {
    step.done('Not uploaded: ' + e.message, 'error');
  }
};
window.ltMediaDrop = function (i) {
  const m = ltMd(i); delete m.path; delete m.drive_id; delete m.kind; delete m.name; delete m.size;
  ltRepaintW();
};
window.ltMediaAll = function (i) {
  const src = ltMd(i);
  ltW.ads.forEach((d, k) => { if (k !== i) d.media = JSON.parse(JSON.stringify(src)); });
  ltRepaintW();
  toast('The same creative is now on every ad — press Save', 'ok', 2500);
};


/* Окреме відео під мову: «окремі відео під мови». Лежить у
   d.lang_media[мова]; при запуску іде саме цій мові. */
async function ltUploadFile(file, kind) {
  const ext = (file.name.split('.').pop() || (kind === 'video' ? 'mp4' : 'jpg')).toLowerCase().slice(0, 5);
  const path = String(currentTeam || 'team') + '/' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.' + ext;
  const { error } = await sb.storage.from('launch-media').upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(/bucket/i.test(error.message) ? 'storage is not set up — run LAUNCH_MEDIA.sql' : error.message);
  const meta = { path, kind, name: file.name, size: file.size };
  await lcRemember(meta, file);
  return meta;
}
window.ltLangPick = async function (i, lang, input) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  if (!/^video\//.test(file.type)) { toast('Pick a video for this language.', 'warn'); return; }
  const step = toastStep();
  step.say('Uploading the ' + lang + ' video…');
  try {
    const m = await ltUploadFile(file, 'video');
    const d = ltW.ads[i];
    d.lang_media = d.lang_media || {};
    d.lang_media[lang] = m;
    step.done(lang + ' video uploaded — press Save', 'ok');
    ltRepaintW();
  } catch (e) { step.done('Not uploaded: ' + e.message, 'error'); }
};
window.ltLangDrop = function (i, lang) {
  const d = ltW.ads[i];
  if (d.lang_media) delete d.lang_media[lang];
  ltRepaintW();
};


/* ══ БІБЛІОТЕКА КРЕАТИВІВ ══
   «Усі відео й картинки — в одному місці з прев'ю; вибирати їх, а не
   заливати знову». Кожне завантаження (шаблон, перегляд, мова) саме
   лягає в launch_creatives; для відео знімаємо кадр-мініатюру. Library —
   сітка з прев'ю, гео, мовою й тим, у скількох шаблонах креатив стоїть.
   «From library» біля кожного завантаження — вибір без повторної
   заливки. */
let lcRows = [], lcQ = '', lcKind = '', lcPick = null, lcUrls = {};
/* «я думав library це з гугл драйва підтягує». Головна вкладка —
   Google Drive команди: усі відео й картинки папки та підпапок (назва
   підпапки — зазвичай гео), прев'ю від самого Drive. Вибір ставить на
   оголошення посилання на файл Drive — при запуску fb-launch бере його
   звідти сама, через браузер нічого не качається. */
let lcSrc = 'drive', lcDrive = null, lcDriveErr = '';
/* «додати до Creative Analyzer, але щоб клікаючи на креатив відкривати
   прев'ю (і дивитись відео)». lcCa — бібліотеку відкрили з аналізатора:
   на картках цифри креативу, у прев'ю — перехід до нього. */
let lcCa = false;
/* Тег із аналізатора, по якому зараз фільтр бібліотеки ('' — усі). */
let lcTag = '';
/* «теги заховай так щоб відкривались як через фільтр»: список тегів —
   за іконкою-воронкою, а не рядком над сіткою. */
let lcTagOpen = false;
/* «а фільтр по гео ще» — у тому ж віконці, що й теги. */
let lcGeo = '';
const lcDriveOn = () => typeof teamDriveFolderId !== 'undefined' && !!teamDriveFolderId;
/* ШВИДКЕ ВІДКРИТТЯ. «нічого не змінилось, бачу що всерівно загружається
   все»: плитки вже малювались по 50, але ПЕРЕД першою плиткою вікно
   чекало, поки прочитається вся папка Drive — і так при кожному
   відкритті сторінки. Тепер:
     • список файлів (не самі файли) пам'ятаємо в браузері — вікно
       відкривається з нього одразу, а Drive перечитуємо у фоні й тихо
       оновлюємо список;
     • без збереженого списку — плитки з'являються, щойно відповіла
       перша папка, і доповнюються, поки відповідають решта. */
const LC_CACHE = () => 'lc_drive_' + (typeof teamDriveFolderId !== 'undefined' ? teamDriveFolderId : '');
const lcSortNew = list => list.filter(f => /^(video|image)\//.test(f.mimeType || ''))
  .sort((x, y) => String(y.modifiedTime || '').localeCompare(String(x.modifiedTime || '')));
let lcDriveBg = null;
function lcCacheRead() {
  try { const v = JSON.parse(localStorage.getItem(LC_CACHE()) || 'null'); return Array.isArray(v) ? v : null; } catch (e) { return null; }
}
function lcCacheWrite(list) {
  try { localStorage.setItem(LC_CACHE(), JSON.stringify(list.map(f => ({ id: f.id, name: f.name, mimeType: f.mimeType,
    size: f.size, modifiedTime: f.modifiedTime, folder: f.folder, path: f.path })))); } catch (e) {}
}
/* Перемалювати, лише якщо людина ще не гортала: інакше список під
   курсором стрибав би. Догорнув — нове побачить при наступному відкритті. */
function lcRepaintSoft() {
  const m = document.getElementById('lc-modal');
  if (!m || m.classList.contains('hidden') || lcSrc !== 'drive') return;
  const g = m.querySelector('.lc-grid');
  if (g && (g.scrollTop > 40 || lcShown > LC_PAGE)) {
    const c = m.querySelector('.lc-count'); if (c) c.textContent = c.textContent.replace(/of \d+/, 'of ' + (lcDrive || []).length);
    return;
  }
  const s = m.querySelector('.lc-search'), had = s && document.activeElement === s;
  lcPaint();
  if (had) { const n = m.querySelector('.lc-search'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }
}
function lcDriveFetch() {
  if (lcDriveBg) return lcDriveBg;
  let t = 0;
  lcDriveBg = driveWalkFiles('thumbnailLink,size,modifiedTime', '', part => {
    if (lcDrive && lcDrive.length && !lcDrive.partial) return;   // є збережений — не смикаємо
    lcDrive = lcSortNew(part); lcDrive.partial = true;
    clearTimeout(t); t = setTimeout(lcRepaintSoft, 120);
  }).then(all => {
    lcDrive = lcSortNew(all); lcDriveErr = '';
    lcCacheWrite(lcDrive);
    clearTimeout(t); lcRepaintSoft();
  }).catch(e => {
    if (!lcDrive || !lcDrive.length) { lcDrive = []; lcDriveErr = e.message || 'Google Drive error'; lcRepaintSoft(); }
  }).finally(() => { lcDriveBg = null; });
  return lcDriveBg;
}
async function lcDriveLoad(force) {
  if (lcDrive && !force) return;
  lcDriveErr = '';
  if (force) {
    if (typeof _driveTreeMemo !== 'undefined') _driveTreeMemo = null;   // «оновити» — і нові папки теж
    lcDrive = null;
    await lcDriveFetch();
    return;
  }
  const cached = lcCacheRead();
  if (cached && cached.length) { lcDrive = cached; lcDriveFetch(); return; }   // одразу, а свіже — у фоні
  /* Немає збереженого: чекаємо лише першу порцію, решта доїде сама. */
  await new Promise(res => {
    const iv = setInterval(() => { if ((lcDrive && lcDrive.length) || !lcDriveBg) { clearInterval(iv); res(); } }, 50);
    lcDriveFetch().finally(() => { clearInterval(iv); res(); });
  });
}

/* Кадр відео — на 1-й секунді, 480 px завширшки, JPEG. Не вийшло
   (кодек, CORS) — тихо без мініатюри: прев'ю буде значком. */
function lcThumb(file) {
  return new Promise(res => {
    try {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'metadata';
      const url = URL.createObjectURL(file);
      const done = b => { URL.revokeObjectURL(url); res(b); };
      v.onloadeddata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) / 2); } catch (e) { done(null); } };
      v.onseeked = () => {
        try {
          const w = 480, h = Math.round(w * (v.videoHeight || 270) / (v.videoWidth || 480));
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          c.getContext('2d').drawImage(v, 0, 0, w, h);
          c.toBlob(b => done(b), 'image/jpeg', .8);
        } catch (e) { done(null); }
      };
      v.onerror = () => done(null);
      setTimeout(() => done(null), 8000);
      v.src = url;
    } catch (e) { res(null); }
  });
}

async function lcRemember(meta, file) {
  try {
    let thumb = null;
    if (meta.kind === 'video' && file) {
      const b = await lcThumb(file);
      if (b) {
        const tp = meta.path.replace(/\.[^./]+$/, '') + '_thumb.jpg';
        const { error } = await sb.storage.from('launch-media').upload(tp, b, { contentType: 'image/jpeg', upsert: true });
        if (!error) thumb = tp;
      }
    }
    const row = { team_name: currentTeam, path: meta.path, kind: meta.kind, name: meta.name || null, size: meta.size || null, thumb_path: thumb };
    if (window.myUid) row.created_by = window.myUid;
    const { data } = await sb.from('launch_creatives').insert([row]).select().limit(1);
    if (data && data[0]) lcRows.unshift(data[0]);
  } catch (e) { /* бібліотека — зручність; завантаження без неї однаково працює */ }
}

async function lcLoad() {
  const { data, error } = await sb.from('launch_creatives').select('*').eq('team_name', currentTeam)
    .order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(/launch_creatives/.test(error.message) ? 'the library is not set up — run LAUNCH_CREATIVES.sql' : error.message);
  lcRows = data || [];
  // Прев'ю — підписаними посиланнями, однією пачкою.
  const paths = [...new Set(lcRows.map(r => r.kind === 'image' ? r.path : r.thumb_path).filter(Boolean))].filter(p => !lcUrls[p]);
  if (paths.length) {
    try {
      const { data: sg } = await sb.storage.from('launch-media').createSignedUrls(paths, 3600);
      (sg || []).forEach(x => { if (x && x.path && x.signedUrl) lcUrls[x.path] = x.signedUrl; });
    } catch (e) { /* без прев'ю */ }
  }
}

/* У скількох шаблонах стоїть файл: шукаємо його шлях у знімках. */
/* Знімки шаблонів рядками — ОДИН раз на малювання, а не на кожну плитку:
   на 400+ файлах Drive JSON.stringify усіх шаблонів для кожної плитки й
   гальмував відкриття бібліотеки. */
let lcSpecMemo = null;
const lcSpecs = () => (lcSpecMemo || (lcSpecMemo = (ltRows || []).map(r => JSON.stringify(r.spec || {}))));
const lcUsed = path => lcSpecs().filter(s => s.includes(path)).length;

function lcBox() {
  let el = document.getElementById('lc-modal');
  if (!el) {
    el = document.createElement('div'); el.id = 'lc-modal'; el.className = 'lt-modal lc-modal hidden';
    el.innerHTML = '<div class="lt-back" onclick="lcClose()"></div><div class="lt-card lc-card" role="dialog" aria-label="Creative library"></div>';
    document.body.appendChild(el);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.classList.contains('hidden') && !document.getElementById('lc-view')) { e.stopPropagation(); lcClose(); } }, true);
  }
  return el;
}
window.lcClose = function () { const el = document.getElementById('lc-modal'); if (el) el.classList.add('hidden'); lcPick = null; lcCa = false; };

window.lcOpen = async function (pick) {
  lcPick = pick || null;
  lcCa = false;
  if (!lcDriveOn() && lcSrc === 'drive') lcSrc = 'up';
  const el = lcBox(); el.classList.remove('hidden');
  el.querySelector('.lc-card').innerHTML = '<div class="lt-empty">Loading the library…</div>';
  /* Вкладка Drive не чекає списку «Uploaded» — він вантажиться поруч. */
  const up = lcLoad();
  if (lcSrc === 'drive') { up.catch(() => {}); await lcDriveLoad(); }
  else { try { await up; } catch (e) { el.querySelector('.lc-card').innerHTML = `<div class="lt-empty">${ltEsc(e.message)}</div>`; return; } }
  lcPaint();
};
window.lcDriveRefresh = async function () {
  const c = document.querySelector('#lc-modal .lc-grid'); if (c) c.innerHTML = '<div class="lt-empty">Reading Google Drive…</div>';
  await lcDriveLoad(true); lcPaint();
};
window.lcSrcSet = async function (k) {
  lcSrc = k;
  if (k === 'drive') { const c = document.querySelector('#lc-modal .lc-grid'); if (c) c.innerHTML = '<div class="lt-empty">Reading Google Drive…</div>'; await lcDriveLoad(); }
  lcPaint();
};
window.lcDriveChoose = function (id) {
  const f = (lcDrive || []).find(x => x.id === id); if (!f || !lcPick) return;
  const meta = { drive_id: f.id, kind: /^video\//.test(f.mimeType) ? 'video' : 'image', name: f.name, size: Number(f.size) || 0 };
  const { i, lang } = lcPick;
  if (lang) { const d = ltW.ads[i]; d.lang_media = d.lang_media || {}; d.lang_media[lang] = meta; }
  else { const m = ltMd(i); delete m.path; Object.assign(m, meta); }
  lcClose(); ltRepaintW();
  toast('Creative set from Google Drive: ' + f.name, 'ok', 2000);
};
/* Вибір для оголошення i (lang — для окремої мови). */
window.lcPickFor = function (i, lang) {
  lcOpen({ i, lang: lang || '', only: lang ? 'video' : '' });
};

function lcDriveTile(f) {
  const kind = /^video\//.test(f.mimeType) ? 'video' : 'image';
  const src = 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(f.id) + '&sz=w400';
  const used = lcUsed(f.id);
  const fid = ltEsc(f.id).replace(/'/g, '');
  return `<div class="lc-tile is-pick" onclick="${lcPick ? `lcDriveChoose('${fid}')` : `lcViewDrive('${fid}')`}">
    <div class="lc-prev"><img src="${ltEsc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">
      <span class="lc-noprev">${kind === 'video' ? '▶' : '▣'}</span>
      <span class="lc-kind">${kind === 'video' ? '▶ video' : 'image'}</span>
      ${f.folder ? `<span class="lc-folder" title="${ltEsc(f.path || f.folder)}">${ltEsc(f.path || f.folder)}</span>` : ''}
      ${lcPlayIco(kind)}
      ${lcPick ? `<button type="button" class="lc-eye" title="Preview" onclick="event.stopPropagation();lcViewDrive('${fid}')">${LC_EYE}</button>` : ''}</div>
    <div class="lc-meta">
      <div class="lc-name" title="${ltEsc(f.name)}">${ltEsc(f.name)}</div>
      ${lcCa ? lcCaLine(f.name) + lcTagChips(f.name) : `<div class="lc-sub">${f.size ? (Number(f.size) / 1048576).toFixed(1) + ' MB · ' : ''}${used ? 'in ' + used + ' template' + (used > 1 ? 's' : '') : 'not used yet'}</div>`}
    </div></div>`;
}

/* ПОРЦІЯМИ: спершу 50 найновіших, решта — коли догортаєш до кінця.
   «спочатку прогружай перші 50 нових, а старі пізніше». Обидва списки
   вже відсортовані від нових (Drive — modifiedTime, завантажені —
   created_at). Малювали все одразу: сотні плиток і сотні мініатюр. */
const LC_PAGE = 50;
let lcRowsNow = [], lcTileFn = null, lcShown = LC_PAGE, lcObs = null;
function lcGrid(rows, tile, empty) {
  lcSpecMemo = null;
  lcRowsNow = rows; lcTileFn = tile; lcShown = LC_PAGE;
  if (!rows.length) return empty;
  return rows.slice(0, lcShown).map(tile).join('')
    + (rows.length > lcShown ? '<div class="lc-more" id="lc-more">Loading more…</div>' : '');
}
function lcMoreWatch() {
  if (lcObs) { lcObs.disconnect(); lcObs = null; }
  const m = document.getElementById('lc-more');
  if (!m || typeof IntersectionObserver === 'undefined') return;
  lcObs = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) lcMore(); },
    { root: m.closest('.lc-grid') || null, rootMargin: '600px' });
  lcObs.observe(m);
}
window.lcMore = function () {
  const m = document.getElementById('lc-more'); if (!m || !lcTileFn) return;
  const next = lcRowsNow.slice(lcShown, lcShown + LC_PAGE);
  lcShown += next.length;
  m.insertAdjacentHTML('beforebegin', next.map(lcTileFn).join(''));
  if (lcShown >= lcRowsNow.length) { if (lcObs) lcObs.disconnect(); m.remove(); }
};

function lcPaint() {
  const card = document.querySelector('#lc-modal .lc-card'); if (!card) return;
  if (lcSrc === 'drive') return lcPaintDrive(card);
  const q = lcQ.toLowerCase();
  const kind = (lcPick && lcPick.only) || lcKind;
  const rows = lcRows.filter(r => (!kind || r.kind === kind)
    && (!q || [r.name, r.geo, r.lang].join(' ').toLowerCase().includes(q)));
  const tile = r => {
    const src = lcUrls[r.kind === 'image' ? r.path : r.thumb_path];
    const used = lcUsed(r.path);
    return `<div class="lc-tile is-pick" onclick="${lcPick ? `lcChoose(${Number(r.id)})` : `lcViewUp(${Number(r.id)})`}">
      <div class="lc-prev">${src ? `<img src="${ltEsc(src)}" alt="" loading="lazy">` : `<span class="lc-noprev">${r.kind === 'video' ? '▶' : '▣'}</span>`}
        <span class="lc-kind">${r.kind === 'video' ? '▶ video' : 'image'}</span>
        ${lcPlayIco(r.kind)}
        ${lcPick ? `<button type="button" class="lc-eye" title="Preview" onclick="event.stopPropagation();lcViewUp(${Number(r.id)})">${LC_EYE}</button>` : ''}</div>
      <div class="lc-meta">
        <div class="lc-name" title="${ltEsc(r.name || '')}">${ltEsc(r.name || r.path.split('/').pop())}</div>
        ${lcCa ? lcCaLine(r.name || r.path.split('/').pop()) : ''}
        <div class="lc-sub">${r.size ? (r.size / 1048576).toFixed(1) + ' MB · ' : ''}${used ? 'in ' + used + ' template' + (used > 1 ? 's' : '') : 'not used yet'}</div>
        ${lcPick ? '' : `<div class="lc-tags" onclick="event.stopPropagation()">
          <input class="lt-ed-in" value="${ltEsc(r.geo || '')}" placeholder="Geo" maxlength="2" onchange="lcSet(${Number(r.id)}, 'geo', this.value)">
          <input class="lt-ed-in" value="${ltEsc(r.lang || '')}" placeholder="Language" onchange="lcSet(${Number(r.id)}, 'lang', this.value)">
          <button type="button" class="lt-md-btn" onclick="lcDelete(${Number(r.id)})" title="Delete from the library">×</button></div>`}
        ${lcPick || !(r.geo || r.lang) ? (r.geo || r.lang ? `<div class="lc-sub">${ltEsc([r.geo, r.lang].filter(Boolean).join(' · '))}</div>` : '') : ''}
      </div></div>`;
  };
  card.innerHTML = `<div class="lt-head"><div><h3>${lcPick ? 'Pick a creative' : 'Creative library'}</h3>
      ${lcPick ? '<p>Click a creative — it goes on the ad without uploading again. The eye opens a preview.</p>' : ''}</div>
      <div class="lt-head-r"><button type="button" class="lt-x" onclick="lcClose()" title="Close (Esc)">×</button>
        <input class="lt-search lc-search" placeholder="Search name, geo, language…" value="${ltEsc(lcQ)}" oninput="lcQ=this.value;lcPaint();const s=document.querySelector('.lc-search');s.focus();s.setSelectionRange(s.value.length,s.value.length)"></div></div>
    <div class="lc-bar">
      ${lcSrcTabs()}
      ${lcPick && lcPick.only ? '' : ['', 'video', 'image'].map(k => `<button type="button" class="lc-f${lcKind === k ? ' is-on' : ''}" onclick="lcKind='${k}';lcPaint()">${k ? k + 's' : 'All'}</button>`).join('')}
      <label class="lt-md-btn lc-up">+ Upload<input type="file" accept="${lcPick && lcPick.only === 'video' ? 'video/*' : 'video/*,image/*'}" multiple hidden onchange="lcUpload(this)"></label>
      <span class="lc-count">${rows.length} of ${lcRows.length}</span>
    </div>
    <div class="lc-grid">${lcGrid(rows, tile, `<div class="lt-empty">${lcRows.length ? 'Nothing matches.' : 'Nothing here yet — upload a video or an image.'}</div>`)}</div>`;
  lcMoreWatch();
}

window.lcSet = async function (id, k, v) {
  const r = lcRows.find(x => x.id === id); if (!r) return;
  const val = k === 'geo' ? String(v).toUpperCase().trim().slice(0, 2) : String(v).trim().slice(0, 20);
  const { error } = await sb.from('launch_creatives').update({ [k]: val || null }).eq('id', id);
  if (error) { toast('Not saved: ' + error.message, 'error'); return; }
  r[k] = val || null;
};
window.lcDelete = async function (id) {
  const r = lcRows.find(x => x.id === id); if (!r) return;
  const used = lcUsed(r.path);
  if (!await ask({ title: 'Delete from the library?', danger: true, ok: 'Delete',
    body: '“' + (r.name || r.path) + '”' + (used ? '\n\nIt is used in ' + used + ' template(s) — launches from them will lose this creative.' : '') })) return;
  const { error } = await sb.from('launch_creatives').delete().eq('id', id);
  if (error) { toast('Not deleted: ' + error.message, 'error'); return; }
  if (!used) { try { await sb.storage.from('launch-media').remove([r.path].concat(r.thumb_path ? [r.thumb_path] : [])); } catch (e) {} }
  lcRows = lcRows.filter(x => x.id !== id);
  lcPaint();
};
window.lcUpload = async function (input) {
  const files = [...(input.files || [])];
  input.value = '';
  if (!files.length) return;
  const step = toastStep();
  let n = 0;
  for (const f of files) {
    const kind = /^video\//.test(f.type) ? 'video' : /^image\//.test(f.type) ? 'image' : '';
    if (!kind || f.size > 200 * 1048576) continue;
    step.say('Uploading ' + f.name + ' (' + (n + 1) + '/' + files.length + ')…');
    try { await ltUploadFile(f, kind); n++; } catch (e) { toast('Not uploaded: ' + f.name + ' — ' + e.message, 'error'); }
  }
  step.done(n + ' file(s) added to the library', n ? 'ok' : 'error');
  try { await lcLoad(); } catch (e) {}
  lcPaint();
};
window.lcChoose = function (id) {
  const r = lcRows.find(x => x.id === id); if (!r || !lcPick) return;
  const meta = { path: r.path, kind: r.kind, name: r.name || r.path.split('/').pop(), size: r.size || 0 };
  const { i, lang } = lcPick;
  if (lang) {
    const d = ltW.ads[i];
    d.lang_media = d.lang_media || {};
    d.lang_media[lang] = meta;
  } else Object.assign(ltMd(i), meta);
  lcClose();
  ltRepaintW();
  toast('Creative set: ' + meta.name, 'ok', 2000);
};

/* ══ ПРЕВ'Ю: ВІДЕО ГРАЄ, КАРТИНКА НА ВЕСЬ ЕКРАН ══
   Те саме вікно, що й у картці креатива в аналізаторі (dv-modal), але
   з рядком під кадром: назва, цифри креативу й «Open in Creative
   Analyzer». Drive грає своїм плеєром (/preview), завантажене —
   звичайним <video> за підписаним посиланням. */
const LC_EYE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.9"/></svg>';
const lcPlayIco = kind => kind === 'video' ? '<span class="lc-play" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M5.5 3.6v8.8L12.4 8z" fill="currentColor"/></svg></span>' : '';

/* Цифри креативу з аналізатора — за весь час. Файл «KG_JS_674_1 -v2.mp4»
   належить креативу kg_js_674_1: те саме правило, що й у «Not
   launched» (crFileCid). */
let lcCaMap = null;
function lcCaStats() {
  if (lcCaMap) return lcCaMap;
  const m = {};
  (window.creativesRawData || []).forEach(d => {
    const cid = String(d.cid || '').trim().toLowerCase();
    if (!cid) return;
    const o = m[cid] || (m[cid] = { cid: String(d.cid).trim(), s: 0, i: 0, r: 0, d: 0 });
    o.s += Number(d.spend) || 0; o.i += Number(d.installs) || 0;
    o.r += Number(d.regs) || 0; o.d += Number(d.deps) || 0;
  });
  return (lcCaMap = m);
}
function lcCaOf(name) {
  const m = lcCaStats();
  const cid = typeof crFileCid === 'function' ? crFileCid(name, new Set(Object.keys(m)))
    : String(name).replace(/\.[^.]+$/, '').trim().toLowerCase();
  return cid && m[cid] ? m[cid] : null;
}
function lcCaLine(name) {
  const o = lcCaOf(name);
  if (!o) return '<div class="lc-sub lc-ca is-cold">never launched</div>';
  return `<div class="lc-sub lc-ca"><b>$${Math.round(o.s).toLocaleString()}</b> · ${o.i} inst · ${o.r} reg · <b class="${o.d ? 'is-dep' : ''}">${o.d} dep</b>${
    o.d ? ' · CPA $' + Math.round(o.s / o.d) : ''}</div>`;
}

/* ТЕГИ КРЕАТИВУ — ті самі, що в Creative Analyzer (crTags). */
function lcTagsOf(name) {
  const o = lcCaOf(name);
  return o && typeof crTagsOf === 'function' ? crTagsOf(o.cid) : [];
}
function lcTagChips(name) {
  const t = lcTagsOf(name);
  if (!t.length) return '';
  return `<div class="lc-tagrow">${t.slice(0, 3).map(x => `<span class="lc-tag">${ltEsc(x)}</span>`).join('')}${
    t.length > 3 ? `<span class="lc-tag is-more">+${t.length - 3}</span>` : ''}</div>`;
}
/* Теги, що стоять хоч на одному файлі папки, — від найчастішого. */
function lcTagList() {
  const n = {};
  (lcDrive || []).forEach(f => lcTagsOf(f.name).forEach(t => { n[t] = (n[t] || 0) + 1; }));
  return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
}

/* ГЕО ФАЙЛУ. Підпапка Drive — зазвичай і є гео («KG»); нема — гео
   креативу з аналізатора; нема й там — дві літери на початку назви
   («KG_JS_674.mp4»). */
function lcGeoOf(f) {
  const fo = String(f.folder || '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(fo)) return fo;
  const o = lcCaOf(f.name);
  if (o) {
    const d = (window.creativesRawData || []).find(x => String(x.cid || '').trim().toLowerCase() === o.cid.toLowerCase() && x.geo);
    if (d && /^[a-z]{2}$/i.test(String(d.geo).trim())) return String(d.geo).trim().toUpperCase();
  }
  const m = String(f.name || '').match(/^([A-Za-z]{2})(?=[_\-\s.])/);
  return m ? m[1].toUpperCase() : '';
}
function lcGeoList() {
  const n = {};
  (lcDrive || []).forEach(f => { const g = lcGeoOf(f); if (g) n[g] = (n[g] || 0) + 1; });
  return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
}

function lcViewer(media, name) {
  lcViewClose();
  const o = lcCaOf(name);
  const wrap = document.createElement('div');
  wrap.id = 'lc-view'; wrap.className = 'dv-modal lc-view';
  wrap.onclick = e => { if (e.target === wrap) lcViewClose(); };
  wrap.innerHTML = `<div class="dv-box">
      <button type="button" class="dv-x" title="Close (Esc)" onclick="lcViewClose()">&times;</button>
      <div class="dv-frame lc-view-frame">${media}</div>
      <div class="lc-view-foot">
        <span class="lc-view-name" title="${ltEsc(name)}">${ltEsc(name)}</span>
        ${lcCa ? lcTagsOf(name).map(x => `<span class="lc-tag">${ltEsc(x)}</span>`).join('') : ''}
        ${o ? `<span class="lc-view-st">$${Math.round(o.s).toLocaleString()} spend · ${o.i} inst · ${o.r} reg · ${o.d} dep${o.d ? ' · CPA $' + Math.round(o.s / o.d) : ''}</span>
          ${typeof selectCreative === 'function' ? `<button type="button" class="lc-view-go" onclick="lcGoCreative('${ltEsc(o.cid).replace(/'/g, '')}')">Open in Creative Analyzer →</button>` : ''}`
          : '<span class="lc-view-st">never launched</span>'}
      </div></div>`;
  document.body.appendChild(wrap);
  document.addEventListener('keydown', lcViewEsc, true);
}
function lcViewEsc(e) { if (e.key === 'Escape') { e.stopPropagation(); lcViewClose(); } }
window.lcViewClose = function () {
  document.removeEventListener('keydown', lcViewEsc, true);
  const v = document.getElementById('lc-view');
  if (v) { v.querySelectorAll('video').forEach(x => { try { x.pause(); } catch (e) {} }); v.remove(); }
};
window.lcViewDrive = function (id) {
  const f = (lcDrive || []).find(x => x.id === id);
  const name = f ? f.name : id;
  const media = f && /^image\//.test(f.mimeType)
    ? `<img src="https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w2000" alt="" referrerpolicy="no-referrer">`
    : `<iframe src="https://drive.google.com/file/d/${encodeURIComponent(id)}/preview" allow="autoplay" allowfullscreen></iframe>`;
  lcViewer(media, name);
};
window.lcViewUp = async function (id) {
  const r = lcRows.find(x => x.id === id); if (!r) return;
  const name = r.name || r.path.split('/').pop();
  let url = r.kind === 'image' ? lcUrls[r.path] : '';
  if (!url) {
    try {
      const { data } = await sb.storage.from('launch-media').createSignedUrl(r.path, 3600);
      url = data && data.signedUrl;
    } catch (e) { url = ''; }
  }
  if (!url) { toast('Could not open the file', 'error'); return; }
  lcViewer(r.kind === 'video'
    ? `<video src="${ltEsc(url)}" controls autoplay playsinline></video>`
    : `<img src="${ltEsc(url)}" alt="">`, name);
};
window.lcGoCreative = function (cid) {
  lcViewClose(); lcClose();
  try { if (typeof navGo === 'function') navGo('creatives'); } catch (e) {}
  selectCreative(cid);
  document.getElementById('creative-analyzer-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
/* З аналізатора: бібліотека для перегляду, з цифрами на картках. */
window.lcOpenCA = async function () {
  lcCaMap = null; lcTag = ''; lcGeo = ''; lcTagOpen = false;
  /* З аналізатора — лише Drive: «uploaded також приховай». */
  if (lcDriveOn()) lcSrc = 'drive';
  await lcOpen();
  lcCa = true;
  lcPaint();
};

function lcSrcTabs() {
  return `<div class="lc-src">
    <button type="button" class="${lcSrc === 'drive' ? 'is-on' : ''}" onclick="lcSrcSet('drive')" ${lcDriveOn() ? '' : 'disabled title="Connect Google Drive in Settings → Integrations"'}>Google Drive</button>
    <button type="button" class="${lcSrc === 'up' ? 'is-on' : ''}" onclick="lcSrcSet('up')">Uploaded</button></div>`;
}
function lcPaintDrive(card) {
  const q = lcQ.toLowerCase();
  const kind = (lcPick && lcPick.only) || lcKind;
  const all = lcDrive || [];
  const rows = all.filter(f => (!kind || f.mimeType.startsWith(kind + '/'))
    && (!lcCa || !lcTag || lcTagsOf(f.name).includes(lcTag))
    && (!lcCa || !lcGeo || lcGeoOf(f) === lcGeo)
    && (!q || (f.name + ' ' + (f.path || f.folder || '') + ' ' + (lcCa ? lcTagsOf(f.name).join(' ') : '')).toLowerCase().includes(q)));
  const tags = lcCa ? lcTagList() : [];
  const geos = lcCa ? lcGeoList() : [];
  const fOn = !!(lcTag || lcGeo);
  const chip = (cur, v, set) => `<button type="button" class="lc-f lc-tf${cur === v ? ' is-on' : ''}"
      onclick="${set}=decodeURIComponent('${encodeURIComponent(v)}');lcTagOpen=false;lcPaint()">${v ? ltEsc(v) : 'All'}</button>`;
  card.innerHTML = `<div class="lt-head"><div><h3>${lcPick ? 'Pick a creative' : 'Creative library'}</h3>
      ${lcPick ? '<p>Click a file — CRM takes it straight from Google Drive at launch. The eye opens a preview.</p>' : ''}</div>
      <div class="lt-head-r"><button type="button" class="lt-x" onclick="lcClose()" title="Close (Esc)">×</button>
        <input class="lt-search lc-search" placeholder="${lcCa ? 'Search name, folder, tag…' : 'Search name or folder…'}" value="${ltEsc(lcQ)}" oninput="lcQ=this.value;lcPaint();const s=document.querySelector('.lc-search');s.focus();s.setSelectionRange(s.value.length,s.value.length)"></div></div>
    <div class="lc-bar">
      ${lcCa ? '' : lcSrcTabs()}
      ${lcPick && lcPick.only ? '' : ['', 'video', 'image'].map(k => `<button type="button" class="lc-f${lcKind === k ? ' is-on' : ''}" onclick="lcKind='${k}';lcPaint()">${k ? k + 's' : 'All'}</button>`).join('')}
      ${tags.length || geos.length ? `<span class="lc-tagwrap"><button type="button" class="lc-filt${fOn ? ' is-on' : ''}${lcTagOpen ? ' is-open' : ''}"
          onclick="lcTagOpen=!lcTagOpen;lcPaint()" title="${fOn ? ltEsc([lcGeo, lcTag].filter(Boolean).join(' · ')) : 'Filter by geo or tag'}" aria-label="Filter"><svg viewBox="0 0 16 16"
          aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path
          d="M2.2 3h11.6L9.4 8.4v4.2l-2.8 1.4V8.4z"/></svg><i class="lc-filt-dot"></i></button>
        ${lcTagOpen ? `<div class="lc-tagpop">${geos.length ? `<p class="lc-tagbar-h">Geo</p><div class="lc-tagpop-in lc-geopop">${['', ...geos].map(g => chip(lcGeo, g, 'lcGeo')).join('')}</div>` : ''}${
            tags.length ? `<p class="lc-tagbar-h${geos.length ? ' is-2' : ''}">Tags</p><div class="lc-tagpop-in">${['', ...tags].map(t => chip(lcTag, t, 'lcTag')).join('')}</div>` : ''}${
            fOn ? `<button type="button" class="lc-fclear" onclick="lcTag='';lcGeo='';lcTagOpen=false;lcPaint()">Clear filter</button>` : ''}</div>` : ''}</span>` : ''}
      <button type="button" class="lt-md-btn" onclick="lcDriveRefresh()" title="Read the Drive folder again">↻</button>
      <span class="lc-count">${rows.length} of ${all.length}</span>
    </div>
    <div class="lc-grid">${lcDriveErr ? `<div class="lt-empty">Google Drive: ${ltEsc(lcDriveErr)}</div>`
      : lcGrid(rows, lcDriveTile, `<div class="lt-empty">${all.length ? 'Nothing matches.' : 'No videos or images in the Drive folder.'}</div>`)}</div>`;
  lcMoreWatch();
}
