/* Звіти: «#» → список своїх таблиць → «#[Назва]» → чип, що відкриває таблицю. */
import { serve, open, checks } from './_harness.mjs';
const PORT = 8197;
const { ok, done } = checks();
const srv = await serve(PORT);
const { browser, page, errs } = await open(PORT, { viewport: { width: 1400, height: 1000 } });
await page.evaluate(() => {
  ['login-overlay', 'boot'].forEach(i => document.getElementById(i)?.remove());
  stMe = 'me'; stLoaded = true;
  stList = [{ id: 't1', name: 'Payments', created_by: 'me' }, { id: 't2', name: 'Plan for December', created_by: 'bob', shared: true }];
  const ta = document.getElementById('new-report-input');
  ta.closest('.hidden')?.classList.remove('hidden');
  let p = ta; while (p) { if (getComputedStyle(p).display === 'none') p.style.display = 'block'; p = p.parentElement; }
});
const ta = page.locator('#new-report-input');
await ta.click();
await ta.type('Spend ok, see #pl');
const pop = await page.evaluate(() => document.getElementById('st-ac')?.textContent || '');
ok('після # — список таблиць, відфільтрований', /Plan for December/.test(pop) && !/Payments/.test(pop), pop);
await page.keyboard.press('Enter');
const v = await ta.inputValue();
ok('Enter вставляє #[Назва]', v === 'Spend ok, see #[Plan for December] ', v);
ok('підказка закрилась', await page.evaluate(() => !document.getElementById('st-ac')));
await ta.type('and #');
ok('порожній # — усі таблиці', /Payments/.test(await page.evaluate(() => document.getElementById('st-ac')?.textContent || '')));
await page.keyboard.press('Escape');
const html = await page.evaluate(() => parseReportBlocks('Paid, see #[Payments] and #[Old one] and https://x.com/a', null, null));
ok('у звіті — чип таблиці', /class="rp-tbl"[^>]*stGo\('t1'\)/.test(html), html);
ok('невідома назва — блідий чип', /rp-tbl is-off/.test(html), html);
ok('посилання й далі працюють', /rp-link/.test(html));
const went = await page.evaluate(async () => { let got = ''; window.sheetsPick = v => { got = v; }; await stGo('t1'); return got + ' ' + location.hash; });
ok('клік відкриває таблицю в Sheets', /^my:t1 #\/sheets/.test(went), went);
ok('без помилок JS', !errs.length, errs);
await browser.close(); srv.close();
done();
