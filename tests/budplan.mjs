/* БЮДЖЕТ ЗА РОЗКЛАДОМ: «так як лімітку ставимо scheduled, так само
   ставити час, коли піднімати бюджет».
   1. bplCalc з fb-limit (сервер): %, $, «поставити», стеля, мінімум, удесятеро;
   2. runBudgetPlans проти підробленого Graph/PostgREST: читає живий бюджет,
      пише daily_budget, пропускає на стелі, запізнілі — missed, Telegram одним листом;
   3. сторінка: смуга вибраного → ⏰ Schedule budget → рядки в fb_budget_plan,
      ⏰ біля бюджету, скасування. */
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { serve, open, checks } from './_harness.mjs';
const { ok, done } = checks();

const FN = fs.readFileSync('supabase/functions/fb-limit/index.ts', 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => FN.slice(FN.indexOf(a), b ? FN.indexOf(b) : undefined);
const js = stripTypeScriptTypes(
  cut('const GRAPH', 'const FN_VERSION') + '\nconst FN_VERSION="t";\n'
  + cut('const TG_KEYS', 'function sameSecret') + cut('const MINOR', 'function reply') + cut('async function graph', 'const ACC_FIELDS') + cut('function num(', '/* Числа') .slice(0,0)
  + cut('function num(', 'function capVerdict')
  + cut('const PLAN_LATE_MIN', 'async function planSet')
  + cut('const BPL_BATCH').replace(/export /g, ''));
let graph = {}, posts = [], db = [], patches = [], tg = [];
globalThis.Deno = { env: { get: k => k === 'TG_BOT_TOKEN' ? 'BOT' : '' } };
globalThis.fetch = async (url, opt = {}) => {
  const u = String(url);
  const J = (o, st = 200) => ({ ok: st < 300, status: st, json: async () => o, text: async () => JSON.stringify(o) });
  if (u.startsWith('https://graph.facebook.com')) {
    const id = u.split('/').pop().split('?')[0];
    if (opt.method === 'POST') { const p = new URLSearchParams(opt.body); posts.push({ id, daily: p.get('daily_budget'), life: p.get('lifetime_budget') });
      graph[id].daily_budget = p.get('daily_budget') || graph[id].daily_budget; return J({ success: true }); }
    return graph[id] ? J(graph[id]) : J({ error: { message: 'unknown ' + id } }, 400);
  }
  if (u.includes('api.telegram.org')) { tg.push(JSON.parse(opt.body).text); return J({ ok: true }); }
  if (u.includes('/fb_budget_plan?status=eq.pending')) return J(db.filter(x => x.status === 'pending'));
  if (u.includes('/fb_budget_plan?id=eq.')) { const id = Number(u.match(/id=eq\.(\d+)/)[1]); const r = db.find(x => x.id === id);
    if (u.includes('status=eq.pending') && r.status !== 'pending') return J([]);
    Object.assign(r, JSON.parse(opt.body)); patches.push({ id, ...JSON.parse(opt.body) }); return J([r]); }
  if (u.includes('/fb_accounts?')) return J([{ token_id: 1, team_name: 'T' }]);
  if (u.includes('/fb_tokens?')) return J([{ token: 'TOK', scopes: ['ads_management'] }]);
  if (u.includes('/tg_links?')) return J([{ chat_id: 5 }]);
  if (u.includes('/account_events')) return J({});
  return J({}, 404);
};
const { bplCalc, runBudgetPlans } = new Function(js + '\nreturn { bplCalc, runBudgetPlans };')();

const t = (m, v, cur, cap) => { const r = bplCalc(m, v, cur, cap ?? null); return r.to ?? (r.skip ? 'skip' : 'err'); };
ok('+20% від $50 = $60', t('pct', 20, 5000) === 6000);
ok('+$15 від $50 = $65', t('add', 15, 5000) === 6500);
ok('«50» ставить рівно $50', t('set', 50, 3000) === 5000);
ok('стеля $55 обрізає +20%', t('pct', 20, 5000, 55) === 5500);
ok('уже на стелі — пропуск', t('pct', 20, 5500, 55) === 'skip');
ok('стеля не заважає зниженню', t('pct', -20, 9000, 55) === 7200);
ok('не нижче $1', t('add', -10, 500) === 100);
ok('удесятеро — відмова', t('set', 600, 5000) === 'err');
ok('без власного бюджету — відмова', t('pct', 20, 0) === 'err');

const iso = m => new Date(Date.now() - m * 60000).toISOString();
graph = { c1: { daily_budget: '5000' }, c2: { daily_budget: '5500' }, s3: { lifetime_budget: '20000' } };
db = [
  { id: 1, created_by: 'u', account_id: '111', obj_id: 'c1', obj_kind: 'campaign', obj_name: 'Camp one', mode: 'pct', val: 20, cap_major: null, run_at: iso(1), status: 'pending' },
  { id: 2, created_by: 'u', account_id: '111', obj_id: 'c2', obj_kind: 'campaign', obj_name: 'Camp two', mode: 'pct', val: 20, cap_major: 55, run_at: iso(1), status: 'pending' },
  { id: 3, created_by: 'u', account_id: '111', obj_id: 's3', obj_kind: 'ad set', obj_name: 'Set three', mode: 'add', val: 10, cap_major: null, run_at: iso(2), status: 'pending' },
  { id: 4, created_by: 'u', account_id: '111', obj_id: 'c1', obj_kind: 'campaign', obj_name: 'Camp one', mode: 'pct', val: 20, cap_major: null, run_at: iso(45), status: 'pending' }];
const res = await runBudgetPlans('B', {});
const st = Object.fromEntries(db.map(x => [x.id, x.status]));
ok('живий бюджет +20%: c1 50 → 60', posts.some(p => p.id === 'c1' && p.daily === '6000'), posts);
ok('на стелі — skipped, у Facebook не пишемо', st[2] === 'skipped' && !posts.some(p => p.id === 'c2'), { st, posts });
ok('лайфтайм лишається лайфтаймом: 200 → 210', posts.some(p => p.id === 's3' && p.life === '21000'), posts);
ok('запізнення 45 хв — missed', st[4] === 'missed', st);
ok('was/now у рядку', db[0].was_major === 50 && db[0].now_major === 60, db[0]);
ok('Telegram — одне повідомлення на всі', tg.length === 1 && /50\.00 → \$60\.00/.test(tg[0]) && /missed/.test(tg[0]), tg);
ok('cron кличе і бюджет', /runBudgetPlans\(base, cronHdr\)/.test(FN));
ok('SQL: розклад дивиться і в fb_budget_plan', /fb_budget_plan\s+where status = 'pending'/.test(fs.readFileSync('FB_BUDGET_PLAN.sql', 'utf8')));

/* Сторінка */
const PORT = 8197;
const srv = await serve(PORT);
const { browser, page, errs } = await open(PORT);
const r = await page.evaluate(async () => {
  cdAcc = '111';
  cdRows = [
    { ad_id: 'a1', campaign_id: 'c1', campaign_name: 'CBO one', campaign_daily_budget: 5000, adset_id: 's1', adset_name: 'S1' },
    { ad_id: 'a2', campaign_id: 'c2', campaign_name: 'ABO two', adset_id: 's2', adset_name: 'S2', adset_daily_budget: 2000 }];
  cdMarked = new Set(['c1', 'c2']);
  const out = {};
  out.parse = ['+20%', '-10%', '+10$', '50', '50$', '0', 'x'].map(e => JSON.stringify(cdBplParse(e)));
  cdMarkFloat();
  out.bar = document.getElementById('cd-mkfloat')?.textContent.replace(/\s+/g, ' ');
  const asks = [];
  const answers = ['+20%', '10:00, 14:00', '80', true];
  ask = async (o) => { asks.push(o); return answers.shift(); };
  const msgs = []; toast = (m) => msgs.push(m);
  let ins = null, upd = null;
  const q = { select() { return q; }, eq() { return q; }, in(_c, v) { upd.ids = v; return q; }, order() { return Promise.resolve({ data: out.pending || [], error: null }); },
    then(f) { return Promise.resolve({ error: null }).then(f); } };
  sb.from = () => ({ ...q, insert: async rows => { ins = rows; out.pending = rows.map((r, i) => ({ id: i + 1, ...r })); return { error: null }; },
    update: (v) => { upd = { v }; return q; } });
  await cdBudgetSchedule();
  out.ins = ins; out.msgs = msgs; out.preview = asks[3]?.body;
  out.cell = cdBudgetCell({ kind: 'campaign', id: 'c1', name: 'CBO one', budget: { v: 50, kind: 'daily' } });
  ask = async () => true;
  await cdBplShow('c1');
  out.upd = upd;
  return out;
});
ok('розбір: +20% / -10% / +10$ / 50 / 50$ / 0 / сміття',
  r.parse.join('|') === '{"mode":"pct","val":20}|{"mode":"pct","val":-10}|{"mode":"add","val":10}|{"mode":"set","val":50}|{"mode":"set","val":50}|null|null', r.parse);
ok('на смузі є ⏰ Schedule budget', /Schedule budget/.test(r.bar || ''), r.bar);
ok('2 обʼєкти × 2 часи = 4 рядки', r.ins && r.ins.length === 4, r.ins);
ok('рядок: pct 20, стеля 80, адсет ABO', r.ins && r.ins.every(x => x.mode === 'pct' && x.val === 20 && x.cap_major === 80)
  && r.ins.some(x => x.obj_id === 's2' && x.obj_kind === 'ad set'), r.ins);
ok('прев\'ю ланцюжком: 50 → 60 → 72, 20 → 24 → 28.80', /50\.00 → 60\.00 → 72\.00/.test(r.preview || '') && /20\.00 → 24\.00 → 28\.80/.test(r.preview || ''), r.preview);
ok('⏰ біля бюджету', /cd-bud-plan/.test(r.cell), r.cell);
ok('скасування — status cancelled', r.upd && r.upd.v.status === 'cancelled' && r.upd.ids.length === 2, r.upd);
ok('без помилок JS', !errs.length, errs);
await browser.close(); srv.close();
done();
