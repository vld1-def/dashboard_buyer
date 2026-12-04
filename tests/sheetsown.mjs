/* Sheets → свої таблиці: створити, друкувати, формули, вставка з Excel,
   назад, сортування, збереження JSON у crm_sheets. */
import { serve, open, checks } from './_harness.mjs';
const PORT = 8195;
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
const opts = await page.evaluate(() => [...document.querySelectorAll('#sh-select option')].map(o => o.textContent).join('|'));
ok('нова таблиця в списку', /Payments/.test(opts) && /New table/.test(opts), opts);

const box = page.locator('#st-wrap .st-grid-box');
const cell = (r, c) => page.locator(`#st-wrap td[data-r="${r}"][data-c="${c}"]`);
await cell(0, 0).click();
await page.keyboard.type('Agency A');  await page.keyboard.press('Tab');
await page.keyboard.type('120'); await page.keyboard.press('Tab');
await page.keyboard.type('3'); await page.keyboard.press('Tab');
await page.keyboard.type('=B1*C1'); await page.keyboard.press('Enter');
 await cell(1, 0).click();
await page.keyboard.type('Agency B'); await page.keyboard.press('Tab');
await page.keyboard.type('80'); await page.keyboard.press('Tab');
await page.keyboard.type('2'); await page.keyboard.press('Tab');
await page.keyboard.type('=B2*C2'); await page.keyboard.press('Enter');
await cell(2, 3).click();
await page.keyboard.type('=SUM(D1:D2)'); await page.keyboard.press('Enter');
const t1 = await page.evaluate(() => [0, 1, 2].map(r => document.querySelector(`#st-wrap td[data-r="${r}"][data-c="3"]`).textContent));
ok('формули рахуються', t1.join() === '360,160,520', t1);

/* тип стовпця «Money» → $ і рядок Σ */
await page.evaluate(() => { stCur.cols[1].t = 'money'; stCur.cols[1].n = 'Spend'; stPaint(); });
const money = await page.evaluate(() => [document.querySelector('#st-wrap td[data-r="0"][data-c="1"]').textContent, document.querySelector('#st-wrap tfoot').textContent.replace(/\s+/g, ' ')]);
ok('гроші й сума знизу', money[0] === '$120.00' && /\$200\.00/.test(money[1]), money);

/* вставка з Excel */
await cell(4, 0).click();
await page.evaluate(() => {
  const dt = new DataTransfer(); dt.setData('text/plain', 'X\t10\t1\nY\t20\t2\n');
  document.querySelector('#st-wrap .st-grid-box').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
});
const pasted = await page.evaluate(() => [stCur.rows[4].slice(0, 3).join(','), stCur.rows[5].slice(0, 3).join(',')]);
ok('вставка з Excel', pasted.join('|') === 'X,10,1|Y,20,2', pasted);

/* назад */
await page.keyboard.press('Control+z');
ok('Ctrl+Z прибирає вставку', await page.evaluate(() => stCur.rows[4][0] === ''));
await page.keyboard.press('Control+y');
ok('Ctrl+Y повертає', await page.evaluate(() => stCur.rows[4][0] === 'X'));

/* вставили рядок зверху — формула їде слідом */
await page.evaluate(() => { stSel = { r: 0, c: 0, r2: 0, c2: 0 }; });
await cell(0, 0).click({ button: 'right' });
await page.locator('#st-menu button', { hasText: 'Insert row above' }).click();
const f = await page.evaluate(() => [stCur.rows[3][3], document.querySelector('#st-wrap td[data-r="3"][data-c="3"]').textContent]);
ok('посилання зсуваються з рядками', f[0] === '=SUM(D2:D3)' && f[1] === '520', f);

/* сортування */
await page.evaluate(() => stSort(0, -1));
ok('сортування Z→A, порожні знизу', await page.evaluate(() => stCur.rows.slice(0, 4).map(r => r[0]).join()) === 'Y,X,Agency B,Agency A');

/* збереження */
await page.waitForTimeout(1500);
const saved = await page.evaluate(() => __db[0] && Array.isArray(__db[0].rows) && __db[0].rows.some(r => r[0] === 'Agency A') && __db[0].cols[1].t === 'money');
ok('збережено як JSON (cols/rows)', saved, await page.evaluate(() => __db[0]));
ok('статус «Saved»', /Saved/.test(await page.locator('#st-status').textContent()));

/* перемкнутись на Creatives і назад */
await page.evaluate(() => sheetsPick('cre'));
ok('Creatives ховає таблицю', await page.evaluate(() => document.getElementById('st-wrap').classList.contains('hidden')));
await page.evaluate(() => sheetsPick('my:id1'));
await page.waitForTimeout(200);
ok('знову відкривається', await page.evaluate(() => stCur && stCur.name === 'Payments' && !document.getElementById('st-wrap').classList.contains('hidden')));

/* об'єднання клітинок */
const mg = await page.evaluate(async () => {
  window.ask = async () => true;
  stCur.rows[10][0] = 'Q4 plan'; stCur.rows[10][1] = 'x';
  stSel = { r: 10, c: 0, r2: 11, c2: 2 };
  await stMerge();
  const td = document.querySelector('#st-wrap td[data-r="10"][data-c="0"]');
  const out = { span: td.getAttribute('rowspan') + 'x' + td.getAttribute('colspan'), hidden: !document.querySelector('#st-wrap td[data-r="11"][data-c="1"]'),
                lost: stCur.rows[10][1], val: td.textContent };
  stSel = { r: 11, c: 1, r2: 11, c2: 1 };
  out.expand = JSON.stringify(stRange());
  stSel = { r: 10, c: 0, r2: 10, c2: 0 };
  document.querySelector('#st-wrap .st-grid-box').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  out.down = stSel.r + ',' + stSel.c;
  stInsRow(11, 1);
  out.grow = JSON.stringify(stCur.merges[0]);
  stDelRows(0, 0);
  out.shift = JSON.stringify(stCur.merges[0]);
  stSel = { r: 9, c: 0, r2: 9, c2: 0 };
  stUnmerge();
  out.split = stCur.merges.length;
  document.querySelector('#st-wrap .st-grid-box').dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
  out.undo = stCur.merges.length;
  return out;
});
ok('об\'єднання 2×3', mg.span === '2x3' && mg.hidden && mg.val === 'Q4 plan', mg);
ok('решта значень очищена', mg.lost === '', mg);
ok('клік у схованій — виділяє всю об\'єднану', mg.expand === '{"r1":10,"r2":11,"c1":0,"c2":2}', mg);
ok('стрілка вниз виходить з нижнього краю', mg.down === '12,0', mg);
ok('вставка рядка всередині — росте', mg.grow === '{"r":10,"c":0,"rs":3,"cs":3}', mg);
ok('видалення рядка вище — зсувається', mg.shift === '{"r":9,"c":0,"rs":3,"cs":3}', mg);
ok('Split і Ctrl+Z', mg.split === 0 && mg.undo === 1, mg);
await page.waitForTimeout(1300);
ok('об\'єднання зберігаються', await page.evaluate(() => Array.isArray(__db[0].merges) && __db[0].merges.length === 1), await page.evaluate(() => __db[0].merges));

if (process.env.SHOT) await page.locator('#sheets-panel').screenshot({ path: process.env.SHOT });
ok('без помилок JS', !errs.length, errs);
await browser.close(); srv.close();
done();
