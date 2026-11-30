/* Ручна перевірка: тягнемо ручки хука справжньою мишкою. */
import { serve, open } from './_harness.mjs';
const srv = await serve(8781);
const { browser, page, errs } = await open(8781, { viewport: { width: 1400, height: 1000 } });
await page.evaluate(async () => {
  try { bootDone(); } catch (e) {} ['boot', 'login-overlay', 'team-first-run'].forEach(i => document.getElementById(i)?.remove());
  openUniqModal();
  sb.from = () => { const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: [], error: null }) }; return q; };
  const get = async (u, n) => new File([await (await fetch(u)).blob()], n, { type: 'video/mp4' });
  uqFiles = [await get('/tests/_tmp/pp_in.mp4', 'KG.mp4')];
  await uqFxSet(await get('/tests/_tmp/fx64.mp4', 'videoplayback.mp4'));
  uqFx.start = 7;
  uqFxOpen();
});
await page.waitForTimeout(800);
const st = () => page.evaluate(() => ({ from: uqFx.from, to: uqFx.to, start: uqFx.start, dur: uqFx.dur }));
console.log('before', await st());
for (const sel of ['#uq-fx-clip-h', '#uq-fx .uq-fx-hd.is-r']) {
  const b = await page.locator(sel).boundingBox();
  console.log(sel, b);
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  const hit = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.className + ' #' + e.id : null; }, [x, y]);
  console.log(' hit at center:', hit);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 200, y, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(200);
  console.log(' after drag', await st());
}
console.log('errs', errs);
await browser.close(); srv.close();
