/* Крок Settings: кабінети картками; клік по кабінету не скидає прокрутку. */
import { serve, open } from './_harness.mjs';
const OUT = process.argv[2] || '/tmp/cabs.png';
const srv = await serve(8784);
const { browser, page } = await open(8784, { viewport: { width: 1300, height: 900 } });
await page.evaluate(() => {
  const spec = { v: 1, source_account: '111', currency: 'USD', campaign: { id: '9', name: 'KG' }, adsets: [], ads: [] };
  const rows = [{ id: 1, name: 'KG test', geo: 'KG', spec, uses: 0, created_at: '2026-11-20T10:00:00Z' }];
  const q = { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: rows, error: null }) };
  sb.from = () => q;
  const ids = ['1986374032768270', '2168208500483316', '1502699758383417', '1467948268861120', '1188935973568085', '2244076422820414',
    '2977745722586995', '3291545864376055', '1123420460492537', '2204509033793959', '1154954890591429', '1805607440671010', '1712864737014051', '1118804884290395'];
  const profs = ['4758', '4323', '4310', '4310', '4310', '4323', '4323', '4323', '4323', '4057', '4011', '4011', '4999', '4100'];
  const many = ids.concat(ids.map(x => '9' + x.slice(1)), ids.map(x => '8' + x.slice(1)));
  cabAll = many.map((id, i) => ({ id, state: i % 3 ? 'running' : 'idle', fb: { name: 'Cab ' + id.slice(-4), currency: 'USD', timezone_name: i % 4 ? 'Asia/Bishkek' : 'Asia/Dushanbe' }, row: { profile: profs[i % profs.length] } }));
});
await page.evaluate(() => ltPanel());
await page.waitForTimeout(300);
await page.evaluate(() => ltOpen(1, true));
await page.waitForTimeout(400);
const list = page.locator('#lt-modal .lt-cabs');
await list.evaluate(e => { e.scrollTop = 160; });
const before = await list.evaluate(e => e.scrollTop);
await page.locator('#lt-modal .lt-cabc').nth(9).click();
await page.waitForTimeout(150);
const after = await page.locator('#lt-modal .lt-cabs').evaluate(e => e.scrollTop);
console.log('scroll', before, '->', after, 'picked', await page.evaluate(() => [...ltCur.picked].join()));
await page.locator('#lt-modal .lt-cabc').nth(10).click();
await page.waitForTimeout(150);
await (await page.$('#lt-modal .lt-card')).screenshot({ path: OUT });
await browser.close(); srv.close();
