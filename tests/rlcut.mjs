/* ═══════════ ПРАВИЛО «CUT THE BUDGET» ═══════════

   «просто зменшувати на якийсь відсоток, чи свій вказувати… тільки один
   раз будемо це робити, або якщо ти побачиш що я потім руками повернув
   чи змінився бюджет, то дальше можеш зменшувати».

   Стенд ганяє справжній cutAll з fb-rules проти підробленого Graph і
   PostgREST:
     1. ABO — ріже адсет, CBO — кампанію;
     2. % і $ рахуються від поточного бюджету, не нижче $1;
     3. два погані оголошення під одним бюджетом — один зріз;
     4. бюджет досі той, що ми поставили — вдруге не ріжемо;
     5. бюджет змінили руками — ріжемо знову;
     6. звітне правило лише рахує, нічого не шле;
     7. лайфтайм-бюджет не чіпаємо. */
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

let fails = 0;
const ok = (name, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(extra))); if (!cond) fails++; };

const FN = fs.readFileSync('supabase/functions/fb-rules/index.ts', 'utf8').replace(/\r\n/g, '\n');
const a = FN.indexOf('const BUD_MIN');
const b = FN.indexOf('/* ═══════════ СЕРІЯ');
const js = stripTypeScriptTypes(FN.slice(a, b));
const pg = FN.slice(FN.indexOf('async function pgGet'), FN.indexOf('/* ═══════════ ПРАВИЛА ═══════════ */'));

let graph = {}, posts = [], prior = [], upserts = [];
globalThis.fetch = async (url, opt = {}) => {
  const u = String(url);
  const J = (o, st = 200) => ({ ok: st < 300, status: st, json: async () => o, text: async () => JSON.stringify(o) });
  if (u.startsWith('G/') && (!opt.method || opt.method === 'GET')) {
    const id = u.slice(2).split('?')[0];
    return graph[id] ? J(graph[id]) : J({ error: { message: 'unknown ' + id } }, 400);
  }
  if (u.startsWith('G/') && opt.method === 'POST') {
    const id = u.slice(2);
    const p = new URLSearchParams(opt.body);
    posts.push({ id, daily_budget: Number(p.get('daily_budget')) });
    return J({ success: true });
  }
  if (u.includes('/rest/v1/fb_budget_cuts?select')) return J(prior);
  if (u.includes('/rest/v1/fb_budget_cuts?on_conflict')) { upserts.push(JSON.parse(opt.body)); return J({}); }
  return J({}, 404);
};
const { cutAll, cutShown } = new Function('GRAPH', stripTypeScriptTypes(pg) + js + '\nreturn { cutAll, cutShown };')('G');

const hit = (o) => ({ rule: 'r1', ruleName: 'cut', level: 'ad', id: 'ad1', name: 'AD1', account: '111',
  campaign: 'c1', campaignName: 'C1', adset: 's1', owner: 'u', dry: false, ok: false, error: '', acted: false,
  agg: { spend: 10, linkClicks: 5, leads: 1 }, cutV: 30, cutUnit: '%', ...o });

const run = async (cuts, opts = {}) => { posts = []; upserts = []; await cutAll('B', {}, 'TOK', cuts, 'u', !!opts.preview, opts.spare); return cuts; };

/* 1. ABO */
graph = { s1: { id: 's1', name: 'Adset 1', daily_budget: '5000', campaign: { id: 'c1', name: 'C1' } } };
prior = [];
let [h] = await run([hit()]);
ok('ABO: ріже адсет', h.holder === 's1' && h.holderLevel === 'adset', h);
ok('−30% від $50 = $35', posts.length === 1 && posts[0].id === 's1' && posts[0].daily_budget === 3500, posts);
ok('пам\'ятаємо, що поставили', upserts[0] && upserts[0].set_to === 3500 && upserts[0].was === 5000, upserts);
ok('зріз видно в повідомленні', cutShown(h) && h.ok, h);

/* 1b. CBO */
graph = { s1: { id: 's1', name: 'Adset 1', campaign: { id: 'c1', name: 'C1', daily_budget: '10000' } } };
[h] = await run([hit({ cutUnit: '$', cutV: 20 })]);
ok('CBO: ріже кампанію', h.holder === 'c1' && h.holderLevel === 'campaign', h);
ok('−$20 від $100 = $80', posts[0] && posts[0].id === 'c1' && posts[0].daily_budget === 8000, posts);

/* 2. не нижче $1 */
graph = { s1: { id: 's1', daily_budget: '300', campaign: { id: 'c1' } } };
[h] = await run([hit({ cutUnit: '$', cutV: 50 })]);
ok('не нижче $1', posts[0] && posts[0].daily_budget === 100, posts);

/* 3. два оголошення — один зріз */
graph = { s1: { id: 's1', campaign: { id: 'c1', daily_budget: '5000' } },
          s2: { id: 's2', campaign: { id: 'c1', daily_budget: '5000' } } };
let two = await run([hit(), hit({ id: 'ad2', name: 'AD2', adset: 's2' })]);
ok('один бюджет — один зріз', posts.length === 1, posts);
ok('перше несе «+1 ще»', two[0].more === 1 && two[1].skip === 'same budget', two);
ok('друге не показуємо окремо', !cutShown(two[1]));

/* 4. вже різали, бюджет той самий */
graph = { s1: { id: 's1', daily_budget: '3500', campaign: { id: 'c1' } } };
prior = [{ holder_id: 's1', set_to: 3500 }];
[h] = await run([hit()]);
ok('вдруге не ріжемо', posts.length === 0 && h.skip === 'already cut', h);
ok('і не пишемо про це', !cutShown(h));

/* 5. бюджет повернули руками */
graph = { s1: { id: 's1', daily_budget: '5000', campaign: { id: 'c1' } } };
prior = [{ holder_id: 's1', set_to: 3500 }];
[h] = await run([hit()]);
ok('повернули руками — ріжемо знову', posts.length === 1 && posts[0].daily_budget === 3500, posts);

/* 5b. повернули кнопкою з Telegram — добу не чіпаємо */
prior = [];
[h] = await run([hit()], { spare: new Set(['s1']) });
ok('кнопка «Back to» — добу не ріжемо', posts.length === 0 && /Telegram/.test(h.skip || ''), h);

/* 6. звітне */
graph = { s1: { id: 's1', daily_budget: '5000', campaign: { id: 'c1' } } };
[h] = await run([hit({ dry: true })]);
ok('звітне: рахує $35, нічого не шле', posts.length === 0 && h.budTo === 3500 && cutShown(h), { posts, h });

/* 7. лайфтайм */
graph = { s1: { id: 's1', lifetime_budget: '90000', campaign: { id: 'c1' } } };
[h] = await run([hit()]);
ok('лайфтайм не чіпаємо', posts.length === 0 && /lifetime/.test(h.skip || ''), h);

/* Правило з act:'cut' не несе full stop */
ok('cut вимикає full stop', /fs: String\(x\.act\) !== 'cut'/.test(FN));
ok('cut-влучання — окремо від вимкнень', /\(r\.act === 'cut' \? cuts : hits\)\.push/.test(FN));

console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
