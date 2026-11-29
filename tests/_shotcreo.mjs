/* Знімок блоку креативу з мовами (для перевірки вигляду). */
import { serve, open } from './_harness.mjs';
const OUT = process.argv[2] || '/tmp/creo.png';
const srv = await serve(8761);
const { browser, page } = await open(8761, { viewport: { width: 1200, height: 900 } });
await page.evaluate(() => {
  window.currentTeam = 'T';
  const spec = { v: 1, source_account: '111', currency: 'USD', campaign: { id: '900', name: 'KG', daily_budget: '2500' },
    adsets: [{ id: 's1', name: 'set', targeting: { geo_locations: { countries: ['KG'] } } }],
    ads: [{ id: 'l1', name: 'KG_92432', adset_id: 's1', url_tags: 'id=LO1euxxf4IXqpvhU&sub1={{campaign.name}}&sub2={{adset.name}}&sub3={{ad.name}}&sub4={{placement}}&sub5={acc}&pixel={pixel}',
      lang_media: { ru_RU: { path: 'T/x.mp4', kind: 'video', name: 'KG_92432__v1.mp4', size: 4400000 } },
      creative: { asset_feed_spec: { optimization_type: 'LANGUAGE', call_to_action_types: ['INSTALL_MOBILE_APP'],
        bodies: [{ text: 'Amazon Essentials Men’s Heavyweight Hooded Puffer Coat', adlabels: [{ name: 'af_ZA' }] }, { text: 'Amazon Essentials', adlabels: [{ name: 'sq_AL' }] }, { text: 'Укмуштуудай жаңы чыгарылыш!', adlabels: [{ name: 'ru_RU' }] }],
        titles: [{ text: 'Amazon Essentials Men’s Heavyweight', adlabels: [{ name: 'af_ZA' }] }, { text: 'Amazon', adlabels: [{ name: 'sq_AL' }] }, { text: '4.9 / 5.0', adlabels: [{ name: 'ru_RU' }] }],
        link_urls: [{ website_url: 'https://www.amazon.com/dp/B07PZ8MDQV', adlabels: [{ name: 'af_ZA' }] }, { website_url: 'https://www.amazon.com/dp/B07PZ8MDQV', adlabels: [{ name: 'sq_AL' }] }, { website_url: 'https://mspace-game.website/', adlabels: [{ name: 'ru_RU' }] }],
        asset_customization_rules: [{ is_default: true, body_label: { name: 'af_ZA' } }, { body_label: { name: 'sq_AL' } }, { body_label: { name: 'ru_RU' } }] } } }] };
  const rows = [{ id: 1, name: 'KG', geo: 'KG', spec, uses: 0, created_at: '2026-11-20T10:00:00Z' }];
  const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: rows, error: null }), update: () => ({ eq: async () => ({ error: null }) }) };
  sb.from = () => q;
});
await page.evaluate(() => ltPanel());
await page.waitForTimeout(400);
await page.evaluate(() => { ltEdit(1); __ltTab[0] = 2; __ltOne[0] = false; ltPaintEdit(); });
const el = await page.$('#lt-modal .lt-cr');
await el.screenshot({ path: OUT });
await browser.close(); srv.close();
