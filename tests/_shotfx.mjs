/* Знімок редактора «Hook over video» з живим превʼю (для перевірки вигляду). */
import { serve, open } from './_harness.mjs';
const OUT = process.argv[2] || '/tmp/fx.png';
const srv = await serve(8780);
const { browser, page } = await open(8780, { viewport: { width: 1400, height: 1000 } });
await page.evaluate(async () => {
  try { bootDone(); } catch (e) {} ['boot', 'login-overlay', 'team-first-run'].forEach(i => document.getElementById(i)?.remove());
  openUniqModal();
  sb.from = () => { const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: [
    { id: 1, kind: 'video', path: 'tests/_tmp/fx.mp4', name: 'snow.mp4' }, { id: 2, kind: 'video', path: 'tests/_tmp/fx.mp4', name: 'flash.mp4' },
    { id: 3, kind: 'video', path: 'tests/_tmp/fx.mp4', name: 'glitch.mp4' }], error: null }) }; return q; };
  sb.storage = { from: () => ({ createSignedUrls: async ps => ({ data: ps.map(p => ({ path: p, signedUrl: '/' + p })) }) }) };
  const get = async (u, n) => new File([await (await fetch(u)).blob()], n, { type: 'video/mp4' });
  uqFiles = [await get('/tests/_tmp/pp_in.mp4', 'KG_92432.mp4')];
  await uqFxSet(await get('/tests/_tmp/fx.mp4', 'snow.mp4'));
  uqFx.start = 1.2; uqFx.dur = 64; uqFx.from = 4; uqFx.to = 7;
  uqFxOpen();
});
await page.waitForTimeout(2200);
await page.evaluate(() => { uqFxPv.t = 1.9; uqFxPv.play = false; });
await page.waitForTimeout(800);
await (await page.$('#uq-fx .uq-fx-card')).screenshot({ path: OUT });
await browser.close(); srv.close();
