/* Форма правила: розділ Action (Stop the ad / Cut the budget). */
import { serve, open, checks } from './_harness.mjs';
const PORT = 8191;
const { ok, done } = checks();
const srv = await serve(PORT);
const { browser, page, errs } = await open(PORT, { viewport: { width: 1400, height: 1100 } });
await page.evaluate(() => {
  getTeamSetting = async () => null;
  sb.from = () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) });
  location.hash = '#/cabinets';
  rlPanel(true);
});
await page.waitForTimeout(400);
const r = await page.evaluate(() => {
  rlRules = [{ id: 'a', name: 'Expensive leads', on: true, dry: false, level: 'ad', match: 'all', minSpend: 10,
               when: [{ m: 'cpl', op: '>', v: 3 }], cabs: [], geo: ['KG'], crs: [], fs: { on: true, pct: 50, min: 3, what: 'ads' } }];
  rlEdit = 0; rlPaint();
  const out = {};
  out.stop = rlFromForm();
  out.fsVisible = !document.querySelector('.rl-sec[data-sec="fs"]').classList.contains('hidden');
  rlActSet('cut');
  out.fsHidden = document.querySelector('.rl-sec[data-sec="fs"]').classList.contains('hidden');
  out.label = document.getElementById('rl-f-live-l').textContent;
  out.cut = rlFromForm();
  rlCutUnit('$'); document.getElementById('rl-f-cut-v').value = '20';
  out.cutUsd = rlFromForm();
  rlRules[0] = { ...rlRules[0], ...out.cutUsd }; rlEdit = null; rlPaint();
  out.list = document.getElementById('rl-list').textContent.replace(/\s+/g, ' ');
  rlEdit = 0; rlPaint();
  out.reopen = { seg: document.getElementById('rl-f-act').dataset.v, unit: document.getElementById('rl-f-cut-u').dataset.v,
                 v: document.getElementById('rl-f-cut-v').value, fsHidden: document.querySelector('.rl-sec[data-sec="fs"]').classList.contains('hidden') };
  return out;
});
ok('за замовчуванням — Stop', r.stop.act === 'stop' && r.stop.cut === null, r.stop);
ok('Full stop видно для Stop', r.fsVisible);
ok('Cut ховає Full stop', r.fsHidden);
ok('підпис дозволу — про бюджети', r.label === 'Allowed to change budgets', r.label);
ok('Cut −30% за замовчуванням', r.cut.act === 'cut' && r.cut.cut.v === 30 && r.cut.cut.unit === '%', r.cut);
ok('Cut −$20', r.cutUsd.cut.v === 20 && r.cutUsd.cut.unit === '$', r.cutUsd);
ok('у списку мітка 📉 −$20', /📉 −\$20/.test(r.list), r.list);
ok('у рядку умови — «cut budget $20»', /cut budget \$20/.test(r.list), r.list);
ok('відкрита знову — Cut, $, 20, без Full stop', r.reopen.seg === 'cut' && r.reopen.unit === '$' && r.reopen.v === '20' && r.reopen.fsHidden, r.reopen);
await page.evaluate(() => { rlEdit = 0; rlPaint(); rlActSet('cut'); });
if (process.env.SHOT) {
  await page.evaluate(() => document.getElementById('rl-form').scrollIntoView());
  await page.waitForTimeout(300);
  const bx = await page.evaluate(() => { const z = parseFloat(getComputedStyle(document.body).zoom) || 1;
    const r = document.getElementById('rl-form').getBoundingClientRect();
    return { x: r.x * z, y: r.y * z, width: r.width * z, height: r.height * z, vis: getComputedStyle(document.getElementById('rules-panel')).display }; });
  console.log('box', JSON.stringify(bx));
  await page.screenshot({ path: process.env.SHOT, clip: { x: bx.x, y: Math.max(0, bx.y), width: bx.width, height: Math.min(1100, bx.height) } }).catch(e => console.log('shot: ' + e.message.split('\n')[0]));
}
ok('без помилок JS', !errs.length, errs);
await browser.close(); srv.close();
done();
