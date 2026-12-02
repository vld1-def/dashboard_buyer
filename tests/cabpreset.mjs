/* FB LIVE → Columns: пресети («збережені стовпці»). */
import { serve, open, checks } from './_harness.mjs';
const { ok, done } = checks();
const srv = await serve(8786);
const { browser, page, errs } = await open(8786, { viewport: { width: 1300, height: 900 } });
const r = await page.evaluate(async () => {
  const saved = [];
  sb.from = () => ({ upsert: async row => { saved.push(JSON.parse(row.value)); return { error: null }; } });
  window.ask = async o => (o.fields ? { n: 'Spend view' } : true);
  let box = document.getElementById('cab-pop');
  if (!box) { box = document.createElement('div'); box.id = 'cab-pop'; document.body.appendChild(box); }
  cabView.cols = { camp: 1, ads: 1, ctr: 1 }; cabView.order = ['ctr', 'camp', 'ads'];
  const shown0 = cabColsShown().map(c => c.key);
  cabColsMenu(true);
  const h = box.innerHTML;
  await cabPresetSave();
  const p = cabView.presets[0];
  const on1 = !!box.querySelector('.cab-preset.is-on');
  cabView.cols = { sets: 1 }; cabView.order = []; cabColsMenu(true);
  const on2 = !!box.querySelector('.cab-preset.is-on');
  await cabPresetUse(0);
  const shown3 = cabColsShown().map(c => c.key);
  // після оновлення сторінки: вигляд читається з бази — пресет на місці
  const back = cabViewShape(saved[saved.length - 1]);
  const survives = (back.presets || []).map(p => p.name).join();
  window.ask = async () => true;
  await cabPresetDrop(0);
  return { survives, shown0, has: /Presets/.test(h) && /Save current/.test(h), p, on1, on2, shown3, left: cabView.presets.length, saves: saved.length };
});
ok('у Columns є Presets і «+ Save current»', r.has, r);
ok('пресет зберігає видимі колонки в їхньому порядку', JSON.stringify(r.p.order.slice(0, r.shown0.length)) === JSON.stringify(r.shown0) && r.p.name === 'Spend view', r);
ok('діючий пресет підсвічено, після зміни колонок — ні', r.on1 && !r.on2, r);
ok('клік по пресету повертає ті самі колонки й порядок', JSON.stringify(r.shown3) === JSON.stringify(r.shown0), r);
ok('видалення пресета; усе пишеться в cab_view', r.left === 0 && r.saves >= 3, r);
ok('після оновлення сторінки пресет лишається (читається з бази)', r.survives === 'Spend view', r.survives);
ok('сторінка без помилок', errs.length === 0, errs);
await browser.close(); srv.close();
done();
