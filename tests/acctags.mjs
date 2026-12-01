/* Accounts: стовпчик Tags, кнопка Files (з ціною з файла), ID → FB LIVE;
   мітки й у блоці кабінета FB LIVE. */
import { serve, open, checks } from './_harness.mjs';
const { ok, done } = checks();
const SHOT = process.argv[2] || '';
const srv = await serve(8785);
const { browser, page, errs } = await open(8785, { viewport: { width: 1400, height: 900 } });
const r = await page.evaluate(async () => {
  try { bootDone(); } catch (e) {} ['boot', 'login-overlay', 'team-first-run'].forEach(i => document.getElementById(i)?.remove());
  window.currentTeam = 'T';
  const rows = [
    { id: 1, account_id: '1154954890591429', provider_name: 'Agency A', profile: '4011', timezone: 6, status: 'active', tags: ['warm', 'KG'], created_at: '2026-11-20' },
    { id: 2, account_id: '1805607440671010', provider_name: 'Agency A', profile: '4011', timezone: 6, status: 'problem', tags: ['ліміт'], created_at: '2026-11-21', status_note: 'ліміт 50' },
    { id: 3, account_id: '1712864737014051', provider_name: 'Agency B', profile: '4999', timezone: 5, status: 'active', tags: [], created_at: '2026-11-22' }];
  window.sbFetchAll = async () => rows.map(x => ({ ...x }));
  const upd = [];
  sb.from = t => {
    if (t === 'file_links') { const q = { select: () => q, eq: () => q, limit: async () => ({ data: [
      { id: 9, title: 'KG_accs_10pcs.txt', kind: 'account', cabs: ['1154954890591429', '1805607440671010'], price: 125, units: 10 }], error: null }) }; return q; }
    const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: [], error: null }),
      update: u => ({ eq: async () => { upd.push(u); return { error: null }; } }) };
    return q;
  };
  window.ask = async () => ({ t: '#BM farm' });
  await openAccountsModal();
  const q = s => document.querySelector('#accounts-modal ' + s);
  const head = q('.acc-head').innerText;
  const r0 = document.querySelectorAll('#accounts-modal .acc-row');
  const tags0 = r0[0] ? r0[0].querySelector('.acc-tags').innerText.replace(/\s+/g, ' ') : '';
  const files = [...document.querySelectorAll('#accounts-modal .acc-files')].map(b => b.innerText.replace(/\s+/g, ' '));
  const pill = !!q('.acc-st-pill');
  q('.acc-st-pill').click(); const menu = document.getElementById('acc-st-menu') ? document.getElementById('acc-st-menu').innerText.replace(/\s+/g, ' ') : ''; window.__menu = menu;
  window.__dbg = [...r0].map(e => e.firstElementChild.textContent + '|' + e.children.length);
  await accTagAdd(3);
  const added = { upd: upd[0], row: accRows.find(x => x.id === 3).tags };
  const bar = q('.acc-tagbar').innerText.replace(/\s+/g, ' ');
  window.__sb = document.querySelector('#accounts-modal .acc-seg') ? document.querySelector('#accounts-modal .acc-seg').innerText.replace(/\s+/g, ' ') : '';
  accTagPick('warm');
  const shown = [...document.querySelectorAll('#accounts-modal .acc-row')].filter(e => e.style.display !== 'none').length;
  accTagPick('');
  return { sb: window.__sb, menu: window.__menu, dbg: window.__dbg, head, tags0, files, pill, added, bar, shown, mini: accTagsMini(['warm', 'KG']) };
});
ok('Accounts: стовпчики Tags і Files', /Tags/i.test(r.head) && /Files/i.test(r.head), r.head);
ok('мітки в рядку', /#warm/.test(r.tags0) && /#KG/.test(r.tags0), r.tags0);
ok('Files: кількість і ціна кабінета з файла ($125 ÷ 10)', /Files · 1/.test(r.files[0]) && /\$12\.50/.test(r.files[0]) && r.files.includes('Files'), r.files);
ok('статус — кольорова пігулка з меню Active / Ban / Issue', r.pill && /Active/i.test(r.menu) && /Ban/i.test(r.menu), r.menu);
ok('додати мітку: «#BM farm» → BM-farm, пишеться в accounts_mapping.tags', r.added.row.join() === 'BM-farm' && r.added.upd && r.added.upd.tags.join() === 'BM-farm', r.added);
ok('над списком — мітки з кількістю; клік фільтрує', /#warm 1/.test(r.bar) && r.shown === 1, [r.bar, r.shown]);
ok('перемикач статусів у рядку із заголовком, без підсумків', /Active\s*2/i.test(r.sb) && !/Alive|Spend yesterday/i.test(r.sb), r.sb);
ok('FB LIVE: мітки в блоці кабінета', /acc-tags-mini/.test(r.mini) && /#warm/.test(r.mini), r.mini);
if (SHOT) { await page.evaluate(() => document.querySelector('#accounts-modal .acc-st-pill').click()); await (await page.$('#accounts-modal .card')).screenshot({ path: SHOT }); }
ok('сторінка без помилок', errs.length === 0, errs);
await browser.close(); srv.close();
done();
