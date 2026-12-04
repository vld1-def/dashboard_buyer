/* FB LIVE → picked → Budget: бюджет кількох кампаній / адсетів одразу. */
import { serve, open, checks } from './_harness.mjs';
const PORT = 8193;
const { ok, done } = checks();
const srv = await serve(PORT);
const { browser, page, errs } = await open(PORT);
const r = await page.evaluate(async () => {
  cdAcc = '111';
  cdRows = [
    { ad_id: 'a1', campaign_id: 'c1', campaign_name: 'CBO one', campaign_daily_budget: 5000, adset_id: 's1', adset_name: 'S1' },
    { ad_id: 'a2', campaign_id: 'c2', campaign_name: 'ABO two', adset_id: 's2', adset_name: 'S2', adset_daily_budget: 2000 },
    { ad_id: 'a3', campaign_id: 'c2', campaign_name: 'ABO two', adset_id: 's3', adset_name: 'S3', adset_daily_budget: 1000 },
    { ad_id: 'a4', campaign_id: 'c3', campaign_name: 'CBO three', campaign_daily_budget: 10000, adset_id: 's4', adset_name: 'S4' }];
  cdMarked = new Set(['c1', 'c2', 'a4']);
  const out = {};
  out.targets = cdBudgetTargets().map(x => x.id + ':' + x.cur.v);
  out.calc = ['50', '-20%', '+10%', '-5$', '+5$', '30$', 'abc', '-200$'].map(e => String(cdBudgetCalc(e, 50)));
  cdMarkFloat();
  out.bar = document.getElementById('cd-mkfloat')?.textContent.replace(/\s+/g, ' ');
  const sent = [];
  const answers = ['-20%', true];
  ask = async () => answers.shift();
  const msgs = []; toast = (m) => msgs.push(m); toastStep = () => ({ say() {}, done() {} });
  window.fetch = async (u, o) => { const b = JSON.parse(o.body); sent.push(b.ids[0] + '=' + b.budget);
    return { ok: true, json: async () => ({ changed: true, was: 0, now: b.budget }) }; };
  await cdBudgetMany();
  out.sent = sent; out.msgs = msgs;
  out.after = cdBudgetTargets().map(x => x.id + ':' + x.cur.v);
  return out;
});
ok('вибрані: CBO-кампанія, адсети ABO-кампанії; оголошення пропущено', r.targets.join() === 'c1:50,s2:20,s3:10', r.targets);
ok('50 / -20% / +10% / -5$ / +5$ / 30$ / сміття / не нижче 1', r.calc.join() === '50,40,55,45,55,30,null,1', r.calc);
ok('на смузі кнопка Budget (3)', /Budget \(3\)/.test(r.bar || ''), r.bar);
ok('-20% пішло кожному окремо', r.sent.join() === 's1=40,s2=16,s3=8'.replace('s1', 'c1'), r.sent);
ok('таблиця показує нові бюджети', r.after.join() === 'c1:40,s2:16,s3:8', r.after);
ok('підсумок', r.msgs.some(m => /Budgets changed: 3/.test(m)), r.msgs);
ok('без помилок JS', !errs.length, errs);
await browser.close(); srv.close();
done();
