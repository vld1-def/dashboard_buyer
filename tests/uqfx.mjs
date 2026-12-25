/* Унікалізатор: хук поверх відео. Граф ffmpeg з uqPostArgs ганяємо
   справжнім ffmpeg на згенерованих файлах (якщо ffmpeg є в системі), і
   перевіряємо вікно редактора: бібліотека, превʼю, старт і доріжка. */
import { serve, open, checks } from './_harness.mjs';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { ok, done } = checks();
const srv = await serve(8779);
const { browser, page, errs } = await open(8779, { viewport: { width: 1400, height: 900 } });

const g = await page.evaluate(() => {
  const mk = (key, start, snd) => { uqFx = { id: 'x', name: 'snow.mp4', data: new Uint8Array(4), ext: 'mp4', url: '', dur: 3, key, auto: 'black', sim: 0.3, soft: 0.1, start, fade: 0.5, snd }; };
  mk('auto', 2, 'creative');
  const a = uqPostArgs(1, { w: 1090, h: 1090 }, { quality: 23, preset: 'ultrafast' }).args;
  mk('green', 0, 'both');
  const b = uqPostArgs(1, { w: 1090, h: 1090 }, { quality: 23, preset: 'ultrafast' }).args;
  mk('auto', 1, 'both'); uqFx.dur = 64; uqFx.from = 10; uqFx.to = 13;
  const c = uqPostArgs(1, { w: 1090, h: 1090 }, { quality: 23, preset: 'ultrafast' }).args;
  const need = uqPostNeeded();
  uqFx = null;
  return { a, b, c, need, none: uqPostNeeded() };
});
const fcA = g.a[g.a.indexOf('-filter_complex') + 1] || '';
ok('хук вмикає другий прохід', g.need && !g.none, g);
ok('відео зсунуте на старт (2 с чорного під хуком), звук теж', /tpad=start_duration=2\.00/.test(fcA) && /adelay=2000\|2000/.test(fcA), fcA);
ok('Auto з чорним фоном → ключ по чорному, плавне зникнення', fcA.includes('max(max(r(X,Y),g(X,Y)),b(X,Y))/255-(0.2)') && /fade=t=out:st=2\.50:d=0\.50:alpha=1/.test(fcA), fcA);
ok('хук у розмір кадру 1090x1090', /scale=1090:1090:force_original_aspect_ratio=increase,crop=1090:1090/.test(fcA), fcA);
const fcB = g.b[g.b.indexOf('-filter_complex') + 1] || '';
ok('зелений фон → хромакей по зеленому; звук відео + хука', fcB.includes('g(X,Y)-max(r(X,Y),b(X,Y))') && /amix=inputs=2/.test(fcB), fcB);

const ci = g.c.indexOf('fx.mp4');
ok('обрізаний хук: -ss 10 -t 3 перед його входом, зникнення від кінця шматка', g.c[ci - 5] === '-ss' && g.c[ci - 4] === '10.00' && g.c[ci - 3] === '-t' && g.c[ci - 2] === '3.00' && g.c[ci - 1] === '-i'
  && /fade=t=out:st=2\.50/.test(g.c[g.c.indexOf('-filter_complex') + 1]), g.c.slice(ci - 6, ci + 1));
/* ОДИН ПРОХІД: з Effect аргументи звичайного проходу вже містять хук. */
const mg = await page.evaluate(() => {
  uqFx = { id: 'm', name: 'snow.mp4', data: new Uint8Array(4), ext: 'mp4', url: '', dur: 3, key: 'black', auto: 'black', sim: 0.3, soft: 0.1, start: 2, fade: 0.5, snd: 'creative' };
  const p = { crop: 3, volume: 1.5, trim: { head: 0.3, tail: 0.3 } };
  const a = uqBuildArgs(p, { w: 1090, h: 1090, dur: 5 }, '23', 'strip', 'ultrafast', null);
  const plain = uqBuildArgs({ crop: 3 }, { w: 1090, h: 1090, dur: 5 }, '23', 'strip', 'ultrafast', { kind: 'image', dur: 0.1 });
  uqFx = null;
  return { a, merged: p.__merged, plainMerged: !plain.includes('fx.mp4') };
});
const fcM = mg.a[mg.a.indexOf('-filter_complex') + 1] || '';
ok('з Effect — один прохід: хук у тому ж графі, без pp_in', mg.merged && !mg.a.includes('pp_in.mp4') && mg.a.includes('fx.mp4') && /\[mv\]/.test(fcM) && /tpad=start_duration=2/.test(fcM), mg.a.join(' '));
ok('обріз (-t) стоїть перед входом відео, а не перед хуком', mg.a.indexOf('-t') < mg.a.indexOf('-i'), mg.a.slice(0, 8));
ok('гучність і зсув звуку в одному графі', /volume=1\.5dB\[ma\]/.test(fcM) && /\[ma\]aformat.*adelay=2000/.test(fcM), fcM);
ok('з хуком-склейкою (Hook) — як раніше, без об\'єднання', mg.plainMerged);
/* Справжній ffmpeg: вихід 1090x1090, довжина = 2 с + 5 с, є звук. */
let haveFF = true;
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch (e) { haveFF = false; }
if (haveFF) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'uqfx-'));
  const run = (args) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { cwd: d });
  run(['-f', 'lavfi', '-i', 'testsrc=size=1090x1090:rate=30:duration=5', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=5',
       '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', 'pp_in.mp4']);
  run(['-f', 'lavfi', '-i', "nullsrc=size=540x960:rate=30:duration=3,geq=lum='if(gt(random(1),0.995),255,0)':cb=128:cr=128",
       '-f', 'lavfi', '-i', 'sine=frequency=880:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', 'fx.mp4']);
  const strip = a => a.filter((x, i) => !(x === '-bsf:v' || a[i - 1] === '-bsf:v'));
  let errA = '', errB = '';
  try { run(strip(g.a)); } catch (e) { errA = String(e.stderr || e.message).slice(0, 600); }
  const probe = f => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', f], { cwd: d }).toString());
  const pa = errA ? null : probe('pp_out.mp4');
  const v = pa && pa.streams.find(s => s.codec_type === 'video');
  ok('ffmpeg: хук поверх, 1090x1090, 7 с, зі звуком', !errA && v && v.width === 1090 && v.height === 1090
    && Math.abs(+pa.format.duration - 7) < 0.4 && pa.streams.some(s => s.codec_type === 'audio'), errA || pa);
  try { run(strip(g.b)); } catch (e) { errB = String(e.stderr || e.message).slice(0, 600); }
  ok('ffmpeg: зелений ключ і звук хука + відео', !errB, errB);
  // обрізаний хук: шматок 1–2.5 с файлу на 3 с, відео з 1 с → 1 + 5 = 6 с
  const gc = g.c.map(x => x === '10.00' ? '1.00' : x === '3.00' ? '1.50' : x);
  let errC = '';
  try { run(strip(gc)); } catch (e) { errC = String(e.stderr || e.message).slice(0, 600); }
  const pc = errC ? null : probe('pp_out.mp4');
  // один прохід справжнім ffmpeg: вихід 1090x1090, довжина = 2 + (5 − 0.6), зі звуком
  fs.copyFileSync(path.join(d, 'pp_in.mp4'), path.join(d, 'in.mp4'));
  let errM = '';
  const t0 = Date.now();
  try { run(strip(mg.a)); } catch (e) { errM = String(e.stderr || e.message).slice(0, 600); }
  const tM = Date.now() - t0;
  const pm = errM ? null : probe('out.mp4');
  const vm = pm && pm.streams.find(s => s.codec_type === 'video');
  ok('ffmpeg: один прохід — 1090x1090, 6.4 с, зі звуком', !errM && vm && vm.width === 1090 && Math.abs(+pm.format.duration - 6.4) < 0.4
    && pm.streams.some(s => s.codec_type === 'audio'), errM || pm);
  console.log('     (один прохід: ' + tM + ' мс)');
  ok('ffmpeg: обрізаний хук кодується, довжина = старт + відео', !errC && Math.abs(+pc.format.duration - 6) < 0.4, errC || pc && pc.format);
} else ok('ffmpeg у системі немає — граф перевірено лише текстом', true);

/* Вікно редактора. */
const ui = await page.evaluate(async () => {
  try { bootDone(); } catch (e) {} ['boot', 'login-overlay', 'team-first-run'].forEach(i => document.getElementById(i)?.remove());
  openUniqModal();
  const row = !!document.querySelector('#uniq-modal .uqx-fx');
  sb.from = () => { const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: [{ id: 5, kind: 'video', path: 'T/uq/hook/s.mp4', name: 'snow.mp4' }], error: null }) }; return q; };
  sb.storage = { from: () => ({ createSignedUrls: async ps => ({ data: ps.map(p => ({ path: p, signedUrl: 'about:blank#' + p })) }) }) };
  uqFx = { id: 'y', name: 'snow.mp4', data: new Uint8Array(4), ext: 'mp4', url: 'about:blank', dur: 3, key: 'auto', auto: 'black', sim: 0.3, soft: 0.1, start: 0, fade: 0.4, snd: 'creative' };
  uqFxOpen();
  await new Promise(r => setTimeout(r, 120));
  const tiles = document.querySelectorAll('#uq-fx .uq-fx-tile').length;
  const cv = !!document.getElementById('uq-fx-cv');
  uqFxSetK('start', 1.6, true);
  const left1 = document.getElementById('uq-fx-clip-c').style.left;
  const num = document.querySelector('#uq-fx .uq-fx-big input').value;
  const tog = document.getElementById('uq-fx-ov').innerText;
  uqFx.dur = 64; uqFxPaint();
  const labels = document.querySelectorAll('#uq-fx .uq-fx-ruler span').length;
  uqFxSetK('from', 20); uqFxSetK('to', 23);
  const cut = { w: document.getElementById('uq-fx-clip-h').style.width, txt: document.getElementById('uq-fx-hlen').textContent, max: document.querySelector('#uq-fx .uq-fx-big small').textContent, hd: document.querySelectorAll('#uq-fx .uq-fx-hd').length };
  const muted0 = uqFxPv.cv ? uqFxPv.cv.muted : true;
  uqFxPv.cv = uqFxPv.cv || document.createElement('video'); uqFxPv.hv = uqFxPv.hv || document.createElement('video');
  uqFxSound(); const snd1 = { cv: uqFxPv.cv.muted, hv: uqFxPv.hv.muted, btn: document.querySelector('#uq-fx .uq-fx-snd').textContent };
  uqFx.snd = 'both'; uqFxMute(); const snd2 = uqFxPv.hv.muted;
  uqFxSound(); uqFx.snd = 'creative';
  uqFxSetK('key', 'green');
  const sl = document.querySelectorAll('#uq-fx .uq-fx-sl').length;
  uqFxClose();
  const chip = document.querySelector('#uniq-modal .uqx-fx .uqx-chip').innerText;
  uqFx = null;
  return { row, tiles, cv, left1, num, tog, sl, chip, labels, cut, muted0, snd1, snd2 };
});
ok("у унікалізаторі є рядок «Effect»", ui.row, ui);
ok('редактор: бібліотека хуків і живе превʼю', ui.tiles === 1 && ui.cv, ui);
ok('старт 1.6 с: повзунок, число й доріжка разом', ui.num === '1.6' && parseFloat(ui.left1) > 30 && /together 1\.4 s/.test(ui.tog), ui);
ok('шкала секунд не налазить (хук 64 с — до 13 підписів)', ui.labels > 3 && ui.labels <= 13, ui.labels);
ok('хук обрізається: ручки на краях, шматок 20–23 с, старт рахується від шматка', ui.cut.hd === 2 && /20\.0–23\.0 s/.test(ui.cut.txt) && /of 3\.0/.test(ui.cut.max), ui.cut);
ok('превʼю: звук вимкнено, 🔇 → 🔊 вмикає звук відео; з «Video + hook» — і хука', ui.muted0 && ui.snd1.cv === false && ui.snd1.hv === true && ui.snd1.btn === '🔊' && ui.snd2 === false, ui);
ok('зелений фон — повзунки сили й країв', ui.sl === 3, ui.sl);
ok('після Done у рядку видно старт і фон', /video from 1\.6 s/.test(ui.chip) && /no green/.test(ui.chip), ui.chip);
const shr = await page.evaluate(async () => {
  window.myUid = 'me';
  const ups = [], copies = [];
  const rows = [{ id: 7, kind: 'video', path: 'T/uq/hook/a.mp4', name: 'mine.mp4', created_by: 'me', shared: false },
                { id: 8, kind: 'video', path: 'shared/uq/hook/b.mp4', name: 'theirs.mp4', created_by: 'other', shared: true }];
  let asked = '';
  sb.from = () => { const q = { select: () => q, eq: (k, v) => { asked += k + '=' + v + ';'; return q; }, order: () => q,
    limit: async () => ({ data: rows, error: null }), update: u => ({ eq: async () => { ups.push(u); return { error: null }; } }) }; return q; };
  sb.storage = { from: () => ({ createSignedUrls: async ps => ({ data: ps.map(p => ({ path: p, signedUrl: 'about:blank#' + p })) }),
    copy: async (a, b) => { copies.push([a, b]); return { error: null }; } }) };
  await uqLibOpen('hook');
  const tiles = [...document.querySelectorAll('#uq-lib .lc-tile')].map(x => x.innerText.replace(/\s+/g, ' '));
  const dels = document.querySelectorAll('#uq-lib .uq-lib-del').length;
  await uqLibShare(7);
  const after = document.querySelector('#uq-lib .uq-lib-share').innerText;
  uqLibClose();
  return { asked, tiles, dels, ups, copies, after };
});
ok('бібліотека: не фільтрує по команді — видно своє і спільне всіх баєрів', !/team_name/.test(shr.asked) && shr.tiles.length === 2, shr);
ok('чуже спільне — з міткою Shared, без видалення; своє — кнопка Share', /Share/.test(shr.tiles[0]) && /Shared/.test(shr.tiles[1]) && shr.dels === 1, shr.tiles);
ok('Share: файл копіюється в shared/…, рядок shared = true', shr.copies[0] && shr.copies[0][1] === 'shared/uq/hook/a.mp4' && shr.ups[0].shared === true && shr.ups[0].path === 'shared/uq/hook/a.mp4' && /✓ Shared/.test(shr.after), shr);
const none = await page.evaluate(() => {
  const sel = document.getElementById('uq-strength');
  const opts = [...sel.options].map(o => o.value);
  sel.value = 'none'; sel.dispatchEvent(new Event('change'));
  const p = uqPickParams(), dim = document.getElementById('uq-params').classList.contains('uq-none'), note = !!document.getElementById('uq-none-note');
  const args = uqBuildArgs(p, { w: 1090, h: 1090, dur: 5 }, '23', 'strip', 'ultrafast');
  const vf = args[args.indexOf('-vf') + 1] || '';
  sel.value = 'mid'; sel.dispatchEvent(new Event('change')); uqApplyPreset();
  const p2 = uqPickParams();
  return { opts, p, dim, note, vf, back: Object.keys(p2).length, undim: !document.getElementById('uq-params').classList.contains('uq-none') };
});
ok('Strength має None (першим)', none.opts[0] === 'none', none.opts);
ok('None: параметри не застосовуються — без кропу, кольору, зерна', Object.keys(none.p).length === 0 && !/crop=|eq=|noise=|rotate=/.test(none.vf) && none.dim && none.note, none);
ok('назад на Medium — параметри знову працюють', none.back > 0 && none.undim, none);
ok('сторінка без помилок', errs.length === 0, errs);
await browser.close(); srv.close();
done();
