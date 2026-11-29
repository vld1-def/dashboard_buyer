/* Знімки вікна запуску (кабінети · структура · налаштування) для перевірки вигляду. */
import { serve, open } from './_harness.mjs';
const DIR = process.argv[2] || '/tmp/';
const srv = await serve(8762);
const { browser, page } = await open(8762, { viewport: { width: 1440, height: 950 } });
await page.evaluate(() => {
  window.currentTeam = 'T';
  const spec = { v: 1, source_account: '111', currency: 'USD', campaign: { id: '900', name: 'MPlay_KG_1', objective: 'OUTCOME_APP_PROMOTION', daily_budget: '2500' },
    adsets: [{ id: 's1', name: 'KG · 21-55', targeting: { geo_locations: { countries: ['KG'] }, age_min: 21, age_max: 55, publisher_platforms: ['facebook', 'instagram'] },
      promoted_object: { application_id: '159', object_store_url: 'http://play.google.com/store/apps/details?id=x', custom_event_type: 'PURCHASE' } }],
    ads: [{ id: 'a1', name: 'KG_92432', adset_id: 's1', url_tags: 'id=LO1eu&sub5={acc}&pixel={pixel}', creative: { effective_object_story_id: '77_88' } },
      { id: 'a2', name: 'KG_23ps', adset_id: 's1', creative: { effective_object_story_id: '77_89' } },
      { id: 'a3', name: 'KG_coin2', adset_id: 's1', creative: { effective_object_story_id: '77_90' } }] };
  const rows = [{ id: 1, name: 'KG Melbet standard', geo: 'KG', source_account: '111', spec, uses: 0, created_at: '2026-11-20T10:00:00Z' }];
  const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: rows, error: null }), update: () => ({ eq: async () => ({ error: null }) }) };
  sb.from = () => q;
  sb.auth.getSession = async () => ({ data: { session: { access_token: 'jwt' } } });
  cabAll = [
    { id: '1284096631', state: 'running', fb: { name: 'KG 1 · Melbet', currency: 'USD' }, row: { profile: 'P1' } },
    { id: '1462290502', state: 'running', fb: { name: 'KG 2 · Melbet', currency: 'USD' }, row: { profile: 'P2' } },
    { id: '1377720041', state: 'running', fb: { name: 'KG 3', currency: 'USD' }, row: { profile: 'P3' } },
    { id: '9921003311', state: 'running', fb: { name: 'TJ 1 · 1win', currency: 'USD' }, row: { profile: 'P4' } }];
  const real = window.fetch;
  window.fetch = async (url, opt) => {
    if (!String(url).includes('/functions/v1/fb-launch')) return real(url, opt);
    const b = JSON.parse(opt.body);
    const J = o => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
    if (Array.isArray(b.app_avail) || b.app_search !== undefined) return J({ ok: true, apps: [] });
    if (b.check) return J({ ok: true, checks: [], has_app: true, event: 'PURCHASE',
      apps: b.target_account === '1377720041' ? [] : [{ id: '159', name: 'Chicken Road 2', store: 'http://play.google.com/store/apps/details?id=x' }],
      app: b.target_account === '1377720041' ? '' : '159',
      pages: [{ id: '88', name: 'Melbet KG' }], page: '88', pixels: [{ id: '8813377001', name: 'KG pixel' }], pixel: '8813377001' });
    return J({ ok: true });
  };
});
await page.evaluate(() => ltPanel());
await page.waitForTimeout(300);
await page.evaluate(async () => {
  ltOpen(1);
  ['1284096631', '1462290502', '1377720041', '9921003311'].forEach(id => ltPick(id, true));
  await ltCheck(); await ltPreview();
  ltCur.appFor['1377720041'] = ''; ltCur.appNameFor['1377720041'] = '';
  ltRes['1284096631'].runs = [{ ok: true, j: { ads: { made: 3, of: 3 }, problems: [] } }];
  ltPaintPreview();
});
await page.waitForTimeout(200);
const card = await page.$('#lt-modal .lt-card');
await card.screenshot({ path: DIR + 'pvx-all.png' });
await page.evaluate(() => { ltPvScope('1462290502'); ltPvNode('c'); });
await card.screenshot({ path: DIR + 'pvx-one.png' });
await page.evaluate(() => { ltPvScope(''); ltPvNode('a0'); });
await card.screenshot({ path: DIR + 'pvx-ad.png' });
await browser.close(); srv.close();
