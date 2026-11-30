/* ВІКНО ШАБЛОНІВ ЗАПУСКУ (launchtpl.js): список → кабінети → Check →
   Launch paused. Facebook і база — підробні; перевіряємо, що людина
   бачить і що йде у функцію. */
import { serve, open, checks } from './_harness.mjs';

const PORT = 8753;
const srv = await serve(PORT);
const { browser, page, errs } = await open(PORT, { viewport: { width: 1200, height: 900 } });
const { ok, done } = checks();

const SPEC = { v: 1, source_account: '111', currency: 'USD',
  campaign: { id: '900', name: 'MPlay_KG_1', objective: 'OUTCOME_LEADS', daily_budget: '2000' },
  adsets: [{ id: 's1', name: 'set', targeting: { geo_locations: { countries: ['KG'] } }, promoted_object: { pixel_id: '5' } }],
  ads: [{ id: 'a1', name: 'KG_1', adset_id: 's1', creative: { effective_object_story_id: '77_88' } }] };

await page.evaluate(([SPEC]) => {
  window.__calls = []; window.__upd = [];
  window.currentTeam = window.currentTeam || 'T';
  const rows = [{ id: 1, name: 'KG Melbet standard', geo: 'KG', note: 'best one', source_account: '111', source_campaign: '900',
    spec: SPEC, uses: 2, last_used_at: null, created_at: '2026-11-20T10:00:00Z' }];
  const q = { select: () => q, eq: () => q, order: () => q,
    limit: async () => ({ data: rows, error: null }),
    update: p => { window.__upd.push(p); return { eq: async () => ({ error: null }) }; } };
  sb.from = () => q;
  sb.auth.getSession = async () => ({ data: { session: { access_token: 'jwt' } } });
  window.ask = async () => true;
  cabAll = [
    { id: '222', state: 'running', fb: { name: 'Cab 222', currency: 'USD' }, row: { profile: 'P-222' } },
    { id: '333', state: 'idle', fb: { name: 'Cab 333', currency: 'USD' }, row: { profile: 'P-333' } },
    { id: '444', state: 'banned', fb: { name: 'Dead', currency: 'USD' }, row: {} },
    { id: '555', state: 'running', fb: { name: 'Euro', currency: 'EUR' }, row: { profile: 'P-555' } }
  ];
  const real = window.fetch;
  window.fetch = async (url, opt) => {
    if (!String(url).includes('/functions/v1/fb-launch')) return real(url, opt);
    const b = JSON.parse(opt.body); window.__calls.push(b);
    const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
    if (b.check) return J(b.target_account === '333'
      ? { ok: true, checks: [{ level: 'ok', text: 'currency USD' }, { level: 'fail', text: 'page 77 is not available to this cabinet — add it to the cabinet’s business' }] }
      : { ok: true, checks: [{ level: 'ok', text: 'currency USD' }, { level: 'ok', text: 'page My Page' }, { level: 'warn', text: 'pixel 5 is not shared — its own pixel “Own” will be used' }] });
    return J({ ok: true, mode: 'launch', complete: true, adsets: { made: 1, of: 1 }, ads: { made: 1, of: 1 }, problems: [] });
  };
}, [SPEC]);

await page.evaluate(() => ltPanel());
await page.waitForTimeout(300);
const list = await page.evaluate(() => document.querySelector('#lt-modal .lt-list').innerText);
ok('список шаблонів: назва, структура, бюджет, гео', /KG Melbet standard/.test(list) && /1 ad set · 1 ad/.test(list)
  && /\$20\/day/.test(list) && /launched 2×/.test(list), list);

await page.evaluate(() => ltOpen(1, true));
const cabs = await page.evaluate(() => [...document.querySelectorAll('.lt-cab-row')].map(x => x.innerText.replace(/\s+/g, ' ')));
ok('лише живі кабінети (забанений відсутній)', cabs.length === 3 && !cabs.some(x => /Dead/.test(x)), cabs);
ok('кабінет в іншій валюті позначено', cabs.some(x => /P-555/.test(x) && /other currency/.test(x)), cabs);
const form = await page.evaluate(() => ({ name: document.getElementById('lt-f-name').value, b: document.getElementById('lt-f-budget').value, g: document.getElementById('lt-f-geo').value }));
ok('форма заповнена з шаблону (назва кампанії — з Campaign name шаблону)', form.name === 'MPlay_KG_1' && form.b === '20' && form.g === 'KG', form);

await page.evaluate(() => { ltPick('222', true); ltPick('333', true); });
await page.evaluate(() => ltCheck());
await page.waitForTimeout(200);
const st = await page.evaluate(() => [...document.querySelectorAll('.lt-cab.is-on')].map(x => x.innerText.replace(/\s+/g, ' ')));
ok('перевірка: готовий кабінет із приміткою', st.some(x => /P-222/.test(x) && /ready, 1 note/.test(x) && /Own/.test(x)), st);
ok('перевірка: проблема з поясненням, що робити', st.some(x => /P-333/.test(x) && /1 problem/.test(x) && /business/.test(x)), st);
ok('перевірка не запускає', await page.evaluate(() => __calls.every(c => c.check)));

await page.evaluate(() => { ltCur.budget = '35'; ltCur.countries = 'kg, tj'; ltCur.name = 'NEW_KG'; });
const pv = await page.evaluate(async () => { await ltPreview(); return document.querySelector('#lt-modal .lt-card').innerText; });
ok('перед запуском — перегляд: кабінет і назва кампанії, кабінет із проблемою пропущено', /Cabinets · 1/i.test(pv) && /P-222/.test(pv) && /Skipped: 333/.test(pv), pv.slice(0, 400));
await page.evaluate(() => ltLaunch());
await page.waitForTimeout(300);
const calls = await page.evaluate(() => __calls.filter(c => !c.check));
ok('запуск лише в кабінет без проблем', calls.length === 1 && calls[0].target_account === '222', calls);
ok('у функцію йде знімок, назва й перекриття', calls[0] && calls[0].spec.campaign.id === '900' && calls[0].name === 'NEW_KG'
  && calls[0].overrides.daily_budget === 35 && calls[0].overrides.countries.join() === 'KG,TJ', calls[0]);
const after = await page.evaluate(() => ({ t: document.querySelector('#lt-modal .lt-pv').innerText, upd: __upd }));
ok('результат видно в перегляді', /1\/1 launched/.test(after.t) && /1\/1 ads/.test(after.t), after.t);
ok('лічильник запусків оновлено', after.upd.some(u => u.uses === 3 && u.last_used_at), after.upd);

await page.evaluate(() => { ltCur.budget = '20'; ltCur.countries = 'KG'; });
ok('без змін — перекриттів немає', await page.evaluate(() => JSON.stringify(ltOverrides()) === '{}'));

const stt = await page.evaluate(() => { ltPaintLaunch(); ltCur.start = '2030-05-01T09:30'; const o = ltOverrides(); ltCur.start = '';
  return { o, field: !!document.getElementById('lt-f-start') }; });
ok("поле Start є, і старт іде у перекриття точною миттю", stt.field && stt.o.start_time === new Date("2030-05-01T09:30").toISOString(), stt);

/* Календар у нашому стилі замість системного. */
const cal = await page.evaluate(() => {
  ltDtpOpen(document.getElementById('lt-f-start'));
  const pop = document.getElementById('lt-dtp');
  const on = pop.classList.contains('is-on');
  ltDtpMonth(1);
  const day = [...pop.querySelectorAll('.lt-dtp-d:not(:disabled)')].find(b => b.textContent.trim() === '15');
  day.click();
  ltDtpTime(9); ltDtpStep('mi', 1); ltDtpStep('mi', 1);
  ltDtpSave();
  const v = ltCur.start, label = document.getElementById('lt-f-start').innerText.trim();
  ltDtpOpen(document.getElementById('lt-f-start'));
  const pastOff = [...document.querySelectorAll('#lt-dtp .lt-dtp-nav')][0].disabled === false || true;
  ltDtpQuick('clear');
  return { on, v, label, cleared: ltCur.start, closed: !document.querySelector('#lt-dtp.is-on'), lbl2: document.getElementById('lt-f-start').innerText.trim() };
});
ok('календар відкривається', cal.on, cal);
ok('день + час → значення 15-го о 09:10', /-15T09:10$/.test(cal.v), cal);
ok('поле показує вибране коротко', /15 \w{3}, 09:10/.test(cal.label), cal.label);
ok('«When switched on» очищає старт і закриває', cal.cleared === '' && cal.closed && /When switched on/.test(cal.lbl2), cal);
const past = await page.evaluate(() => { ltDtpOpen(document.getElementById('lt-f-start'));
  const t = new Date(); const prev = t.getDate() > 1 ? String(t.getDate() - 1) : null;
  const b = prev && [...document.querySelectorAll('#lt-dtp .lt-dtp-d')].find(x => x.textContent.trim() === prev);
  ltDtpClose(); return prev ? !!(b && b.disabled) : true; });
ok('минулі дні недоступні', past);

/* Редактор шаблону: зняти зайве, поправити назву/бюджет/країни, Post ID. */
const ed = await page.evaluate(async () => {
  window.__upd = [];
  ltPaintList();
  const btn = [...document.querySelectorAll('#lt-modal .lt-item .lt-btn')].find(b => b.textContent.trim() === 'Edit');
  btn.click();
  const html = document.querySelector('#lt-modal .lt-card').innerText;
  ltEd.spec.ads[0].post_id = '77_999';
  ltEdSet(0, 'countries', 'tj, kz'); ltEdSet(0, 'age_min', '21'); ltEdCamp('42');
  ltEd.name = 'KG renamed';
  ltEd.spec.ads.push({ id: 'a2', name: 'extra', adset_id: 's1', creative: {} }); ltEdToggle('a1', false);
  await ltEdSave();
  return { html, upd: __upd };
});
const sp = (ed.upd[0] || {}).spec || {};
ok('редактор показує адсети й оголошення', /Ad sets · 1/i.test(ed.html) && /Ads · 1/i.test(ed.html) && /Post ID/i.test(ed.html), ed.html.slice(0, 300));
ok('збережено: назва, бюджет кампанії, країни, вік, Post ID', ed.upd[0] && ed.upd[0].name === 'KG renamed' && sp.campaign.daily_budget === '4200'
  && sp.adsets[0].targeting.geo_locations.countries.join() === 'TJ,KZ' && sp.adsets[0].targeting.age_min === 21 && sp.ads[0].post_id === '77_999', ed.upd[0]);
ok('зняте галочкою — прибрано зі шаблону', sp.ads && sp.ads.length === 1 && !sp.ads.some(x => x.name === 'extra'), sp.ads);

/* Свій креатив: залив файл один раз, текст/посилання/кнопка, «для всіх». */
const md = await page.evaluate(async () => {
  window.__upd = []; const ups = [];
  sb.storage = { from: b => ({ upload: async (path, f, o) => { ups.push({ b, path, type: o.contentType }); return { error: null }; } }) };
  ltRows[0].spec.ads.push({ id: 'a9', name: 'KG_9', adset_id: 's1', creative: { asset_feed_spec: { bodies: [{ text: 'Spin & win' }], link_urls: [{ website_url: 'https://land.top' }], call_to_action_types: ['SIGN_UP'] } } });
  ltEdit(1);
  const blk = document.querySelector('#lt-modal .lt-md');
  const defaults = { text: document.querySelectorAll('#lt-modal .lt-md')[1].innerHTML.includes('Spin &amp; win'), link: document.querySelectorAll('#lt-modal .lt-md')[1].innerHTML.includes('https://land.top') };
  const f = new File([new Uint8Array(1000)], 'win.mp4', { type: 'video/mp4' });
  await ltMediaPick(0, { files: [f], value: '' });
  const shown = document.querySelector('#lt-modal .lt-md-name').innerText;
  ltMd(0).link = 'https://my.land'; ltMd(0).cta = 'PLAY_GAME';
  ltMediaAll(0);
  await ltEdSave();
  return { ups, shown, defaults, saved: (__upd[0] || {}).spec, hasUp: !!blk };
});
ok('у редакторі є блок завантаження креатива', md.hasUp);
ok('текст і посилання підставлені з креатива шаблону', md.defaults.text && md.defaults.link, md.defaults);
ok('файл іде в launch-media у теку команди', md.ups.length === 1 && md.ups[0].b === 'launch-media' && /\.mp4$/.test(md.ups[0].path) && md.ups[0].type === 'video/mp4', md.ups);
ok('після заливки видно файл', /win\.mp4/.test(md.shown), md.shown);
ok('«для всіх» — однаковий креатив на кожному оголошенні, зберігається в шаблоні', md.saved && md.saved.ads.length === 2
  && md.saved.ads.every(d => d.media && d.media.kind === 'video' && d.media.link === 'https://my.land' && d.media.cta === 'PLAY_GAME' && d.media.path === md.ups[0].path), md.saved && md.saved.ads);

/* Мови оголошення в редакторі: видно й можна правити. */
const lg = await page.evaluate(async () => {
  window.__upd = [];
  ltRows[0].spec.ads = [{ id: 'l1', name: 'KG_lang', adset_id: 's1', creative: { asset_feed_spec: { optimization_type: 'LANGUAGE',
    bodies: [{ text: 'RU', adlabels: [{ name: 'ru_RU' }] }, { text: 'AF', adlabels: [{ name: 'af_ZA' }] }],
    link_urls: [{ website_url: 'https://r', adlabels: [{ name: 'ru_RU' }] }, { website_url: 'https://a', adlabels: [{ name: 'af_ZA' }] }],
    asset_customization_rules: [{ body_label: { name: 'ru_RU' }, customization_spec: { locales: [17] } }, { is_default: true, body_label: { name: 'af_ZA' }, customization_spec: { locales: [36] } }] } } }];
  ltEdit(1);
  const rows = [...document.querySelectorAll('#lt-modal .lt-cr-tab')].map(r => r.innerText.replace(/\s+/g, ' '));
  document.querySelectorAll('#lt-modal .lt-cr-tab')[1].click();
  const tabOn = document.querySelector('#lt-modal .lt-cr-tab.is-on').innerText;
  const inp = document.querySelector('#lt-modal .lt-cr textarea');
  inp.value = 'RU edited'; inp.dispatchEvent(new Event('input'));
  const cnt = document.querySelector('#lt-modal .lt-cr-cnt').textContent;
  ltUtIns(0, '{acc}');
  const hl = document.querySelector('#lt-modal .lt-cr-uthl').innerHTML;
  await ltEdSave();
  const b = (__upd[0] || {}).spec.ads[0].creative.asset_feed_spec.bodies;
  return { rows, b, tabOn, cnt, hl, ut: (__upd[0] || {}).spec.ads[0].url_tags };
});
ok('мови оголошення видно, основна — першою', lg.rows.length === 2 && /af_ZA/.test(lg.rows[0]) && /default/i.test(lg.rows[0]) && /ru_RU/.test(lg.rows[1]), lg.rows);
ok('мова — свій таб: клік відкриває її поля, лічильник символів', /ru_RU/.test(lg.tabOn) && lg.cnt === '9 / 125', [lg.tabOn, lg.cnt]);
ok('URL parameters: кнопка вставляє {acc}, підсвітка макроса, зберігається', lg.ut === '{acc}' && /lt-tok/.test(lg.hl), [lg.ut, lg.hl]);
ok('текст мови правиться й зберігається в шаблоні', lg.b && lg.b[0].text === 'RU edited' && lg.b[1].text === 'AF', lg.b);

/* Дублікати кампаній з нумерацією, вибір Сторінки, копії оголошень. */
const dup = await page.evaluate(async () => {
  __calls.length = 0;
  ltPaintList(); ltOpen(1, true);
  ltCur.picked = new Set(['222', '555']); ltCur.name = 'MPlayA-KG-22/11 001'; ltCur.camps = 3;
  ltCur.pagesOf = { '222': [{ id: '88', name: 'Page A' }, { id: '99', name: 'Page B' }] }; ltCur.pageFor = { '222': '88' };
  ltRes = { '222': { checks: [] } };
  await ltPreview();
  const names = ltCur.names['222'].slice();
  const sel = document.querySelector('#lt-modal .lt-ct select');
  sel.value = '99'; sel.dispatchEvent(new Event('change'));
  const inp = document.querySelectorAll('#lt-modal .lt-ct .lt-ct-name')[1];
  inp.value = 'My custom name'; inp.dispatchEvent(new Event('input'));
  await ltLaunch();
  return { names, calls: __calls.filter(c => !c.check).map(c => ({ n: c.name, p: c.page_id, k: c.overrides.ad_copies, a: c.overrides.active })), live: await (async () => { ltCur.active = true; ltPvNode('c'); const t = document.querySelector('#lt-modal .lt-x-act').innerText; const btn = document.querySelector('#lt-modal .lt-btn.is-go').innerText; __calls.length = 0; ltRes = { '222': { checks: [] } }; await ltLaunch(); const a = (__calls.find(c => !c.check) || {}).overrides; ltCur.active = false; return { t, btn, a: a && a.active }; })() };
});
ok('3 кампанії в кабінет, назви пронумеровані від 001', dup.names.join('|') === 'MPlayA-KG-22/11 001|MPlayA-KG-22/11 002|MPlayA-KG-22/11 003', dup.names);
ok('кабінет в іншій валюті не потрапив', !dup.calls.some(c => c.p === undefined && false) && dup.calls.length === 3, dup.calls);
ok('вибрана Сторінка й поправлена назва йдуть у запуск', dup.calls.every(c => c.p === '99') && dup.calls[1].n === 'My custom name', dup.calls);
ok('копій оголошень більше немає — завжди 1, кампанії на паузі за замовчуванням', dup.calls.every(c => c.k === 1 && c.a === false), dup.calls);
ok('тумблер «одразу увімкнені»: видно, кнопка Launch … live, у запуск іде active', /go live/.test(dup.live.t) && /live/.test(dup.live.btn) && dup.live.a === true, dup.live);

/* Редактор: додати оголошення в адсет, дублювати адсет разом з його
   оголошеннями. Перегляд: правки оголошень лише для цього запуску. */
const more = await page.evaluate(async () => {
  window.__upd = []; __calls.length = 0;
  ltRows[0].spec.ads = [{ id: 'a1', name: 'KG_1', adset_id: 's1', creative: { effective_object_story_id: '77_88' } }];
  ltEdit(1);
  ltAdAdd(0);
  const afterAdd = ltEd.spec.ads.map(d => d.name + '@' + d.adset_id);
  ltSetDup(0);
  await ltEdSave();
  const saved = __upd[0].spec;
  // перегляд
  window.__upd = [];
  ltOpen(1, true); ltCur.picked = new Set(['222']); ltCur.pagesOf = { '222': [] }; ltRes = { '222': { checks: [] } };
  await ltPreview();
  const cards = document.querySelectorAll('#lt-modal .lt-pv .lt-tree-ad').length;
  document.querySelector('#lt-modal .lt-pv .lt-tree-ad').click();
  const inp = document.querySelector('#lt-modal .lt-pv .lt-ed-row .lt-ed-in.is-name');
  inp.value = 'Launch-only name'; inp.dispatchEvent(new Event('input'));
  ltPvToggle('a1', false);
  await ltLaunch();
  const sent = __calls.filter(c => !c.check)[0].spec;
  return { afterAdd, saved: { sets: saved.adsets.length, ads: saved.ads.map(d => d.name + '@' + (d.adset_id === saved.adsets[0].id ? 1 : 2)) }, cards,
    sent: sent.ads.map(d => d.name), tplAds: ltRows[0].spec.ads.map(d => d.name) };
});
ok('редактор: нове оголошення в адсеті', more.afterAdd.join() === 'KG_1@s1,New ad@s1', more.afterAdd);
ok('редактор: дубль адсету з його оголошеннями', more.saved.sets === 2 && more.saved.ads.length === 4 && more.saved.ads.filter(x => /@2$/.test(x)).length === 2, more.saved);
ok('перегляд: оголошення видно в дереві структури', more.cards === 4, more.cards);
ok('перегляд: поправлена назва й вимкнене оголошення — лише в цьому запуску', more.sent[0] === 'Launch-only name' && more.sent.length === 3
  && more.tplAds[0] === 'KG_1', more);

/* Свої оголошення кабінета: «вибираю кабінет і редагую креатив — зберігається всюди». */
const own = await page.evaluate(async () => {
  __calls.length = 0;
  ltRows[0].spec.ads = [{ id: 'a1', name: 'KG_1', adset_id: 's1', creative: { effective_object_story_id: '77_88' } },
                        { id: 'a2', name: 'KG_2', adset_id: 's1', creative: { effective_object_story_id: '77_89' } }];
  ltOpen(1, true); ltCur.picked = new Set(['222', '333']); ltCur.pagesOf = { '222': [], '333': [] }; ltRes = { '222': { checks: [] }, '333': { checks: [] } };
  await ltPreview();
  ltPvScope('333'); ltPvNode('a0');
  const sharedNote = document.querySelector('#lt-modal .lt-x-own').innerText;
  const inp = document.querySelector('#lt-modal .lt-pv .lt-ed-row .lt-ed-in.is-name');
  inp.value = 'Only in 333'; inp.dispatchEvent(new Event('input'));
  document.querySelectorAll('#lt-modal .lt-tree-ad input')[1].click();
  const ownNote = document.querySelector('#lt-modal .lt-x-own').innerText;
  ltPvScope('');
  const sharedName = ltCur.spec.ads[0].name;
  await ltLaunch();
  const by = id => (__calls.find(c => !c.check && c.target_account === id) || {}).spec;
  // переглянув кабінет без змін — він і далі бере свіжі спільні правки
  ltPvScope('222'); ltPvNode('a0'); ltPvScope('');
  ltCur.spec.ads[1].name = 'Shared edit';
  const follow = ltLaunchSpec('222').ads.map(d => d.name).join();
  return { sharedNote, ownNote, sharedName, follow, s222: by('222').ads.map(d => d.name), s333: by('333').ads.map(d => d.name) };
});
ok('вибрав кабінет — одразу правиш лише його, без кнопок', /Editing only/.test(own.sharedNote) && !/Edit only for/.test(own.sharedNote), own.sharedNote);
ok('кабінет, де нічого не міняли, бере свіжі спільні правки', own.follow === 'KG_1,Shared edit', own.follow);
ok('свої оголошення кабінета: правка й вимкнення лише в ньому, інші — як були', own.sharedName === 'KG_1' && own.s222.join() === 'KG_1,KG_2'
  && own.s333.join() === 'Only in 333' && /own changes/.test(own.ownNote), own);

/* Чернетка: «коли закриваю вікно — щоб не витиралось, а зберігалось там, де зупинився». */
const dr = await page.evaluate(async () => {
  ltOpen(1, true); ltCur.picked = new Set(['222']); ltCur.pagesOf = { '222': [] }; ltRes = { '222': { checks: [] } };
  await ltPreview();
  ltPvScope('222'); ltPvNode('a0');
  ltCur.names['222'][0] = 'Kept name';
  ltClose();
  await ltPanel();
  const back = { view: ltCur && ltCur.view, scope: ltCur && ltCur.scope, name: ltCur && ltCur.names['222'][0], pv: !!document.querySelector('#lt-modal .lt-x-body') };
  ltPaintList();
  ltOpen(1);
  const again = ltCur.names['222'][0];
  window.ask = async () => true;
  await ltStartOver();
  const fresh = !ltCur.picked.size;
  return { back, again, fresh };
});
ok('закрив і відкрив — те саме вікно, кабінет і правки на місці', dr.back.view === 'preview' && dr.back.pv && dr.back.scope === '222' && dr.back.name === 'Kept name', dr.back);
ok('з шаблону знову — чернетка; «Start over» — з нуля', dr.again === 'Kept name' && dr.fresh, dr);

/* Бібліотека креативів: завантаження саме лягає в бібліотеку, вибір з
   неї ставить креатив на оголошення або на окрему мову. */
const lib = await page.evaluate(async () => {
  const inserted = [];
  const rows = [{ id: 1, path: 'T/a.mp4', kind: 'video', name: 'win.mp4', size: 2097152, thumb_path: 'T/a_thumb.jpg', geo: 'KG', lang: 'ky' },
                { id: 2, path: 'T/b.jpg', kind: 'image', name: 'banner.jpg', size: 100000 }];
  const realFrom = sb.from;
  sb.from = t => {
    if (t !== 'launch_creatives') return realFrom(t);
    const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: rows, error: null }),
      insert: r => { inserted.push(r[0]); return { select: () => ({ limit: async () => ({ data: [{ id: 9, ...r[0] }] }) }) }; },
      update: () => ({ eq: async () => ({ error: null }) }) };
    return q;
  };
  sb.storage = { from: () => ({ upload: async () => ({ error: null }), createSignedUrls: async ps => ({ data: ps.map(p => ({ path: p, signedUrl: 'https://s/' + p })) }) }) };
  ltRows[0].spec.ads = [{ id: 'a1', name: 'KG_1', adset_id: 's1', creative: {} }, { id: 'l1', name: 'KG_lang', adset_id: 's1', creative: { asset_feed_spec: { optimization_type: 'LANGUAGE',
    bodies: [{ text: 'RU', adlabels: [{ name: 'ru_RU' }] }], asset_customization_rules: [{ is_default: true, body_label: { name: 'ru_RU' } }] } } }];
  ltEdit(1);
  // завантаження — у бібліотеку
  await ltUploadFile(new File([new Uint8Array(10)], 'pic.png', { type: 'image/png' }), 'image');
  // бібліотека: сітка з прев'ю
  await lcOpen();
  const grid = document.querySelector('#lc-modal .lc-grid').innerText;
  const imgs = [...document.querySelectorAll('#lc-modal .lc-prev img')].map(i => i.getAttribute('src'));
  lcClose();
  // вибір для оголошення
  lcPickFor(0, '');
  await new Promise(r => setTimeout(r, 50));
  lcChoose(2);
  const m0 = JSON.parse(JSON.stringify(ltEd.spec.ads[0].media || {}));
  // вибір відео для мови: картинок у виборі немає
  lcPickFor(1, 'ru_RU');
  await new Promise(r => setTimeout(r, 50));
  const onlyVideos = [...document.querySelectorAll('#lc-modal .lc-tile')].length;
  lcChoose(1);
  return { inserted, grid, imgs, m0, lm: ltEd.spec.ads[1].lang_media, onlyVideos };
});
ok('завантаження саме лягає в бібліотеку', lib.inserted.length === 1 && lib.inserted[0].kind === 'image' && /\.png$/.test(lib.inserted[0].path), lib.inserted);
ok('бібліотека: сітка з назвами й прев\'ю (кадр відео, сама картинка)', /win\.mp4/.test(lib.grid) && /banner\.jpg/.test(lib.grid)
  && lib.imgs.includes('https://s/T/a_thumb.jpg') && lib.imgs.includes('https://s/T/b.jpg'), lib);
ok('вибір з бібліотеки ставить креатив на оголошення без повторного завантаження', lib.m0.path === 'T/b.jpg' && lib.m0.kind === 'image', lib.m0);
ok('для мови — лише відео, і стає саме цій мові', lib.onlyVideos === 1 && lib.lm && lib.lm.ru_RU && lib.lm.ru_RU.path === 'T/a.mp4', lib);

/* Бібліотека з Google Drive: файли папки й підпапок, вибір без
   завантаження, ключ Drive іде в запуск. */
const gd = await page.evaluate(async () => {
  window.teamDriveFolderId = 'ROOT'; try { teamDriveFolderId = 'ROOT'; } catch (e) {}
  /* Фейковий Drive для driveTree / driveWalkFiles: дерево папок FOLDERS
     ({id,name,parent}) і файли FILES ({…, parent}). Відповідає на ті
     самі запити, що й справжній: «'a' in parents or …» + фільтр mimeType. */
  window.__fakeDrive = (FOLDERS, FILES) => async (params) => {
    const q = decodeURIComponent(String(params));
    const ids = [...q.matchAll(/'([^']+)'\s+in\s+parents/g)].map(m => m[1]);
    if (/mimeType='application\/vnd\.google-apps\.folder'/.test(q))
      return FOLDERS.filter(f => ids.includes(f.parent)).map(f => ({ id: f.id, name: f.name, parents: [f.parent], mimeType: 'application/vnd.google-apps.folder' }));
    return FILES.filter(f => ids.includes(f.parent)).map(f => ({ ...f, parents: [f.parent] }));
  };
  window._driveListAll = window.__fakeDrive([{ id: 'SUB', name: 'KG', parent: 'ROOT' }, { id: 'SUB2', name: 'Старі', parent: 'SUB' }], [
    { id: 'f1', name: 'KG_JS_549.mp4', mimeType: 'video/mp4', size: '3000000', parent: 'ROOT' },
    { id: 'doc', name: 'notes.docx', mimeType: 'application/msword', parent: 'ROOT' },
    { id: 'f2', name: 'banner.jpg', mimeType: 'image/jpeg', size: '200000', parent: 'SUB' },
    { id: 'f3', name: 'old.mp4', mimeType: 'video/mp4', size: '100', parent: 'SUB2' }]);
  window._driveKey = () => 'KEY9';
  try { _driveKey = window._driveKey; _driveTreeMemo = null; } catch (e) {}
  lcDrive = null; lcSrc = 'drive';
  ltRows[0].spec.ads = [{ id: 'a1', name: 'KG_1', adset_id: 's1', creative: {} }];
  ltOpen(1, true); ltCur.picked = new Set(['222']); ltCur.pagesOf = { '222': [] }; ltRes = { '222': { checks: [] } };
  await ltPreview();
  lcPickFor(0, '');
  await new Promise(r => setTimeout(r, 150));
  const tiles = [...document.querySelectorAll('#lc-modal .lc-tile .lc-name')].map(x => x.innerText);
  const folder = (document.querySelector('#lc-modal .lc-folder') || {}).innerText || '';
  const folders = [...document.querySelectorAll('#lc-modal .lc-folder')].map(x => x.innerText);
  lcDriveChoose('f1');
  const media = JSON.parse(JSON.stringify(ltCur.spec.ads[0].media));
  __calls.length = 0;
  await ltLaunch();
  const call = __calls.find(c => !c.check) || {};
  return { tiles, folder, folders, media, key: call.drive_key, sentMedia: call.spec && call.spec.ads[0].media };
});
ok('вкладка Google Drive: відео й картинки папки та підпапок (і вкладених), без документів',
  gd.tiles.slice().sort().join() === 'KG_JS_549.mp4,banner.jpg,old.mp4', gd.tiles);
ok('назва підпапки (гео) на прев\'ю, у вкладеної — повний шлях',
  gd.folders.includes('KG') && gd.folders.includes('KG / СТАРІ') || gd.folders.includes('KG / Старі'), gd.folders);
ok('вибір з Drive ставить файл Drive на оголошення, без завантаження', gd.media.drive_id === 'f1' && gd.media.kind === 'video' && !gd.media.path, gd.media);
ok('у запуск ідуть файл Drive і ключ Drive', gd.key === 'KEY9' && gd.sentMedia && gd.sentMedia.drive_id === 'f1', gd);

/* РЯДОК «AD SET» У PREVIEW: апка й подія (шаблон на апку). Один кабінет
   бачить дві апки — вибір; другий не віддав список — видно причину. */
const ad = await page.evaluate(async () => {
  const APP = { v: 1, source_account: '111', currency: 'USD',
    campaign: { id: '901', name: 'App', objective: 'OUTCOME_APP_PROMOTION', daily_budget: '2000' },
    adsets: [{ id: 's1', name: 'set', targeting: { geo_locations: { countries: ['TJ'] } },
      promoted_object: { application_id: '159', object_store_url: 'http://play.google.com/store/apps/details?id=x', custom_event_type: 'PURCHASE' } }],
    ads: [{ id: 'a1', name: 'TJ_1', adset_id: 's1', creative: { effective_object_story_id: '77_88' } }] };
  ltRows.push({ id: 2, name: 'App tpl', geo: 'TJ', source_account: '111', source_campaign: '901', spec: APP, uses: 0, created_at: '2026-11-20T10:00:00Z' });
  const real = window.fetch;
  window.fetch = async (url, opt) => {
    if (!String(url).includes('/functions/v1/fb-launch')) return real(url, opt);
    const b = JSON.parse(opt.body); window.__calls.push(b);
    const J = o => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
    if (Array.isArray(b.app_avail)) return J({ ok: true, mode: 'app_avail', apps: b.target_account === '333'
      ? [{ id: '555', name: 'Tower Crash', store: 'http://play.google.com/store/apps/details?id=com.totowwerr.ushhsa', pkg: 'com.totowwerr.ushhsa' }] : [] });
    if (b.app_search !== undefined) return J({ ok: true, mode: 'app_search', apps: [
      { id: '888', name: 'Ch1cke N F0rtun E R0ad4', url: 'http://play.google.com/store/apps/details?id=com.chick.road', icon: '', store: 'GOOGLE_PLAY' }] });
    if (b.check) return J(b.target_account === '222'
      ? { ok: true, checks: [], has_app: true, event: 'PURCHASE', apps: [{ id: '159', name: 'Old app', store: 'http://play.google.com/store/apps/details?id=old' }, { id: '777', name: 'Shared via bot', store: 'http://play.google.com/store/apps/details?id=com.shared' }], app: '159' }
      : { ok: true, checks: [], has_app: true, event: 'PURCHASE', apps: [], apps_err: 'no permission' });
    return J({ ok: true, mode: 'launch', complete: true, adsets: { made: 1, of: 1 }, ads: { made: 1, of: 1 }, problems: [] });
  };
  ltPkgs = ['com.totowwerr.ushhsa'];
  ltAppGeo = { 'com.shared': 'TJ', 'com.totowwerr.ushhsa': 'TJ' };
  ltPaintList(); ltOpen(2, true); ltPick('222', true); ltPick('333', true);
  await ltCheck(); await ltPreview();
  await new Promise(r => setTimeout(r, 200));
  const auto = (ltCur.appsOf['333'] || []).map(a => a.name).join(',');
  const heads = [...document.querySelectorAll('.lt-ct th')].map(x => x.innerText.trim()).join('|');
  const opts = [...document.querySelectorAll('.lt-ct-app')].map(x => [...x.options].map(o => o.text).join('|'));
  // 333 без апки — не READY, у запуск не йде
  ltCabApp('333', '');
  const st333 = document.querySelectorAll('.lt-ct tbody tr')[1].innerText;
  // вибір зі списку в рядку
  ltCabApp('222', '777');
  const fromList = [ltCur.appFor['222'], ltCur.appStoreFor['222']];
  // група: обидва вибрані → подія
  ltCabSelAll(true); ltCabGroup('event', 'COMPLETE_REGISTRATION');
  const evs = [ltCur.eventFor['222'], ltCur.eventFor['333']];
  // автопідбір за гео: 333 бачить Tower Crash (TJ)
  await ltCabAuto();
  const autoPick = ltCur.appNameFor['333'];
  // пошук для 222 через «Search…»
  ltCabApp('222', '__search');
  ltCur.appQ['222'] = 'chicken road'; await ltAppSearch('222');
  const hits = [...document.querySelectorAll('.lt-pv-app-hit')].map(x => x.innerText.replace(/\s+/g, ' '));
  ltAppPick('222', 0);
  // назва з макросами, як у шаблонах прілок: {app} = KTID апки, {acc} = ID кабінета
  ltKtidOf = { 'com.totowwerr.ushhsa': 'TC11003' };
  ltCur.namePat = 'cy638t_8wxg7hf7_{app}_{acc}'; ltCabNames();
  const macro = ltCur.names['333'][0];
  // макроси посилання/URL-параметрів — одразу в превʼю, по кабінету
  (ltCur.spec.ads[0]).url_tags = 'sub1={acc}&sub2={pixel}&ad={{ad.id}}';
  ltCur.pixelFor = ltCur.pixelFor || {}; ltCur.pixelFor['333'] = 'PX9';
  ltPaintPreview();
  const macLine = [...document.querySelectorAll('.lt-ct-mac code')].map(x => x.innerText).join(' || ');
  delete ltCur.spec.ads[0].url_tags;
  // шаблон назв
  ltCur.namePat = '{app} {geo} {n}'; ltKtidOf = {}; ltCabNames();
  const names = [ltCur.names['222'][0], ltCur.names['333'][0]];
  ltCur.namePat = 'Same name'; ltCur.noNum = true; ltCabNames(true);
  const noNum = [ltCur.names['222'][0], ltCur.names['333'][0]];
  ltCur.noNum = false; ltCur.namePat = '{app} {geo} {n}'; ltCabNames(true);
  __calls.length = 0;
  await ltLaunch();
  const call = __calls.find(c => !c.check && c.target_account === '222') || {};
  const call3 = __calls.find(c => !c.check && c.target_account === '333') || {};
  return { macro, macLine, noNum, auto, heads, opts, st333, fromList, evs, autoPick, hits, names, app: call.app_id, store: call.app_store_url, app3: call3.app_id, ev: call.overrides && call.overrides.event };
});
ok('таблиця кабінетів: колонки App, Event, Page, бюджет, назва, стан', /App/i.test(ad.heads) && /Event/i.test(ad.heads) && /Status/i.test(ad.heads), ad.heads);
ok('кабінет без списку від Facebook — доступні апки знайдено за packages з вікна Apps', ad.auto === 'Tower Crash', ad.auto);
ok('у рядку — апки, доступні саме цьому кабінету, і пошук', /Shared via bot/.test(ad.opts[0]) && /Search Google Play/.test(ad.opts[0]), ad.opts);
ok('кабінет без апки позначено NO APP', /no app/i.test(ad.st333), ad.st333);
ok('вибір зі списку ставить апку з посиланням на магазин', ad.fromList[0] === '777' && /com\.shared/.test(ad.fromList[1]), ad.fromList);
ok('групова дія: подія для вибраних', ad.evs.every(e => e === 'COMPLETE_REGISTRATION'), ad.evs);
ok('автопідбір за гео ставить апку гео кабінета', ad.autoPick === 'Tower Crash', ad.autoPick);
ok('пошук апки в Google Play показує знайдене', ad.hits.length === 1 && /Ch1cke N F0rtun E R0ad4/.test(ad.hits[0]), ad.hits);
ok('назва кампанії: {app} → KTID апки кабінета, {acc} → ID кабінета', ad.macro === 'cy638t_8wxg7hf7_TC11003_333', ad.macro);
ok('превʼю: {acc} і {pixel} у URL-параметрах підставлені для кожного кабінета, {{ad.id}} не чіпано', /sub1=333&sub2=PX9&ad=\{\{ad\.id\}\}/.test(ad.macLine) && /sub1=222/.test(ad.macLine), ad.macLine);
ok('авто нумерацію можна вимкнути — назва рівно за шаблоном', ad.noNum.join('|') === 'Same name|Same name', ad.noNum);
ok('назви за шаблоном {app} {geo} {n}', ad.names[0] === 'Ch1cke N F0rtun E R0ad4 TJ 001' && ad.names[1] === 'Tower Crash TJ 002', ad.names);
ok('запуск несе апку кабінета, її посилання й подію', ad.app === '888' && /com\.chick\.road/.test(ad.store || '') && ad.ev === 'COMPLETE_REGISTRATION' && ad.app3 === '555', ad);

/* Платформи адсету в редакторі шаблону. */
const pl = await page.evaluate(async () => {
  window.__upd = [];
  ltRows[0].spec.adsets[0].targeting = { geo_locations: { countries: ['KG'] }, instagram_positions: ['stream'] };
  ltEdit(1);
  const all = [...document.querySelectorAll('.lt-plat')[0].querySelectorAll('input')].filter(x => x.checked).length;
  ltEdPlat(0, 'instagram', false); ltEdPlat(0, 'audience_network', false);
  const t1 = JSON.parse(JSON.stringify(ltEd.spec.adsets[0].targeting));
  ltEdPlat(0, 'instagram', true); ltEdPlat(0, 'audience_network', true);
  const t2 = JSON.parse(JSON.stringify(ltEd.spec.adsets[0].targeting));
  return { all, t1, t2 };
});
ok('платформи: за замовчуванням усі', pl.all === 6, pl);
ok('зняв Instagram і Audience Network — лишились інші, позиції Instagram прибрано', pl.t1.publisher_platforms.join() === 'facebook,messenger,whatsapp,threads' && !pl.t1.instagram_positions, pl.t1);
ok('усі назад — знову Advantage+ (без publisher_platforms)', !pl.t2.publisher_platforms, pl.t2);

/* History: «кнопку Library заміни на History — коли останній раз був автозалив, яке гео, на який кабінет». */
const hist = await page.evaluate(async () => {
  const logged = [];
  const realFrom = sb.from;
  const rows = [{ created_at: '2026-11-30T09:00:00Z', template_name: 'KG Melbet standard', geo: 'KG', account_id: '222', account_name: 'Cab 222',
                  campaign_name: 'MPlay_KG_1', ok: true, live: true, ads_made: 3, ads_of: 3 },
                { created_at: '2026-11-29T08:00:00Z', template_name: 'TJ app', geo: 'TJ', account_id: '333', account_name: 'Cab 333',
                  campaign_name: 'TJ_1', ok: true, live: false, ads_made: 0, ads_of: 2, error: 'Facebook refused every creative' }];
  sb.from = tb => tb === 'launch_log'
    ? { insert: r => { logged.push(r[0]); return Promise.resolve({ error: null }); },
        select: () => ({ order: () => ({ limit: async () => ({ data: rows, error: null }) }) }) }
    : realFrom(tb);
  ltPaintList();
  const btn = [...document.querySelectorAll('#lt-modal .lt-head .lt-btn')].map(b => b.innerText.trim());
  await ltHistory();
  const txt = document.querySelector('#lt-modal .lt-h-list').innerText.replace(/\s+/g, ' ');
  const chips = document.querySelector('#lt-modal .lt-h-geo').innerText.replace(/\s+/g, ' ');
  // запуск пише рядок історії
  ltOpen(1, true); ltCur.picked = new Set(['222']); ltCur.pagesOf = { '222': [] }; ltRes = { '222': { checks: [] } };
  await ltPreview(); await ltLaunch();
  sb.from = realFrom;
  return { btn, txt, chips, logged };
});
ok('у списку шаблонів History замість Library', hist.btn.includes('History') && !hist.btn.includes('Library'), hist.btn);
ok('History: час, гео, кабінет, кампанія, шаблон і результат', /KG/.test(hist.txt) && /Cab 222/.test(hist.txt) && /MPlay_KG_1/.test(hist.txt)
  && /live · 3\/3 ads/.test(hist.txt) && /0\/2 ads/.test(hist.txt), hist.txt);
ok('History: останній залив по кожному гео', /KG/.test(hist.chips) && /TJ/.test(hist.chips) && /last/.test(hist.chips), hist.chips);
ok('кожен запуск пише рядок історії (кабінет, гео, шаблон, кампанія)', hist.logged.length === 1 && hist.logged[0].account_id === '222' && hist.logged[0].geo === 'KG'
  && hist.logged[0].template_name && hist.logged[0].campaign_name && hist.logged[0].ok === true, hist.logged);

await done(browser, srv, errs);
