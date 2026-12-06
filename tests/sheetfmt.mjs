/* Sheets → свої таблиці: «перенос рядка + кольори комірок».
   Alt+Enter — новий рядок у клітинці (і перенос вмикається сам), кнопка
   Wrap, заливка й колір тексту, формат їде за рядком при вставці і
   сортуванні, Ctrl+Z, збереження fmt у crm_sheets. */
import { serve, open, checks } from './_harness.mjs';
const PORT = 8198;
const { ok, done } = checks();
const srv = await serve(PORT);
const { browser, page, errs } = await open(PORT, { viewport: { width: 1500, height: 1000 } });
await page.evaluate(() => {
  ['login-overlay', 'boot'].forEach(i => document.getElementById(i)?.remove());
  window.__db = []; window.__upd = [];
  const q = (tbl) => {
    const st = { tbl, f: {} };
    const o = {
      select() { return o; }, order() { return o; }, limit() { return Promise.resolve({ data: tbl === 'crm_sheets' ? __db.map(x => ({ ...x })) : [], error: null }); },
      eq(k, v) { st.f[k] = v; return o; },
      insert(row) { const d = { id: 'id' + (__db.length + 1), shared: false, created_by: 'me', updated_at: 't0', ...row }; __db.push(d); st.ins = d; return o; },
      update(row) { st.upd = row; return o; },
      delete() { st.del = true; return o; },
      single() { if (st.ins) return Promise.resolve({ data: st.ins, error: null });
        const d = __db.find(x => x.id === st.f.id); return Promise.resolve({ data: d ? { ...d } : null, error: null }); },
      then(res) { if (st.upd) { const d = __db.find(x => x.id === st.f.id); Object.assign(d, JSON.parse(JSON.stringify(st.upd))); __upd.push(st.upd); }
        if (st.del) __db = __db.filter(x => x.id !== st.f.id);
        return Promise.resolve({ data: [], error: null }).then(res); }
    };
    return o;
  };
  sb.from = q;
  sb.auth.getUser = async () => ({ data: { user: { id: 'me' } } });
  getTeamSetting = async () => null;
  setTeamSetting = async () => {};
  location.hash = '#/sheets';
});
await page.waitForTimeout(600);
await page.evaluate(() => { window.ask = async () => 'Payments'; });
await page.evaluate(() => sheetsPick('my:new'));
await page.waitForTimeout(400);

const box = page.locator('#st-wrap .st-grid-box');

const cell = (r, c) => page.locator(`#st-wrap td[data-r="${r}"][data-c="${c}"]`);
const td = (r, c) => page.evaluate(([r, c]) => { const e = document.querySelector(`#st-wrap td[data-r="${r}"][data-c="${c}"]`);
  return { t: e.textContent, cls: e.className, bg: e.style.backgroundColor, fg: e.style.color, h: e.getBoundingClientRect().height }; }, [r, c]);

/* 1. Alt+Enter */
await cell(0, 0).click();
await page.keyboard.type('Line one');
await page.keyboard.press('Alt+Enter');
await page.keyboard.type('Line two');
await page.keyboard.press('Enter');
let a = await td(0, 0);
const raw = await page.evaluate(() => stCur.rows[0][0]);
ok('Alt+Enter — новий рядок у клітинці', raw === 'Line one\nLine two', raw);
ok('перенос увімкнувся сам, клітинка вища', /is-wrap/.test(a.cls) && a.h > 34, a);

/* 2. Wrap кнопкою */
await cell(1, 0).click();
await page.keyboard.type('A very long text that does not fit into one narrow column at all');
await page.keyboard.press('Enter');
await cell(1, 0).click();
let b0 = await td(1, 0);
await page.click('#st-wrap .st-fbtn:has-text("Wrap")');
let b1 = await td(1, 0);
ok('Wrap: довгий текст у кілька рядків', !/is-wrap/.test(b0.cls) && /is-wrap/.test(b1.cls) && b1.h > b0.h + 10, { b0, b1 });

/* 3. Заливка і колір тексту на діапазон */
await cell(2, 0).click();
await page.keyboard.down('Shift'); await cell(3, 1).click(); await page.keyboard.up('Shift');
await page.click('#st-wrap .st-fbtn:has-text("Fill")');
await page.click('#st-pal .st-pal-c >> nth=3');
await page.click('#st-wrap .st-fbtn:has-text("Text")');
await page.click('#st-pal .st-pal-c >> nth=0');
const f = await Promise.all([td(2, 0), td(3, 1), td(4, 0)]);
ok('заливка на весь діапазон', f[0].bg && f[0].bg === f[1].bg && !f[2].bg, f);
ok('колір тексту на весь діапазон', /248, 113, 113/.test(f[0].fg) && f[0].fg === f[1].fg, f);

/* 4. Ctrl+Z знімає колір тексту */
await page.locator('#st-wrap .st-grid-box').focus();
await page.keyboard.press('Control+z');
ok('Ctrl+Z повертає як було', !(await td(2, 0)).fg && (await td(2, 0)).bg, await td(2, 0));

/* 5. Вставка рядка зверху — формат їде слідом */
await page.evaluate(() => stInsRow(0, 1));
ok('вставили рядок — заливка з\'їхала разом', !!(await td(3, 0)).bg && !(await td(2, 0)).bg && /is-wrap/.test((await td(1, 0)).cls));

/* 6. Сортування — формат за рядком */
await page.evaluate(() => { stCur.rows[3][0] = 'aaa'; stCur.rows[0][0] = 'zzz'; stPaint(); stSort(0, 1); });
const srt = await page.evaluate(() => { const i = stCur.rows.findIndex(r => r[0] === 'aaa'); return { i, f: stCur.fmt[i + ':0'] }; });
ok('сортування: заливка поїхала з рядком', srt.f && srt.f.bg, srt);

/* 7. Палітра в правому меню, «Clear formatting» */
await page.evaluate(() => { const i = stCur.rows.findIndex(r => r[0] === 'aaa'); stSel = { r: i, c: 0, r2: i, c2: 0 }; stPaint(); });
await page.locator('#st-wrap td.is-cur').click({ button: 'right' });
const menu = await page.evaluate(() => document.getElementById('st-menu')?.textContent);
ok('у меню: Wrap / Fill / Text / Clear formatting', /Wrap text/.test(menu) && /Fill colour/.test(menu) && /Text colour/.test(menu) && /Clear formatting/.test(menu), menu);
await page.click('#st-menu button:has-text("Clear formatting")');
ok('формат знято', !(await td(srt.i, 0)).bg);

/* 8. Збереження */
await page.waitForTimeout(1300);
const saved = await page.evaluate(() => __upd.length && __upd[__upd.length - 1].fmt);
ok('fmt іде в crm_sheets', saved && Object.values(saved).some(x => x.w) && Object.values(saved).some(x => x.bg), saved);

await page.evaluate(() => { stSel = { r: 0, c: 0, r2: 0, c2: 0 }; stPaint(); });
await page.locator('#st-wrap').screenshot({ path: process.env.SHOT || '/tmp/sheetfmt.png' });
ok('без помилок JS', !errs.length, errs);
await browser.close(); srv.close();
done();
