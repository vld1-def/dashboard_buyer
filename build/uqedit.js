/* ═══════════ УНІКАЛІЗАТОР: НАКЛАДАННЯ, КІНЦІВКИ, БІБЛІОТЕКА ═══════════

   «хочу додати іконку в якесь місце на відео» + «бібліотека хуків та
   кінцівок».

   НАКЛАДАННЯ. Картинка (PNG з прозорістю — іконка, плашка, лого)
   ставиться мишкою на кадр першого відео: позиція й ширина — частками
   кадру, тож та сама іконка стане на те саме місце в будь-якому розмірі.
   Можна задати, з якої по яку секунду вона видна, і прозорість. «Jitter»
   зсуває її в кожній копії на кілька пікселів — копії відрізняються й
   цим.

   КІНЦІВКИ. Відео або картинка, що приклеюється в кінець. Кілька
   кінцівок — чергуються по копіях: v1 — перша, v2 — друга…

   ХУКИ. Поля хука (колишній «Cover frame») стоять у рядку Hook — бібліотека лише
   підставляє туди збережений файл, щоб не вантажити його щоразу.

   ЯК ЦЕ ПРАЦЮЄ. Основний прохід (унікалізація, склейка з хуком) не
   чіпаємо. Накладання й кінцівка — другим проходом ffmpeg по вже готовій
   копії, і лише коли вони задані. Метадані другий прохід переносить з
   першого (-map_metadata 0), тож вибір у «Metadata» не губиться.

   БІБЛІОТЕКА. Файли — у сховищі launch-media (папка команди, uq/…),
   опис — у таблиці uq_clips (UQ_CLIPS.sql). ══════════════════════════ */

let uqOv = [];      // { id, name, data, url, x, y, w, from, to, op, jit }
let uqEnds = [];    // { id, name, data, ext, kind, url, dur }
const UQ_END_IMG_SEC = 1.5;   // скільки стоїть картинка-кінцівка

const uqEsc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uqId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

window.uqPostNeeded = () => uqOv.length > 0 || uqEnds.length > 0 || !!(typeof uqFx !== 'undefined' && uqFx);

/* ── блок у вікні ── */
/* STRENGTH = NONE: «якщо я хочу тільки хук накинути — щоб не унікалізувало
   (не використовувало параметри)». Варіант None у Strength: параметри
   (кроп, колір, fps, зерно…) не застосовуються зовсім, блок параметрів
   приглушено; хук, накладання й метадані працюють як завжди. */
function uqNoneMount() {
  const sel = document.getElementById('uq-strength');
  if (sel && !sel.querySelector('option[value="none"]')) {
    const o = document.createElement('option'); o.value = 'none'; o.textContent = 'None — no changes';
    sel.insertBefore(o, sel.firstChild);
    sel.addEventListener('change', uqNonePaint);
  }
  if (!window.__uqNoneWrapped && typeof uqPickParams === 'function') {
    const pick0 = uqPickParams;
    window.uqPickParams = function () { return uqIsNone() ? {} : pick0.apply(this, arguments); };
    window.__uqNoneWrapped = true;
  }
  uqNonePaint();
}
const uqIsNone = () => (document.getElementById('uq-strength') || {}).value === 'none';
function uqNonePaint() {
  const box = document.getElementById('uq-params'); if (!box) return;
  const none = uqIsNone();
  box.classList.toggle('uq-none', none);
  let n = document.getElementById('uq-none-note');
  if (none && !n) { n = document.createElement('div'); n.id = 'uq-none-note'; n.className = 'uq-none-note';
    n.textContent = 'Strength: None — the video is not changed (no crop, colour, fps, grain…). Only the hook, overlays and metadata are applied.';
    box.parentNode.insertBefore(n, box); }
  if (!none && n) n.remove();
}

function uqExtraMount() {
  uqNoneMount();
  if (document.getElementById('uq-extra')) return;
  const params = document.getElementById('uq-params');
  if (!params || !params.parentNode) return;
  const box = document.createElement('div');
  box.id = 'uq-extra';
  box.className = 'uqx';
  params.parentNode.insertBefore(box, params);
  uqExtraPaint();
}

/* «cover frame видали і інпути перемісти в рядок з хуком, бо навіщо нам
   окремі рядки». Cover frame і Hook — одне й те саме: Library в рядку
   Hook клала файл саме в Cover frame. Тепер окремого рядка Cover frame
   немає, а його поля (файл, Hold, шматок, звук, хвіст, Remove) живуть у
   рядку Hook. Переносимо ЖИВІ вузли, не копії: ids і обробники ті самі,
   тож уся логіка хука (uqCoverPick, uqRun) не змінилась. Блок
   перемальовується щоразу — тому вузол спершу знімаємо, потім вертаємо. */
let uqCoverBox = null;
function uqCoverGrab() {
  if (uqCoverBox) return uqCoverBox;
  const inp = document.getElementById('uq-cover');
  if (!inp) return null;
  const box = inp.parentElement;
  const title = box.firstElementChild;
  if (title && !title.querySelector('input,select,button')) title.remove();
  box.removeAttribute('style');
  box.className = 'uqx-cover';
  uqCoverBox = box;
  return box;
}

function uqExtraPaint() {
  const box = document.getElementById('uq-extra');
  if (!box) return;
  const cov = uqCoverGrab();
  if (cov && cov.parentNode) cov.parentNode.removeChild(cov);
  const chip = (it, kind) => `<span class="uqx-chip">
      ${it.kind === 'video' ? '<i class="uqx-v">▶</i>' : `<img src="${uqEsc(it.url)}" alt="">`}
      <b title="${uqEsc(it.name)}">${uqEsc(it.name)}</b>
      ${kind === 'ov' ? `<button type="button" title="Position, size, time" onclick="uqOvEdit('${it.id}')">✎</button>` : ''}
      <button type="button" title="Remove" onclick="${kind === 'ov' ? 'uqOvDrop' : 'uqEndDrop'}('${it.id}')">×</button></span>`;
  box.innerHTML = `
    <div class="uqx-row">
      <div class="uqx-h"><b>Overlays</b></div>
      <div class="uqx-list">${uqOv.map(o => chip(o, 'ov')).join('') || '<em>none</em>'}</div>
      <div class="uqx-acts">
        <label class="uqx-btn">+ Image<input type="file" accept="image/png,image/webp,image/jpeg" hidden onchange="uqOvAdd(this)"></label>
        <button type="button" class="uqx-btn" onclick="uqLibOpen('overlay')">Library</button>
      </div>
    </div>
    ${/* «тоді ending видали тоже не потрібна штука». Рядка кінцівок
         немає; uqEnds лишається порожнім, тож другий прохід ffmpeg іде
         лише заради накладань. Хвіст хука («+ хвіст у кінець») — це
         інше, він у рядку Hook. */ ''}
    <div class="uqx-row uqx-hook">
      <div class="uqx-h"><b>Hook</b></div>
      <div class="uqx-list" id="uqx-hook-slot"></div>
      <div class="uqx-acts">
        <button type="button" class="uqx-btn" onclick="uqLibOpen('hook')">Library</button>
        ${typeof uqCover !== 'undefined' && uqCover ? '<button type="button" class="uqx-btn" onclick="uqHookSave()">Save to library</button>' : ''}
      </div>
    </div>
    <div class="uqx-row uqx-fx">
      <div class="uqx-h"><b>Effect</b></div>
      <div class="uqx-list">${uqFx ? `<span class="uqx-chip uqx-fxchip" onclick="uqFxOpen()" title="${uqEsc(uqFx.name)} — click to edit">
        <i class="uqx-v">✦</i><b>${uqEsc(uqFx.name.replace(/\.\w+$/, ''))}</b>
        <span class="uqx-tag">${uqFxN(uqFx).toFixed(1)} s</span>
        <span class="uqx-tag">video ${uqFx.start ? 'from ' + uqFx.start.toFixed(1) + ' s' : 'from start'}</span>
        <span class="uqx-tag">${({ none: 'full frame', green: 'no green', black: 'no black' })[uqFxKey(uqFx)] || ''}</span>
        <button type="button" title="Remove" onclick="event.stopPropagation();uqFxDrop()">×</button></span>` : '<em>none</em>'}</div>
      <div class="uqx-acts"><button type="button" class="uqx-btn" onclick="uqFxOpen()">${uqFx ? 'Edit' : '+ Add'}</button></div>
    </div>`;
  const slot = document.getElementById('uqx-hook-slot');
  if (slot && cov) slot.appendChild(cov);
}

/* ── файли ── */
async function uqFileBytes(file) { return new Uint8Array(await file.arrayBuffer()); }
function uqVideoDur(url) {
  return new Promise(res => {
    const v = document.createElement('video');
    v.preload = 'metadata'; v.muted = true;
    const done = d => res(Number.isFinite(d) && d > 0 ? d : 0);
    v.onloadedmetadata = () => done(v.duration);
    v.onerror = () => done(0);
    setTimeout(() => done(0), 6000);
    v.src = url;
  });
}

window.uqOvAdd = async function (input, fromLib) {
  const f = fromLib || (input.files && input.files[0]);
  if (input) input.value = '';
  if (!f) return;
  const o = { id: uqId(), name: f.name, data: await uqFileBytes(f),
              url: URL.createObjectURL(f), x: 0.62, y: 0.06, w: 0.3, from: '', to: '', op: 1, jit: true };
  uqOv.push(o);
  uqExtraPaint();
  if (!fromLib) uqLibSave('overlay', f).catch(() => {});
  uqOvEdit(o.id);
};
window.uqOvDrop = function (id) {
  const o = uqOv.find(x => x.id === id);
  if (o) { try { URL.revokeObjectURL(o.url); } catch (e) {} }
  uqOv = uqOv.filter(x => x.id !== id);
  uqExtraPaint();
};
window.uqEndAdd = async function (input, fromLib) {
  const f = fromLib || (input.files && input.files[0]);
  if (input) input.value = '';
  if (!f) return;
  const kind = /^video\//.test(f.type) || /\.(mp4|mov|webm|m4v)$/i.test(f.name) ? 'video' : 'image';
  const url = URL.createObjectURL(f);
  const e = { id: uqId(), name: f.name, data: await uqFileBytes(f), kind, url,
              ext: (f.name.split('.').pop() || (kind === 'video' ? 'mp4' : 'png')).toLowerCase().slice(0, 5),
              dur: kind === 'video' ? await uqVideoDur(url) : UQ_END_IMG_SEC };
  uqEnds.push(e);
  uqExtraPaint();
  if (!fromLib) uqLibSave('ending', f).catch(() => {});
};
window.uqEndDrop = function (id) {
  const e = uqEnds.find(x => x.id === id);
  if (e) { try { URL.revokeObjectURL(e.url); } catch (er) {} }
  uqEnds = uqEnds.filter(x => x.id !== id);
  uqExtraPaint();
};

/* ── бібліотека ── */
let uqLibRole = '', uqLibRows = [], uqLibUrls = {};
async function uqLibSave(role, file) {
  const kind = /^video\//.test(file.type) ? 'video' : 'image';
  const ext = (file.name.split('.').pop() || (kind === 'video' ? 'mp4' : 'png')).toLowerCase().slice(0, 5);
  const path = String(currentTeam || 'team') + '/uq/' + role + '/' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) + '.' + ext;
  const { error } = await sb.storage.from('launch-media').upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw new Error(error.message);
  const row = { team_name: currentTeam, role, kind, path, name: file.name, size: file.size };
  if (window.myUid) row.created_by = window.myUid;
  const { error: e2 } = await sb.from('uq_clips').insert([row]);
  if (e2) throw new Error(/uq_clips/.test(e2.message) ? 'the library is not set up — run UQ_CLIPS.sql' : e2.message);
}
window.uqHookSave = async function () {
  if (typeof uqCover === 'undefined' || !uqCover) return;
  const video = uqCover.kind === 'video';
  const type = video ? 'video/' + (uqCover.ext === 'mov' ? 'quicktime' : uqCover.ext || 'mp4') : 'image/png';
  const f = new File([uqCover.data], uqCover.name || ('hook.' + (video ? uqCover.ext || 'mp4' : 'png')), { type });
  try { await uqLibSave('hook', f); toast('Hook saved to the library', 'ok', 1800); }
  catch (e) { toast('Not saved: ' + e.message, 'error'); }
};

let uqLibTarget = '';
window.uqLibOpen = async function (role, target) {
  uqLibRole = role; uqLibTarget = target || '';
  let el = document.getElementById('uq-lib');
  if (!el) {
    el = document.createElement('div');
    el.id = 'uq-lib'; el.className = 'lt-modal uq-lib';
    el.innerHTML = '<div class="lt-back" onclick="uqLibClose()"></div><div class="lt-card uq-lib-card"></div>';
    document.body.appendChild(el);
  }
  el.classList.remove('hidden');
  const card = el.querySelector('.uq-lib-card');
  card.innerHTML = '<div class="lt-empty">Loading the library…</div>';
  try {
    /* Своє (будь-якої команди не видно — RLS) + спільне для всіх баєрів. */
    const { data, error } = await sb.from('uq_clips').select('*').eq('role', role)
      .order('created_at', { ascending: false }).limit(300);
    if (error) throw new Error(/uq_clips/.test(error.message) ? 'the library is not set up — run UQ_CLIPS.sql' : error.message);
    uqLibRows = data || [];
    const paths = uqLibRows.map(r => r.path).filter(p => !uqLibUrls[p]);
    if (paths.length) {
      const { data: sg } = await sb.storage.from('launch-media').createSignedUrls(paths, 3600);
      (sg || []).forEach(x => { if (x && x.path && x.signedUrl) uqLibUrls[x.path] = x.signedUrl; });
    }
  } catch (e) { card.innerHTML = `<div class="lt-empty">${uqEsc(e.message)}</div>`; return; }
  uqLibPaint();
};
window.uqLibClose = function () { const el = document.getElementById('uq-lib'); if (el) el.classList.add('hidden'); };

function uqLibPaint() {
  const card = document.querySelector('#uq-lib .uq-lib-card'); if (!card) return;
  const title = { hook: 'Hooks', ending: 'Endings', overlay: 'Overlays' }[uqLibRole];
  const accept = uqLibRole === 'overlay' ? 'image/*' : 'video/*,image/*';
  card.innerHTML = `<div class="lt-head"><div><h3>${title}</h3></div>
      <div class="lt-head-r"><button type="button" class="lt-x" onclick="uqLibClose()" title="Close">×</button></div></div>
    <div class="lc-bar"><label class="lt-md-btn lc-up">+ Upload<input type="file" accept="${accept}" multiple hidden onchange="uqLibUpload(this)"></label>
      <span class="lc-count">${uqLibRows.length}</span></div>
    <div class="lc-grid">${uqLibRows.map(r => {
      const u = uqLibUrls[r.path] || '';
      return `<div class="lc-tile is-pick" onclick="uqLibChoose(${Number(r.id)})">
        <div class="lc-prev">${r.kind === 'video'
          ? `<video src="${uqEsc(u)}#t=0.5" muted preload="metadata" playsinline></video>`
          : `<img src="${uqEsc(u)}" alt="" loading="lazy" class="${uqLibRole === 'overlay' ? 'is-contain' : ''}">`}
          <span class="lc-kind">${r.kind === 'video' ? '▶ video' : 'image'}</span>
          ${uqMine(r) ? `<button type="button" class="lc-eye uq-lib-del" title="Delete from the library" onclick="event.stopPropagation();uqLibDel(${Number(r.id)})">×</button>` : ''}
          ${uqMine(r) ? `<button type="button" class="uq-lib-share${r.shared ? ' is-on' : ''}" title="${r.shared ? 'Shared with every buyer — click to make it yours only' : 'Share with every buyer'}" onclick="event.stopPropagation();uqLibShare(${Number(r.id)})">${r.shared ? '✓ Shared' : 'Share'}</button>`
            : '<span class="uq-lib-share is-from">Shared</span>'}</div>
        <div class="lc-meta"><div class="lc-name" title="${uqEsc(r.name || '')}">${uqEsc(r.name || r.path.split('/').pop())}</div></div></div>`;
    }).join('') || '<div class="lt-empty">Nothing here yet — upload a file.</div>'}</div>`;
}
window.uqLibUpload = async function (input) {
  const files = [...(input.files || [])]; input.value = '';
  for (const f of files) { try { await uqLibSave(uqLibRole, f); } catch (e) { toast('Not uploaded: ' + f.name + ' — ' + e.message, 'error'); } }
  uqLibOpen(uqLibRole);
};
/* «бібліотеку хуків — щоб можна було додавати в загальний доступ, щоб
   всім баєрам було видно». Share: файл копіюється в спільну теку
   сховища (shared/…, читають усі), рядок отримує shared = true. Unshare —
   лише прапорець (файл лишається, але рядок бачиш тільки ти). */
const uqMine = r => !r.created_by || !window.myUid || r.created_by === window.myUid;
window.uqLibShare = async function (id) {
  const rows = (uqLibRows || []).concat(uqFxLib || []);
  const r = rows.find(x => x.id === id); if (!r) return;
  const step = toastStep();
  try {
    if (!r.shared) {
      step.say('Sharing ' + (r.name || 'file') + '…');
      let path = r.path;
      if (!/^shared\//.test(path)) {
        const to = 'shared/' + path.split('/').slice(1).join('/');
        const { error } = await sb.storage.from('launch-media').copy(path, to);
        if (error && !/exists/i.test(error.message)) throw new Error(error.message);
        path = to;
      }
      const { error: e2 } = await sb.from('uq_clips').update({ shared: true, path }).eq('id', id);
      if (e2) throw new Error(e2.message);
      rows.forEach(x => { if (x.id === id) { x.shared = true; x.path = path; } });
      step.done('Shared — every buyer sees it in the library', 'ok');
    } else {
      const { error } = await sb.from('uq_clips').update({ shared: false }).eq('id', id);
      if (error) throw new Error(error.message);
      rows.forEach(x => { if (x.id === id) x.shared = false; });
      step.done('Now only yours', 'ok');
    }
  } catch (e) { step.done('Not shared: ' + e.message, 'error'); }
  if (document.querySelector('#uq-lib:not(.hidden)')) uqLibPaint();
  if (document.querySelector("#uq-fx:not(.hidden)") && uqFxLib) { const pr = uqFxLib.map(x => x.path).filter(p => !uqLibUrls[p]);
    if (pr.length) { const { data: sg } = await sb.storage.from('launch-media').createSignedUrls(pr, 3600); (sg || []).forEach(x => { if (x && x.path && x.signedUrl) uqLibUrls[x.path] = x.signedUrl; }); }
    uqFxPaint(); }
};
window.uqLibDel = async function (id) {
  const r = uqLibRows.find(x => x.id === id); if (!r) return;
  if (!await ask({ title: 'Delete from the library?', danger: true, ok: 'Delete', body: '“' + (r.name || r.path) + '”' })) return;
  await sb.from('uq_clips').delete().eq('id', id);
  try { await sb.storage.from('launch-media').remove([r.path]); } catch (e) {}
  uqLibRows = uqLibRows.filter(x => x.id !== id); uqLibPaint();
};
window.uqLibChoose = async function (id) {
  const r = uqLibRows.find(x => x.id === id); if (!r) return;
  const step = toastStep(); step.say('Loading ' + (r.name || 'file') + '…');
  try {
    const res = await fetch(uqLibUrls[r.path]);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const blob = await res.blob();
    const f = new File([blob], r.name || r.path.split('/').pop(), { type: blob.type || (r.kind === 'video' ? 'video/mp4' : 'image/png') });
    if (uqLibRole === 'overlay') await uqOvAdd(null, f);
    else if (uqLibRole === 'ending') await uqEndAdd(null, f);
    else if (uqLibTarget === 'fx') await uqFxSet(f);
    else if (typeof uqCoverPick === 'function') { await uqCoverPick({ target: { files: [f] } }); uqExtraPaint(); }
    step.done('Added: ' + f.name, 'ok');
    uqLibClose();
  } catch (e) { step.done('Not loaded: ' + e.message, 'error'); }
};

/* ── редактор накладання ── */
let uqEdId = '';
async function uqFrameUrl() {
  const f = typeof uqFiles !== 'undefined' && uqFiles[0];
  if (!f) return null;
  return await new Promise(res => {
    const url = URL.createObjectURL(f);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    const fin = d => { try { URL.revokeObjectURL(url); } catch (e) {} res(d); };
    v.onloadeddata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) / 2); } catch (e) { fin(null); } };
    v.onseeked = () => {
      try {
        const c = document.createElement('canvas');
        c.width = v.videoWidth || 360; c.height = v.videoHeight || 640;
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        fin({ src: c.toDataURL('image/jpeg', .8), w: c.width, h: c.height });
      } catch (e) { fin(null); }
    };
    v.onerror = () => fin(null);
    setTimeout(() => fin(null), 8000);
    v.src = url;
  });
}
window.uqOvEdit = async function (id) {
  const o = uqOv.find(x => x.id === id); if (!o) return;
  uqEdId = id;
  let el = document.getElementById('uq-ed');
  if (!el) {
    el = document.createElement('div');
    el.id = 'uq-ed'; el.className = 'lt-modal uq-ed';
    el.innerHTML = '<div class="lt-back" onclick="uqOvEdClose()"></div><div class="lt-card uq-ed-card"></div>';
    document.body.appendChild(el);
  }
  el.classList.remove('hidden');
  const card = el.querySelector('.uq-ed-card');
  card.innerHTML = '<div class="lt-empty">Taking a frame from the video…</div>';
  const fr = await uqFrameUrl();
  const W = 320, H = fr ? Math.round(W * fr.h / fr.w) : Math.round(W * 16 / 9);
  card.innerHTML = `<div class="lt-head"><div><h3>Place the overlay</h3>
      <p>Drag it where it should be, pull the corner to resize. ${fr ? '' : 'Add a video above to see its frame here.'}</p></div>
      <div class="lt-head-r"><button type="button" class="lt-x" onclick="uqOvEdClose()" title="Close">×</button></div></div>
    <div class="uq-ed-body">
      <div class="uq-ed-stage" id="uq-ed-stage" style="width:${W}px;height:${H}px;${fr ? `background-image:url('${fr.src}')` : ''}">
        <div class="uq-ed-ov" id="uq-ed-ov"><img src="${uqEsc(o.url)}" alt="" draggable="false"><i class="uq-ed-h" id="uq-ed-h"></i></div>
      </div>
      <div class="uq-ed-f">
        <label><span>Visible from, s</span><input class="lt-ed-in" id="uq-ed-from" inputmode="decimal" value="${uqEsc(o.from)}" placeholder="start"></label>
        <label><span>to, s</span><input class="lt-ed-in" id="uq-ed-to" inputmode="decimal" value="${uqEsc(o.to)}" placeholder="end"></label>
        <label><span>Opacity <b id="uq-ed-op-v">${Math.round(o.op * 100)}%</b></span><input type="range" id="uq-ed-op" min="10" max="100" value="${Math.round(o.op * 100)}"
          oninput="document.getElementById('uq-ed-op-v').textContent=this.value+'%';document.querySelector('#uq-ed-ov img').style.opacity=this.value/100"></label>
        <label class="uq-ed-chk"><input type="checkbox" id="uq-ed-jit" ${o.jit ? 'checked' : ''}> Jitter — shift it a few pixels in every variant</label>
        <button type="button" class="lt-md-btn uq-ed-ok" onclick="uqOvEdSave()">Done</button>
      </div>
    </div>`;
  const stage = document.getElementById('uq-ed-stage'), ov = document.getElementById('uq-ed-ov');
  const img = ov.querySelector('img');
  img.style.opacity = o.op;
  const place = () => {
    ov.style.left = (o.x * W) + 'px'; ov.style.top = (o.y * H) + 'px'; ov.style.width = (o.w * W) + 'px';
  };
  place();
  const zoom = parseFloat(getComputedStyle(document.body).zoom) || 1;
  let mode = '', sx = 0, sy = 0, s0 = null;
  const down = (e, m) => {
    e.preventDefault(); e.stopPropagation();
    mode = m; sx = e.clientX; sy = e.clientY; s0 = { x: o.x, y: o.y, w: o.w };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const move = e => {
    const dx = (e.clientX - sx) / zoom / W, dy = (e.clientY - sy) / zoom / H;
    if (mode === 'move') {
      const hFrac = ov.offsetHeight / H;
      o.x = Math.min(1 - o.w, Math.max(0, s0.x + dx));
      o.y = Math.min(1 - hFrac, Math.max(0, s0.y + dy));
    } else o.w = Math.min(1 - o.x, Math.max(0.04, s0.w + dx));
    place();
  };
  const up = () => { mode = ''; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  ov.addEventListener('pointerdown', e => down(e, 'move'));
  document.getElementById('uq-ed-h').addEventListener('pointerdown', e => down(e, 'size'));
  void stage;
};
window.uqOvEdSave = function () {
  const o = uqOv.find(x => x.id === uqEdId);
  if (o) {
    const num = id => { const v = parseFloat(String(document.getElementById(id).value).replace(',', '.')); return Number.isFinite(v) && v >= 0 ? +v.toFixed(2) : ''; };
    o.from = num('uq-ed-from'); o.to = num('uq-ed-to');
    o.op = Math.max(0.1, Math.min(1, Number(document.getElementById('uq-ed-op').value) / 100));
    o.jit = document.getElementById('uq-ed-jit').checked;
  }
  uqOvEdClose();
  uqExtraPaint();
};
window.uqOvEdClose = function () { const el = document.getElementById('uq-ed'); if (el) el.classList.add('hidden'); };

/* ── другий прохід ffmpeg ── */
function uqPostArgs(v, out, opt) {
  /* opt.merged — ОДИН ПРОХІД: замість окремого кодування готової копії
     граф накладань продовжує граф самої унікалізації (див. uqMergedArgs). */
  const M = opt.merged || null;
  const args = M ? M.pre.slice() : ['-i', 'pp_in.mp4'];
  const fc = [];
  let last = '[0:v]', n = 1;
  if (M) {
    fc.push('[0:v]' + (M.vf || 'null') + '[mv]'); last = '[mv]';
    if (M.vol && !opt.noAudio) fc.push('[0:a]' + M.vol + '[ma]');
  }
  /* ХУК ПОВЕРХ ВІДЕО: наше відео зсунуте на start (до того — чорне під
     хуком), хук без фону (той самий ключ, що в превʼю) і з плавним зникненням лягає зверху. Звук нашого відео
     зсувається разом із ним. */
  let aSrc = (M && M.vol && !opt.noAudio) ? '[ma]' : '[0:a]', aFx = (M && M.vol && !opt.noAudio) ? '[ma]' : '';
  if (uqFx && out) {
    const W = out.w, H = out.h, S = Math.max(0, +uqFx.start || 0);
    const fi = n++;
    const fa = uqFxA(uqFx), fn = uqFxN(uqFx);
    if (fa > 0) args.push('-ss', fa.toFixed(2));
    if (uqFx.dur && (fa > 0 || uqFxB(uqFx) < uqFx.dur - 0.05)) args.push('-t', fn.toFixed(2));
    args.push('-i', 'fx.' + uqFx.ext);
    fc.push(S > 0 ? `${last}tpad=start_duration=${S.toFixed(2)}:start_mode=add:color=black[fb]` : `${last}null[fb]`);
    const kf = uqFxKeyFilter(uqFx);
    const D = uqFx.dur ? uqFxN(uqFx) : 0, F = Math.min(uqFx.fade || 0, D);
    const fd = D && F > 0 ? `,fade=t=out:st=${(D - F).toFixed(2)}:d=${F.toFixed(2)}:alpha=1` : '';
    fc.push(`[${fi}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=30,format=rgba${kf}${fd}[fxk]`);
    fc.push(`[fb][fxk]overlay=0:0:eof_action=pass:format=auto[fxo]`);
    last = '[fxo]';
    if (!opt.noAudio) {
      const ms = Math.round(S * 1000);
      const af = 'aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo';
      fc.push(`${aSrc}${af}${ms ? `,adelay=${ms}|${ms}` : ''}[fa0]`);
      if (uqFx.snd === 'both' && !opt.fxSilent) { fc.push(`[${fi}:a]${af}[fha]`, `[fa0][fha]amix=inputs=2:duration=longest:normalize=0[fa]`); }
      else fc.push(`[fa0]anull[fa]`);
      aSrc = '[fa]'; aFx = '[fa]';
    }
  }
  uqOv.forEach((o, i) => {
    args.push('-i', 'ov' + i + '.png');
    const jx = o.jit ? Math.round((Math.random() * 2 - 1) * 6) : 0;
    const jy = o.jit ? Math.round((Math.random() * 2 - 1) * 6) : 0;
    const op = o.op < 1 ? `,colorchannelmixer=aa=${o.op.toFixed(2)}` : '';
    const from = o.from === '' ? null : Number(o.from), to = o.to === '' ? null : Number(o.to);
    const en = from != null || to != null ? `:enable='between(t,${from || 0},${to != null ? to : 99999})'` : '';
    /* Кадр відомий (майже завжди) — розмір і місце в пікселях: так
       однаково в будь-якій збірці ffmpeg. Невідомий — scale2ref, де
       iw — ширина кадру (еталона), main_a — пропорції самої картинки
       (перевірено на ffmpeg 6.1: main_* там — вхід, що масштабується). */
    if (out) {
      const pw = Math.max(2, Math.round(out.w * o.w / 2) * 2);
      fc.push(`[${n}:v]format=rgba${op},scale=${pw}:-2[os${i}]`);
      fc.push(`${last}[os${i}]overlay=x=${Math.round(out.w * o.x) + jx}:y=${Math.round(out.h * o.y) + jy}:eof_action=repeat${en}[b${i}]`);
    } else {
      fc.push(`[${n}:v]format=rgba${op}[oi${i}]`);
      fc.push(`[oi${i}]${last}scale2ref=w='iw*${o.w.toFixed(4)}':h='ow/main_a'[os${i}][ob${i}]`);
      fc.push(`[ob${i}][os${i}]overlay=x='W*${o.x.toFixed(4)}+${jx}':y='H*${o.y.toFixed(4)}+${jy}':eof_action=repeat${en}[b${i}]`);
    }
    last = `[b${i}]`; n++;
  });
  const end = uqEnds.length && out ? uqEnds[(v - 1) % uqEnds.length] : null;
  if (end) {
    const ei = n++;
    if (end.kind === 'image') args.push('-loop', '1', '-t', String(UQ_END_IMG_SEC), '-i', 'end' + uqEnds.indexOf(end) + '.' + end.ext);
    else args.push('-i', 'end' + uqEnds.indexOf(end) + '.' + end.ext);
    const W = out.w, H = out.h;
    fc.push(`${last}fps=30,setsar=1[mv]`);
    fc.push(`[${ei}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=30,format=yuv420p[ev]`);
    fc.push(`[mv][ev]concat=n=2:v=1:a=0[vout]`);
    if (!opt.noAudio) {
      const af = 'aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo';
      let ea;
      if (end.kind === 'video' && !opt.endSilent) ea = `[${ei}:a]${af},asetpts=PTS-STARTPTS[ea]`;
      else {
        const ni = n++;
        args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
        ea = `[${ni}:a]atrim=0:${(end.dur || UQ_END_IMG_SEC).toFixed(2)},asetpts=PTS-STARTPTS,${af}[ea]`;
      }
      fc.push(`${aSrc}${aSrc === '[0:a]' ? af : 'anull'}[ma]`, ea, '[ma][ea]concat=n=2:v=0:a=1[aout]');
    }
    args.push('-filter_complex', fc.join(';'), '-map', '[vout]', '-map', opt.noAudio ? '0:a?' : '[aout]');
    args.push('-c:a', 'aac', '-b:a', '128k');
  } else {
    if (fc.length) {
      let g = fc.join(';');
      if (/\[b(\d+)\]$/.test(g)) g = g.replace(/\[b(\d+)\]$/, '[vout]');
      else g = g + ';' + last + 'null[vout]';
      args.push('-filter_complex', g, '-map', '[vout]');
    } else args.push('-map', '0:v');
    if (aFx) args.push('-map', aFx, '-c:a', 'aac', '-b:a', '128k');
    else if (!opt.noAudio || !uqFx) args.push('-map', '0:a?', '-c:a', 'copy');
  }
  // Один прохід: кодування й метадані — ті самі, що в самої унікалізації.
  if (M) { args.push(...M.tail); return { args, end }; }
  args.push('-c:v', 'libx264', '-preset', opt.preset || 'veryfast', '-crf', String(opt.quality || 20), '-pix_fmt', 'yuv420p');
  // Метадані — з першого проходу: там уже стоїть вибране в «Metadata».
  const mm = (document.getElementById('uq-meta') || {}).value || 'fake';
  args.push('-map_metadata', '0', '-map_metadata:s:v', '0:s:v', '-map_metadata:s:a', '0:s:a');
  if (mm !== 'keep') {
    args.push('-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact');
    if (typeof uqNoBsf === 'undefined' || !uqNoBsf) args.push('-bsf:v', 'filter_units=remove_types=6');
  }
  args.push('-movflags', '+faststart+use_metadata_tags', 'pp_out.mp4');
  return { args, end };
}

/* ═══ ОДИН ПРОХІД ЗАМІСТЬ ДВОХ ═══
   «пришвидшити унікалізацію»: з Effect чи Overlays кожен варіант
   кодувався ДВІЧІ — спершу унікалізація, потім накладання по готовому
   файлу. Тепер, коли хука-склейки (Hook) немає, граф накладань
   продовжує граф унікалізації, і кодування одне. Беремо аргументи
   звичайного проходу, виймаємо з них -vf/-af/звук і вихід, решту
   (вхід з -ss/-t, метадані, кодек) лишаємо як є. Не вийшло —
   цикл повторює варіант по-старому (p.__nomerge), тож гірше не стане. */
const uqBuildArgs0 = uqBuildArgs;
function uqMergedArgs(p, meta, quality, metaMode, preset, v) {
  const a = uqBuildArgs0(p, meta, quality, metaMode, preset, null).slice();
  if (a[a.length - 1] === 'out.mp4') a.pop();
  const take = flag => { const i = a.indexOf(flag); if (i < 0) return ''; const val = a[i + 1]; a.splice(i, 2); return val; };
  const vf = take('-vf'), vol = take('-af');
  take('-c:a'); take('-b:a');
  let mi = a.indexOf('-i');
  // -t після входу став би опцією наступного входу (хука) — переносимо перед -i.
  if (a[mi + 2] === '-t') { const t = a.splice(mi + 2, 2); a.splice(mi, 0, ...t); mi += 2; }
  const pre = a.slice(0, mi + 2), tail = a.slice(mi + 2).concat(['out.mp4']);
  return uqPostArgs(v || 1, uqOutFrame(p, meta), { quality, preset, noAudio: !!p.__mergeNoAudio,
    merged: { pre, tail, vf, vol } }).args;
}
window.uqBuildArgs = function (p, meta, quality, metaMode, preset, cover) {
  if (p && !cover && !p.__nomerge && uqPostNeeded() && !uqEnds.length && uqOutFrame(p, meta)) {
    p.__merged = true;
    return uqMergedArgs(p, meta, quality, metaMode, preset, p.__v);
  }
  if (p && p.__merged) delete p.__merged;
  return uqBuildArgs0(p, meta, quality, metaMode, preset, cover);
};
/* Файли накладань і хука — у ФС цієї копії ffmpeg ДО першого проходу. */
window.uqMergePrep = async function (ffw) {
  if (!uqPostNeeded()) return;
  const sig = uqOv.map(o => o.id).join(',') + '|' + uqEnds.map(e => e.id).join(',') + '|' + (uqFx ? uqFx.id : '');
  if (ffw.__uqPost === sig) return;
  for (let i = 0; i < uqOv.length; i++) await ffw.writeFile('ov' + i + '.png', uqOv[i].data.slice(0));
  for (let i = 0; i < uqEnds.length; i++) await ffw.writeFile('end' + i + '.' + uqEnds[i].ext, uqEnds[i].data.slice(0));
  if (uqFx) await ffw.writeFile('fx.' + uqFx.ext, uqFx.data.slice(0));
  ffw.__uqPost = sig;
};

window.uqPostPass = async function (ffw, data, v, out, opt0) {
  const opt = Object.assign({ quality: 20, preset: 'veryfast' }, opt0 || {});
  const sig = uqOv.map(o => o.id).join(',') + '|' + uqEnds.map(e => e.id).join(',') + '|' + (uqFx ? uqFx.id : '');
  if (ffw.__uqPost !== sig) {
    for (let i = 0; i < uqOv.length; i++) await ffw.writeFile('ov' + i + '.png', uqOv[i].data.slice(0));
    for (let i = 0; i < uqEnds.length; i++) await ffw.writeFile('end' + i + '.' + uqEnds[i].ext, uqEnds[i].data.slice(0));
    if (uqFx) await ffw.writeFile('fx.' + uqFx.ext, uqFx.data.slice(0));
    ffw.__uqPost = sig;
  }
  await ffw.writeFile('pp_in.mp4', data.slice(0));
  const log = () => ((ffw.__log || []).join(' '));
  const run = async o => { if (ffw.__log) ffw.__log.length = 0; return ffw.exec(uqPostArgs(v, out, o).args); };
  let code = await run(opt);
  // Немає звуку в основному відео або в кінцівці — пробуємо без них.
  if (code !== 0 && /matches no streams|\[0:a\]|Stream specifier ':a'/i.test(log())) code = await run(Object.assign({}, opt, { noAudio: true }));
  else if (code !== 0 && /a\]|audio/i.test(log())) code = await run(Object.assign({}, opt, { endSilent: true, fxSilent: true }));
  if (code !== 0 && /filter_units|bitstream filter/i.test(log())) {
    if (typeof uqNoBsf !== 'undefined') uqNoBsf = true;
    code = await run(opt);
  }
  let res = null;
  try { res = await ffw.readFile('pp_out.mp4'); } catch (e) {}
  try { await ffw.deleteFile('pp_in.mp4'); await ffw.deleteFile('pp_out.mp4'); } catch (e) {}
  if (code !== 0 || !res || res.length < 1024) {
    const err = new Error('overlay / ending pass failed');
    err.tail = log().slice(-1500);
    throw err;
  }
  return res;
};

/* Блок монтуємо, щойно відкривається вікно унікалізатора. */
if (typeof openUniqModal === 'function' && !openUniqModal.__uqx) {
  const open0 = openUniqModal;
  window.openUniqModal = function () { const r = open0.apply(this, arguments); uqExtraMount(); uqExtraPaint(); return r; };
  window.openUniqModal.__uqx = true;
}
/* Хук міняється в «Cover frame» — рядок Hook у блоці теж. */
if (typeof uqCoverPick === 'function' && !uqCoverPick.__uqx) {
  const p0 = uqCoverPick;
  window.uqCoverPick = async function () { const r = await p0.apply(this, arguments); uqExtraPaint(); return r; };
  window.uqCoverPick.__uqx = true;
}
if (typeof uqCoverClear === 'function' && !uqCoverClear.__uqx) {
  const c0 = uqCoverClear;
  window.uqCoverClear = function () { const r = c0.apply(this, arguments); uqExtraPaint(); return r; };
  window.uqCoverClear.__uqx = true;
}

/* ═══════════ ХУК ПОВЕРХ ВІДЕО ═══════════
   «є ефект снігу, який через 2 секунди пропадає і видно наш креатив —
   виставляти, з котрої секунди підставляти креатив під хук; повзунком
   або руками на доріжці; бібліотека хуків; превʼю в реальному часі».

   Хук (відео) лягає ПОВЕРХ нашого відео. Наше відео стартує на `start`
   секунді (до того під хуком чорне), фон хука прибирається: зелений —
   хромакей, чорний — ключ по чорному (сніг, спалахи, іскри), «Auto»
   вгадує з першого кадру. Наприкінці хук плавно зникає (`fade`).
   Превʼю — два <video> і canvas: той самий ключ рахується в браузері по
   пікселях, тож видно те, що вийде, ще до кодування. Кодування — у
   другому проході ffmpeg (uqPostArgs). */
let uqFx = null;   // { id, name, data, ext, url, dur, key, sim, soft, start, fade, snd, auto }
const uqFxKey = fx => fx.key === 'auto' ? (fx.auto || 'none') : fx.key;
/* Canvas і FFmpeg використовують ту саму метрику кольору та межі
   Strength / Soft edges. colorkey вимірював іншу відстань RGB. */
function uqFxKeyRange(fx) {
  return { lo: +(fx.sim - fx.soft).toFixed(3), hi: +(fx.sim + fx.soft + 0.001).toFixed(3) };
}
function uqFxKeyAlpha(key, r, g, b, lo, hi) {
  const value = key === 'green' ? (hi - (g - Math.max(r, b)) / 255) / (hi - lo)
    : key === 'black' ? (Math.max(r, g, b) / 255 - lo) / (hi - lo) : 1;
  return Math.max(0, Math.min(1, value));
}
function uqFxKeyFilter(fx) {
  const key = uqFxKey(fx);
  if (key !== 'green' && key !== 'black') return '';
  const { lo, hi } = uqFxKeyRange(fx);
  const value = key === 'green'
    ? `(${hi}-(g(X,Y)-max(r(X,Y),b(X,Y)))/255)`
    : `(max(max(r(X,Y),g(X,Y)),b(X,Y))/255-(${lo}))`;
  return `,format=gbrap,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*clip(${value}/(${hi}-(${lo})),0,1)':i=nearest,format=rgba`;
}
/* «а як хук обрізати?» — шматок файлу хука: from…to (секунди файлу).
   На виході хук завжди стартує з 0, триває len = to − from. */
const uqFxA = fx => Math.max(0, Math.min(+fx.from || 0, (fx.dur || 0) - 0.1));
const uqFxB = fx => { const d = fx.dur || 0, b = fx.to ? Math.min(+fx.to, d || +fx.to) : d; return Math.max(uqFxA(fx) + 0.1, b || uqFxA(fx) + 0.1); };
const uqFxN = fx => fx ? uqFxB(fx) - uqFxA(fx) : 0;
const uqFxKeyName = fx => ({ none: 'full frame', green: 'green removed', black: 'black removed' })[uqFxKey(fx)] || '';

/* Яким фоном хук — з першого кадру: багато зеленого → green, темний → black. */
function uqFxGuess(url) {
  return new Promise(res => {
    const v = document.createElement('video');
    v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = url;
    const done = k => { try { v.removeAttribute('src'); v.load(); } catch (e) {} res(k); };
    v.onloadeddata = () => { v.currentTime = Math.min(0.2, (v.duration || 1) / 4); };
    v.onseeked = () => {
      try {
        const c = document.createElement('canvas'); c.width = 64; c.height = 64;
        const g = c.getContext('2d'); g.drawImage(v, 0, 0, 64, 64);
        const d = g.getImageData(0, 0, 64, 64).data;
        let gr = 0, dk = 0;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], gg = d[i + 1], b = d[i + 2];
          if (gg > 90 && gg - Math.max(r, b) > 50) gr++;
          if (Math.max(r, gg, b) < 40) dk++;
        }
        const n = d.length / 4;
        done(gr / n > 0.3 ? 'green' : dk / n > 0.4 ? 'black' : 'none');
      } catch (e) { done('none'); }
    };
    v.onerror = () => done('none');
    setTimeout(() => done('none'), 6000);
  });
}

window.uqFxSet = async function (f) {
  if (!f) return;
  if (!/^video\//.test(f.type) && !/\.(mp4|mov|webm|m4v)$/i.test(f.name)) { toast('Pick a video for the hook', 'warn'); return; }
  const url = URL.createObjectURL(f);
  const prev = uqFx;
  uqFx = { id: uqId(), name: f.name, data: new Uint8Array(await f.arrayBuffer()), url,
           ext: (f.name.split('.').pop() || 'mp4').toLowerCase().slice(0, 5), dur: await uqVideoDur(url),
           key: prev ? prev.key : 'auto', sim: prev ? prev.sim : 0.3, soft: prev ? prev.soft : 0.15,
           start: prev ? prev.start : 0, fade: prev ? prev.fade : 0.4, snd: prev ? prev.snd : 'creative' };
  if (prev && prev.url) { try { URL.revokeObjectURL(prev.url); } catch (e) {} }
  uqFx.auto = await uqFxGuess(url);
  uqFx.from = 0; uqFx.to = 0;   // новий файл — шматок з нуля
  if (uqFx.dur && uqFx.start > uqFx.dur) uqFx.start = Math.round(uqFx.dur * 0.6 * 10) / 10;
  uqExtraPaint();
  if (document.getElementById('uq-fx')) uqFxPaint();
};
window.uqFxPick = async function (input) {
  const f = input.files && input.files[0]; input.value = '';
  if (!f) return;
  await uqFxSet(f);
  uqLibSave('hook', f).then(() => uqFxLibLoad(true)).catch(() => {});
};
window.uqFxDrop = function () {
  if (uqFx && uqFx.url) { try { URL.revokeObjectURL(uqFx.url); } catch (e) {} }
  uqFx = null; uqFxStop(); uqExtraPaint();
  const el = document.getElementById('uq-fx'); if (el) el.classList.add('hidden');
};

/* ── бібліотека хуків у редакторі (та сама uq_clips, role = hook) ── */
let uqFxLib = null;
async function uqFxLibLoad(force) {
  if (uqFxLib && !force) return;
  try {
    const { data, error } = await sb.from('uq_clips').select('*').eq('role', 'hook')
      .order('created_at', { ascending: false }).limit(120);
    if (error) throw error;
    uqFxLib = (data || []).filter(r => r.kind === 'video');
    const paths = uqFxLib.map(r => r.path).filter(p => !uqLibUrls[p]);
    if (paths.length) {
      const { data: sg } = await sb.storage.from('launch-media').createSignedUrls(paths, 3600);
      (sg || []).forEach(x => { if (x && x.path && x.signedUrl) uqLibUrls[x.path] = x.signedUrl; });
    }
  } catch (e) { uqFxLib = []; }
  if (document.getElementById('uq-fx')) uqFxPaint();
}
window.uqFxFromLib = async function (id) {
  const r = (uqFxLib || []).find(x => x.id === id); if (!r) return;
  const step = toastStep(); step.say('Loading ' + (r.name || 'hook') + '…');
  try {
    const res = await fetch(uqLibUrls[r.path]); if (!res.ok) throw new Error('HTTP ' + res.status);
    const blob = await res.blob();
    await uqFxSet(new File([blob], r.name || r.path.split('/').pop(), { type: blob.type || 'video/mp4' }));
    step.done('Hook: ' + (r.name || ''), 'ok');
  } catch (e) { step.done('Not loaded: ' + e.message, 'error'); }
};

/* ── вікно редактора ── */
window.uqFxOpen = function () {
  let el = document.getElementById('uq-fx');
  if (!el) {
    el = document.createElement('div');
    el.id = 'uq-fx'; el.className = 'lt-modal uq-fx';
    el.innerHTML = '<div class="lt-back" onclick="uqFxClose()"></div><div class="lt-card is-wide uq-fx-card"></div>';
    document.body.appendChild(el);
  }
  el.classList.remove('hidden');
  uqFxPaint();
  uqFxLibLoad();
};
window.uqFxClose = function () { uqFxStop(); const el = document.getElementById('uq-fx'); if (el) el.classList.add('hidden'); uqExtraPaint(); };

const uqFxLen = () => uqFx ? Math.max(uqFxN(uqFx) || 0, (uqFx.start || 0) + 2.5) : 4;
/* Шкала секунд: крок, щоб підписів було не більше ~12 (у хука на 64 с вони налазили). */
const uqFxStep = L => [0.5, 1, 2, 5, 10, 15, 30, 60, 120].find(x => L / x <= 12) || 300;
function uqFxPaint() {
  const card = document.querySelector('#uq-fx .uq-fx-card'); if (!card) return;
  const fx = uqFx;
  const lib = uqFxLib;
  const L = uqFxLen();
  const pct = s => (Math.max(0, Math.min(L, s)) / L * 100).toFixed(2) + '%';
  const keyBtn = (k, t) => `<button type="button" class="${fx && fx.key === k ? 'on' : ''}" onclick="uqFxSetK('key','${k}')">${t}${k === 'auto' && fx && fx.key === 'auto' ? ' · ' + ({ none: 'none', green: 'green', black: 'black' })[fx.auto || 'none'] : ''}</button>`;
  const sl = (k, label, min, max, step, unit) => `<label class="uq-fx-sl"><span>${label}</span>
      <input type="range" min="${min}" max="${max}" step="${step}" value="${fx ? fx[k] : min}" oninput="uqFxSetK('${k}', +this.value, true)">
      <em id="uq-fx-v-${k}">${fx ? (unit === '%' ? Math.round(fx[k] * 100) + '%' : (+fx[k]).toFixed(1) + ' ' + unit) : ''}</em></label>`;
  const noVid = !(typeof uqFiles !== 'undefined' && uqFiles[0]);
  card.innerHTML = `<div class="lt-head"><div><h3>Effect${fx ? ' · ' + uqEsc(fx.name) : ''}</h3>
      <p>${fx ? (fx.dur ? (uqFxN(fx) < fx.dur - 0.05 ? uqFxN(fx).toFixed(1) + ' of ' + fx.dur.toFixed(1) + ' s' : fx.dur.toFixed(1) + ' s') + ' · ' : '') + 'the effect plays on top, your video shows through' : 'pick a hook from the library or upload one'}</p></div>
      <div class="lt-head-r">${fx ? '<button type="button" class="lt-btn is-ghost" onclick="uqFxDrop()">Remove</button>' : ''}
        <button type="button" class="lt-btn is-go" onclick="uqFxClose()">Done</button></div></div>
    <div class="uq-fx-body">
      <div class="uq-fx-lib">
        <div class="uq-fx-h">Hooks${lib ? ' · ' + lib.length : ''}<span class="sp"></span><label class="lt-md-btn">+ Upload<input type="file" accept="video/*" hidden onchange="uqFxPick(this)"></label></div>
        <div class="uq-fx-tiles">${lib === null ? '<em>loading…</em>' : lib.length ? lib.map(r => `<button type="button" class="uq-fx-tile${fx && fx.name === r.name ? ' on' : ''}" onclick="uqFxFromLib(${Number(r.id)})" title="${uqEsc(r.name || '')}">
            <video src="${uqEsc(uqLibUrls[r.path] || '')}#t=0.6" muted preload="metadata" playsinline></video><span>${uqEsc((r.name || '').replace(/\.\w+$/, ''))}</span>
            ${uqMine(r) ? `<i class="uq-lib-share${r.shared ? ' is-on' : ''}" title="${r.shared ? 'Shared with every buyer — click to make it yours only' : 'Share with every buyer'}" onclick="event.stopPropagation();uqLibShare(${Number(r.id)})">${r.shared ? '✓ Shared' : 'Share'}</i>` : '<i class="uq-lib-share is-from">Shared</i>'}</button>`).join('')
          : '<em>No hooks yet — upload a video (snow, flash, glitch…). It stays in the library.</em>'}</div>
      </div>
      <div class="uq-fx-pv">
        <canvas id="uq-fx-cv" width="360" height="640"></canvas>
        ${!fx ? '<div class="uq-fx-ph">Pick a hook</div>' : noVid ? '<div class="uq-fx-ph">Add a video to the uniqueizer to see it under the hook</div>' : ''}
        <div class="uq-fx-ctl"><button type="button" id="uq-fx-play" onclick="uqFxToggle()">${uqFxPv.play ? '❚❚' : '▶'}</button><span id="uq-fx-t">0.0 s</span><span class="sp"></span><span>loop ${L.toFixed(1)} s</span>
          <button type="button" class="uq-fx-snd${uqFxPv.sound ? ' on' : ''}" onclick="uqFxSound()" title="${uqFxPv.sound ? 'Mute the preview' : 'Play the preview with sound'}">${uqFxPv.sound ? '🔊' : '🔇'}</button></div>
      </div>
      <div class="uq-fx-set">
        ${fx ? `<div><div class="uq-fx-lb">Video appears at</div>
          <div class="uq-fx-big"><input type="number" min="0" max="${(uqFxN(fx) || 10).toFixed(1)}" step="0.1" value="${(+fx.start).toFixed(1)}" onchange="uqFxSetK('start', +this.value)"> <small>s of ${(uqFxN(fx) || 0).toFixed(1)}</small></div>
          <input class="uq-fx-start" type="range" min="0" max="${(uqFxN(fx) || 5).toFixed(2)}" step="0.05" value="${fx.start}" oninput="uqFxSetK('start', +this.value, true)">
          <div class="uq-fx-sub"><span>only the hook</span><span>hook + video</span></div></div>
        <div><div class="uq-fx-lb">Hook piece (seconds of the file)</div>
          <div class="uq-fx-cut"><input type="number" min="0" max="${(fx.dur || 0).toFixed(1)}" step="0.1" value="${uqFxA(fx).toFixed(1)}" onchange="uqFxSetK('from', +this.value)"><span>–</span>
          <input type="number" min="0" max="${(fx.dur || 0).toFixed(1)}" step="0.1" value="${uqFxB(fx).toFixed(1)}" onchange="uqFxSetK('to', +this.value)"><small>of ${(fx.dur || 0).toFixed(1)} s · or drag the hook’s edges below</small></div></div>
        <div><div class="uq-fx-lb">Hook background</div><div class="uq-fx-seg">${keyBtn('auto', 'Auto')}${keyBtn('none', 'Keep')}${keyBtn('green', 'Green')}${keyBtn('black', 'Black')}</div></div>
        ${uqFxKey(fx) !== 'none' ? sl('sim', 'Strength', 0.05, 0.8, 0.01, '%') + sl('soft', 'Soft edges', 0, 0.5, 0.01, '%') : ''}
        ${sl('fade', 'Hook fades out', 0, 2, 0.1, 's')}
        <div><div class="uq-fx-lb">Sound</div><div class="uq-fx-seg"><button type="button" class="${fx.snd !== 'both' ? 'on' : ''}" onclick="uqFxSetK('snd','creative')">Video</button><button type="button" class="${fx.snd === 'both' ? 'on' : ''}" onclick="uqFxSetK('snd','both')">Video + hook</button></div></div>` : ''}
      </div>
    </div>
    ${fx ? `<div class="uq-fx-tl" id="uq-fx-tl">
      <div class="uq-fx-ruler">${(() => { const st = uqFxStep(L), out = []; for (let x = 0; x <= L + 1e-6; x += st) out.push(`<span style="left:${pct(x)}">${+x.toFixed(1)}s</span>`); return out.join(''); })()}</div>
      <div class="uq-fx-trk"><b>HOOK</b><div class="uq-fx-lane" id="uq-fx-lane-h"><div class="uq-fx-clip is-h" id="uq-fx-clip-h" style="left:0;width:${pct(uqFxN(fx) || L)}" onpointerdown="uqFxCut(event, null)" title="Drag left/right edge (or the clip itself) to cut the hook">
        <i class="uq-fx-hd is-l" title="Drag — cut the start of the hook" onpointerdown="uqFxCut(event,'from')"></i>✦ ${uqEsc(fx.name)}<span id="uq-fx-hlen">${uqFxA(fx) > 0 || uqFxB(fx) < (fx.dur || 0) - 0.05 ? ' · ' + uqFxA(fx).toFixed(1) + '–' + uqFxB(fx).toFixed(1) + ' s' : ''}</span>
        <i class="uq-fx-hd is-r" title="Drag — cut the end of the hook" onpointerdown="uqFxCut(event,'to')"></i></div></div></div>
      <div class="uq-fx-trk"><b>VIDEO</b><div class="uq-fx-lane" id="uq-fx-lane-v">
        <div class="uq-fx-clip is-c" id="uq-fx-clip-c" style="left:${pct(fx.start)};right:0" onpointerdown="uqFxDrag(event)">▶ ${uqEsc(noVid ? 'your video' : uqFiles[0].name)}</div>
        <div class="uq-fx-ov" id="uq-fx-ov" style="left:${pct(fx.start)};width:${pct(Math.max(0, uqFxN(fx) - fx.start))}"><em>together ${Math.max(0, uqFxN(fx) - fx.start).toFixed(1)} s</em></div></div></div>
      <div class="uq-fx-head" id="uq-fx-head"></div>
      <div class="uq-fx-scrub" onpointerdown="uqFxScrub(event)"></div>
    </div>` : ''}`;
  uqFxStart();
}

window.uqFxSetK = function (k, v, live) {
  if (!uqFx) return;
  uqFx[k] = v;
  if (k === 'start') uqFx.start = Math.max(0, Math.min(uqFxN(uqFx) || 30, Math.round(v * 20) / 20));
  if (k === 'from') { uqFx.from = Math.max(0, Math.min(uqFxB(uqFx) - 0.1, Math.round(v * 20) / 20)); if (uqFx.start > uqFxN(uqFx)) uqFx.start = uqFxN(uqFx); }
  if (k === 'to') { uqFx.to = Math.max(uqFxA(uqFx) + 0.1, Math.min(uqFx.dur || v, Math.round(v * 20) / 20)); if (uqFx.start > uqFxN(uqFx)) uqFx.start = uqFxN(uqFx); }
  if (live) {
    const e = document.getElementById('uq-fx-v-' + k);
    if (e) e.textContent = (k === 'sim' || k === 'soft') ? Math.round(v * 100) + '%' : (+v).toFixed(1) + ' s';
    if (k === 'start' || k === 'from' || k === 'to') uqFxTl();
    uqFxPv.t = k === 'start' ? Math.max(0, uqFx.start - 0.6) : uqFxPv.t;
    return;
  }
  uqFxPaint();
};
/* Доріжка: тягнеш кліп відео — міняється старт; живо, без перемальовування всього. */
function uqFxTl() {
  if (!uqFx) return;
  const L = uqFxLen(), pct = s => (Math.max(0, Math.min(L, s)) / L * 100).toFixed(2) + '%';
  const c = document.getElementById('uq-fx-clip-c'), o = document.getElementById('uq-fx-ov');
  if (c) c.style.left = pct(uqFx.start);
  if (o) { o.style.left = pct(uqFx.start); o.style.width = pct(Math.max(0, uqFxN(uqFx) - uqFx.start));
    const em = o.querySelector('em'); if (em) em.textContent = 'together ' + Math.max(0, uqFxN(uqFx) - uqFx.start).toFixed(1) + ' s'; }
  const h = document.getElementById('uq-fx-clip-h'); if (h) h.style.width = pct(uqFxN(uqFx));
  const hl = document.getElementById('uq-fx-hlen'); if (hl) hl.textContent = ' · ' + uqFxA(uqFx).toFixed(1) + '–' + uqFxB(uqFx).toFixed(1) + ' s';
  const n = document.querySelector('#uq-fx .uq-fx-big input'); if (n && document.activeElement !== n) n.value = uqFx.start.toFixed(1);
  const r = document.querySelector('#uq-fx .uq-fx-start'); if (r && document.activeElement !== r) r.value = uqFx.start;
}
window.uqFxDrag = function (e) {
  const lane = document.getElementById('uq-fx-lane-v'); if (!lane || !uqFx) return;
  e.preventDefault();
  const box = lane.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  const x0 = e.clientX, s0 = uqFx.start, L = uqFxLen();
  const mv = ev => { const dx = (ev.clientX - x0) / z; uqFxSetK('start', s0 + dx / (box.width / z) * L, true); };
  const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); uqFxPaint(); };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
};
/* Ручки на краях кліпа HOOK: ліва ріже початок хука, права — кінець.
   Тягнеш — шматок міняється живо (кадр превʼю теж). */
window.uqFxCut = function (e, side) {
  e.preventDefault(); e.stopPropagation();
  const lane = document.getElementById('uq-fx-lane-h'); if (!lane || !uqFx) return;
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1, w = lane.getBoundingClientRect().width / z;
  /* Схопив сам кліп, а не ручку: ближче до лівого краю — ріжемо початок,
     інакше — кінець («тягну, щоб зменшити тривалість»). */
  if (!side) { const c = e.currentTarget.getBoundingClientRect(); side = (e.clientX - c.left) < c.width * 0.25 ? 'from' : 'to'; }
  document.body.classList.add('uq-fx-dragging');
  const x0 = e.clientX, L = uqFxLen(), a0 = uqFxA(uqFx), b0 = uqFxB(uqFx);
  const mv = ev => {
    const ds = (ev.clientX - x0) / z / w * L;
    if (side === 'from') uqFxSetK('from', a0 + ds, true); else uqFxSetK('to', b0 + ds, true);
    uqFxPv.t = side === 'from' ? 0 : Math.max(0, uqFxN(uqFx) - 0.3);
  };
  const up = () => { document.body.classList.remove('uq-fx-dragging'); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); uqFxPaint(); };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
};
window.uqFxScrub = function (e) {
  const tl = document.getElementById('uq-fx-tl'); if (!tl) return;
  const lane = tl.querySelector('.uq-fx-lane'); const b = lane.getBoundingClientRect();
  const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
  const at = ev => { uqFxPv.t = Math.max(0, Math.min(uqFxLen(), ((ev.clientX / z) - b.left / z) / (b.width / z) * uqFxLen())); };
  at(e);
  const up = () => { window.removeEventListener('pointermove', at); window.removeEventListener('pointerup', up); };
  window.addEventListener('pointermove', at); window.addEventListener('pointerup', up);
};

/* ── живе превʼю: canvas + два <video>, ключ рахуємо по пікселях ── */
const uqFxPv = { raf: 0, t: 0, last: 0, play: true, hv: null, cv: null, cvUrl: '', off: null, sound: false };
/* «звук у превʼю»: звук відео, а з «Video + hook» — і звук хука, як буде на виході. */
function uqFxMute() {
  if (uqFxPv.cv) uqFxPv.cv.muted = !uqFxPv.sound;
  if (uqFxPv.hv) uqFxPv.hv.muted = !(uqFxPv.sound && uqFx && uqFx.snd === 'both');
}
window.uqFxSound = function () {
  uqFxPv.sound = !uqFxPv.sound; uqFxMute();
  const b = document.querySelector('#uq-fx .uq-fx-snd');
  if (b) { b.textContent = uqFxPv.sound ? '🔊' : '🔇'; b.classList.toggle('on', uqFxPv.sound); b.title = uqFxPv.sound ? 'Mute the preview' : 'Play the preview with sound'; }
};
function uqFxStop() { if (uqFxPv.raf) cancelAnimationFrame(uqFxPv.raf); uqFxPv.raf = 0; [uqFxPv.hv, uqFxPv.cv].forEach(v => { if (v) v.pause(); }); }
window.uqFxToggle = function () { uqFxPv.play = !uqFxPv.play; const b = document.getElementById('uq-fx-play'); if (b) b.textContent = uqFxPv.play ? '❚❚' : '▶'; };
function uqFxVid(url) { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url; return v; }
function uqFxStart() {
  uqFxStop();
  if (!uqFx) return;
  if (!uqFxPv.hv || uqFxPv.hv.__u !== uqFx.url) { uqFxPv.hv = uqFxVid(uqFx.url); uqFxPv.hv.__u = uqFx.url; }
  const f = typeof uqFiles !== 'undefined' && uqFiles[0];
  if (f && (!uqFxPv.cv || uqFxPv.cv.__f !== f)) { if (uqFxPv.cvUrl) URL.revokeObjectURL(uqFxPv.cvUrl); uqFxPv.cvUrl = URL.createObjectURL(f); uqFxPv.cv = uqFxVid(uqFxPv.cvUrl); uqFxPv.cv.__f = f; }
  if (!f) uqFxPv.cv = null;
  uqFxPv.off = uqFxPv.off || document.createElement('canvas');
  uqFxMute();
  uqFxPv.last = performance.now();
  const sync = (v, want) => {
    if (!v || v.readyState < 2) return false;
    if (want < 0 || (v.duration && want > v.duration)) { if (!v.paused) v.pause(); return false; }
    if (Math.abs(v.currentTime - want) > 0.25 || !uqFxPv.play) { try { v.currentTime = want; } catch (e) {} }
    if (uqFxPv.play && v.paused) v.play().catch(() => {});
    if (!uqFxPv.play && !v.paused) v.pause();
    return true;
  };
  const tick = now => {
    uqFxPv.raf = requestAnimationFrame(tick);
    const cvs = document.getElementById('uq-fx-cv'); if (!cvs || !uqFx) return;
    const dt = (now - uqFxPv.last) / 1000; uqFxPv.last = now;
    const L = uqFxLen();
    if (uqFxPv.play) { uqFxPv.t += dt; if (uqFxPv.t > L) uqFxPv.t = 0; }
    const t = uqFxPv.t, fx = uqFx;
    /* Кадр превʼю — пропорції НАШОГО відео (на виході кадр той самий). */
    const cvv = uqFxPv.cv;
    if (cvv && cvv.videoWidth && cvv.videoHeight) {
      const k = 400 / Math.max(cvv.videoWidth, cvv.videoHeight);
      const w = Math.round(cvv.videoWidth * k), h = Math.round(cvv.videoHeight * k);
      if (cvs.width !== w || cvs.height !== h) { cvs.width = w; cvs.height = h; cvs.parentNode.style.aspectRatio = w + ' / ' + h; }
    }
    const W = cvs.width, H = cvs.height, g = cvs.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const cv = uqFxPv.cv, hv = uqFxPv.hv;
    const cover = (v) => { const vw = v.videoWidth || W, vh = v.videoHeight || H, k = Math.max(W / vw, H / vh); return [(W - vw * k) / 2, (H - vh * k) / 2, vw * k, vh * k]; };
    if (cv && sync(cv, t - fx.start)) { const [x, y, w, h] = cover(cv); g.drawImage(cv, x, y, w, h); }
    if (hv && t < uqFxN(fx) && sync(hv, t + uqFxA(fx))) {
      const o = uqFxPv.off; o.width = W; o.height = H;
      const og = o.getContext('2d', { willReadFrequently: true });
      const [x, y, w, h] = cover(hv); og.drawImage(hv, x, y, w, h);
      const key = uqFxKey(fx), D = uqFxN(fx), F = Math.min(fx.fade || 0, D);
      let fade = 1;
      if (D && F > 0 && t > D - F) fade = Math.max(0, (D - t) / F);
      if (key !== 'none' || fade < 1) {
        const im = og.getImageData(0, 0, W, H), d = im.data;
        const { lo, hi } = uqFxKeyRange(fx);
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], gg = d[i + 1], b = d[i + 2];
          const a = uqFxKeyAlpha(key, r, gg, b, lo, hi);
          d[i + 3] = d[i + 3] * a * fade;
        }
        og.putImageData(im, 0, 0);
      }
      g.drawImage(o, 0, 0);
    }
    const tt = document.getElementById('uq-fx-t'); if (tt) tt.textContent = t.toFixed(1) + ' s';
    const head = document.getElementById('uq-fx-head'), lane = document.querySelector('#uq-fx .uq-fx-lane');
    if (head && lane) { const tl = head.parentNode.getBoundingClientRect(), lb = lane.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.body).zoom) || 1;
      head.style.left = ((lb.left - tl.left) / z + (lb.width / z) * (t / L)) + 'px'; }
  };
  uqFxPv.raf = requestAnimationFrame(tick);
}
