/* Знімок блоку Overlays / Hook / Effect в унікалізаторі. */
import { serve, open } from './_harness.mjs';
const OUT = process.argv[2] || '/tmp/uqx.png';
const srv = await serve(8782);
const { browser, page } = await open(8782, { viewport: { width: 1300, height: 900 } });
await page.evaluate(() => {
  try { bootDone(); } catch (e) {} ['boot', 'login-overlay', 'team-first-run'].forEach(i => document.getElementById(i)?.remove());
  openUniqModal();
  uqFx = { id: 'z', name: 'snow_overlay_green.mp4', data: new Uint8Array(4), ext: 'mp4', url: '', dur: 6.4, key: 'auto', auto: 'green', sim: 0.3, soft: 0.1, start: 2, fade: 0.4, snd: 'creative', from: 0, to: 3.2 };
  uqExtraPaint();
});
await (await page.$('#uq-extra')).screenshot({ path: OUT });
await browser.close(); srv.close();
