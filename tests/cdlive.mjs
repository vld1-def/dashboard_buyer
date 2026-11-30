/* FB LIVE: фільтр Live показує й оголошення/кампанії на перевірці. */
import { serve, open, checks } from './_harness.mjs';
const { ok, done } = checks();
const srv = await serve(8783);
const { browser, page, errs } = await open(8783, { viewport: { width: 1300, height: 900 } });
const r = await page.evaluate(() => {
  cdRows = ['ACTIVE', 'PENDING_REVIEW', 'IN_PROCESS', 'PREAPPROVED', 'PAUSED', 'DISAPPROVED', 'CAMPAIGN_PAUSED']
    .map((s, i) => ({ ad_id: String(i), effective_status: s }));
  cdFilt = 'live';
  return cdShown().map(x => x.effective_status);
});
ok('Live: active + на перевірці (review, processing, pre-approved)', r.join() === 'ACTIVE,PENDING_REVIEW,IN_PROCESS,PREAPPROVED', r);
ok('Live: вимкнене й відхилене не показує', !r.includes('PAUSED') && !r.includes('DISAPPROVED') && !r.includes('CAMPAIGN_PAUSED'), r);
ok('сторінка без помилок', errs.length === 0, errs);
await browser.close(); srv.close();
done();
