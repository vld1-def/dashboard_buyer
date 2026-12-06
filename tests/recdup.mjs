/* ═══════════ RECORDS: ДУБЛІКАТИ ═══════════
   «Дублікати в Records — так, це можна додати».
     • дубль = однакові всі текстові поля, цифри можуть різнитись;
     • кнопка Duplicates (N) зʼявляється лише коли дублі є, N — зайві копії;
     • у режимі Duplicates видно лише їх, групами поруч;
     • Remove extra прибирає ЛИШЕ точні копії (цифри теж однакові), лишає найновіший;
     • однакові поля, але різні цифри (дольот окремим рядком?) — лише підсвічено, не видаляється;
     • дублів немає — кнопок немає. */
import { serve, open, checks } from './_harness.mjs';

const PORT = 8147;
const { ok, done } = checks();
const srv = await serve(PORT);
const { browser, page, errs } = await open(PORT, {
  path: 'Form.html',
  init: () => {
    const mk = window.supabase.createClient;
    window.supabase.createClient = (...a) => {
      const c = mk(...a);
      c.auth.getSession = async () => ({ data: { session: { user: { id: 'u1' } } } });
      return c;
    };
    localStorage.setItem('selected_team', 'TEST');
    window.alert = () => {};
  }
});

const r = await page.evaluate(async () => {
  currentTeam = 'TEST';
  recCurrentTable = 'daily_stats';
  recFilters = {}; recSel.clear(); recPage = 1; recSort = { key: 'date', dir: -1 };
  globalOffersAll = globalOffersCache = [{ offer: 'Melbet', geo: 'KG' }];
  const row = (id, acc, funnel, spend) => ({ id, date: '2026-12-01', account: acc, geo: 'KG', offer: 'Melbet',
    landing: '', site: '', funnel, agent: '', spend, installs: 1, regs: 1, deposits: 0 });
  recRows = [row(1, '111', 'F1', 10), row(2, '222', 'F1', 5), row(5, '111', 'F1', 12),   // 1 і 5 — дубль
             row(3, '333', 'F2', 7), row(4, '333', 'F2', 7), row(6, '333', 'F2', 7),     // три копії
             row(7, '111', 'F9', 3)];
  recRender();
  const btn = document.getElementById('rec-dup-btn');
  const out = { btnHidden: btn.classList.contains('hidden'), n: document.getElementById('rec-dup-n').textContent,
                marked: [...document.querySelectorAll('#rec-tbody tr.rec-dup')].map(t => t.dataset.id).sort(),
                soft: [...document.querySelectorAll('#rec-tbody tr.rec-dup-soft')].map(t => t.dataset.id).sort(),
                x: document.getElementById('rec-dup-x').textContent };
  recDupToggle();
  out.only = [...document.querySelectorAll('#rec-tbody tr')].map(t => t.dataset.id);
  out.cleanShown = !document.getElementById('rec-dup-clean').classList.contains('hidden');
  const deleted = [];
  const real = sb.from.bind(sb);
  sb.from = t => ({ delete: () => ({ in: async (_c, ids) => { deleted.push(...ids); return { error: null }; } }) });
  window.confirm = () => true;
  await recDupClean();
  sb.from = real;
  out.deleted = deleted.map(String).sort();
  out.left = recRows.map(x => x.id).sort((a, b) => a - b);
  out.btnAfter = document.getElementById('rec-dup-btn').classList.contains('hidden');
  out.nAfter = document.getElementById('rec-dup-n').textContent;
  return out;
});

ok('кнопка Duplicates зʼявилась і рахує зайві копії (1 + 2 = 3)', !r.btnHidden && r.n === '(3)', r);
ok('дублі позначені в таблиці, решта — ні', r.marked.join() === '1,3,4,5,6', r.marked);
ok('режим Duplicates: лише дублі, групами поруч', r.only.join() === '1,5,3,4,6', r.only);
ok('різні цифри (1: $10, 5: $12) — підсвічено окремо, як «перевір»', r.soft.join() === '1,5', r.soft);
ok('у режимі видно Remove extra лише для точних копій (2)', r.cleanShown && r.x === '(2)', r);
ok('Remove extra прибрав лише точні копії, лишив найновішу', r.deleted.join() === '3,4', r.deleted);
ok('рядки з різними цифрами не зачеплені', r.left.join() === '1,2,5,6,7', r.left);
ok('лишилась одна група «перевір» — кнопка рахує її', !r.btnAfter && r.nAfter === '(1)', r);

await done(browser, srv, errs);
