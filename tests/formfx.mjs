/* Regression tests: multi-file Form preview and exact Effect key alpha.
   No browser required; native FFmpeg validates the generated filter. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';

const form = readFileSync(new URL('../Form.html', import.meta.url), 'utf8');
const slice = (s, start, end) => s.slice(s.indexOf(start), s.indexOf(end, s.indexOf(start)));
const keys = ['name', 'endDate', 'startDate', 'geo', 'acc', 'cid', 'spend', 'regs', 'deps', 'installs', 'clicks', 'device', 'platform', 'placement'];
const map = Object.fromEntries(keys.map((k, i) => [k, i]));
function row(acc, spend, date = '2026-12-25') {
  return ['Camp', date, date, 'UA', acc, '7', String(spend), '1', '0', '0', '0', '', '', ''];
}
const data = { a: [keys, row('101', 2), row('101', 3), row('101', 6, '2026-12-24')],
  b: [keys, row('101', 5), row('202', 9)] };
let complete;
const rendered = new Promise(r => complete = r);
const ctx = vm.createContext({
  keys, keywords: Object.fromEntries(keys.map(k => [k, []])), console: { log() {} },
  FileReader: class { readAsText(f) { this.onload({ target: { result: f.text } }); } },
  parseCsvLines: t => data[t], mapColumns: () => map,
  askMissingColumns: async () => ({}), geoFromNames: () => true,
  fbDetectCurrency: () => 'USD', document: { getElementById: () => null },
  showStatus() {}, campParse: () => ({ geo: 'UA', ktid: '1', mode: 'pwa' }),
  tmIsAuto: () => false, apFunnelData: () => 'funnel', offerFromName: () => '',
  apFunnelClean: () => '', mappingDB: { funnels: {}, providers: {} }, hiddenAgents: new Set(),
  apAlignedBy: {}, normalizeDevice: x => x, renderFxReport() {}, renderAgentReport() {},
  applyKeitaroMerge: (d, c) => ({ daily: Object.values(d), creatives: Object.values(c) }),
  renderDualPreview: () => complete(),
});
vm.runInContext(slice(form, 'function handleCSV(', '// ── Валюта і курс') +
  slice(form, 'function dsPreviewEscape(', 'function renderDualPreview('), ctx);
vm.runInContext("handleCSV({target:{files:[{name:'alpha.csv',text:'a'},{name:'<beta>.csv',text:'b'}]}}, 'dataset')", ctx);
await rendered;
const daily = JSON.parse(JSON.stringify(ctx.datasetToImport));
assert.equal(daily.length, 3);
const combined = daily.find(r => r.acc === '101' && r.date === '2026-12-25');
assert.equal(combined.spend, 10);
assert.deepEqual(combined._sourceFiles, ['alpha.csv', '<beta>.csv']);
assert.deepEqual(daily.find(r => r.acc === '202')._sourceFiles, ['<beta>.csv']);
assert.deepEqual(daily.find(r => r.acc === '101' && r.date === '2026-12-24')._sourceFiles, ['alpha.csv']);
assert.ok(ctx.dsAccountPreview(combined).includes('&lt;beta&gt;.csv'));
assert.ok(!ctx.dsAccountPreview(combined).includes('<beta>'));
await ctx.processCampaignData(ctx.lastFbParse.map, ctx.lastFbParse.lines);
assert.deepEqual(JSON.parse(JSON.stringify(ctx.datasetToImport)), daily);
console.log('Form: filenames survive aggregation and reprocessing, escaped on display.');

const uq = readFileSync(new URL('../build/uqedit.js', import.meta.url), 'utf8');
const fx = vm.createContext({});
vm.runInContext(slice(uq, 'const uqFxKey =', '/* «а як хук обрізати?»'), fx);
const pixels = [[0,0,0,255], [18,18,18,255], [50,50,50,255], [100,100,100,255],
  [0,255,0,255], [80,140,80,255], [80,100,30,255], [255,0,0,255],
  [20,100,150,255], [24,120,30,128], [45,65,45,0], [255,255,255,255]];
const input = Buffer.from(pixels.flat());
for (const key of ['black', 'green', 'none', 'auto']) {
  for (const sim of [0.05, 0.15, 0.3, 0.8]) {
    for (const soft of [0, 0.1]) {
      const settings = { key, auto: 'black', sim, soft };
      const { lo, hi } = fx.uqFxKeyRange(settings);
      const f = fx.uqFxKeyFilter(settings);
      const out = execFileSync('ffmpeg', ['-v', 'error', '-filter_threads', '1',
        '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', '4x3', '-i', 'pipe:0',
        '-vf', 'format=rgba' + f, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'], { input });
      assert.equal(out.length, input.length);
      for (let i = 0; i < pixels.length; i++) {
        const [r,g,b,a] = pixels[i];
        const alpha = a * fx.uqFxKeyAlpha(key === 'auto' ? 'black' : key, r, g, b, lo, hi);
        assert.ok(Math.abs(out[4*i+3] - alpha) <= 1.01, JSON.stringify({key,sim,soft,pixel:pixels[i],alpha,actual:out[4*i+3]}));
        assert.deepEqual([...out.subarray(4*i,4*i+3)], [r,g,b]);
      }
    }
  }
}
console.log('Effect: 32 settings × 12 pixels; exported alpha matches preview within 1 level.');

const graphCtx = vm.createContext({ uqOv: [], uqEnds: [], document: { getElementById: () => ({ value: 'keep' }) } });
vm.runInContext(slice(uq, 'function uqPostArgs(', '/* ═══ ОДИН ПРОХІД') +
  slice(uq, 'let uqFx = null;', '/* Яким фоном хук'), graphCtx);
for (const key of ['black', 'green']) {
  vm.runInContext(`uqFx={key:'${key}',ext:'mp4',sim:0.12,soft:0.04,dur:1,start:0.2,fade:0.3};`, graphCtx);
  const { args } = graphCtx.uqPostArgs(1, { w:64,h:64 }, { noAudio:true, quality:23 });
  const graph = args[args.indexOf('-filter_complex')+1];
  execFileSync('ffmpeg', ['-v','error','-filter_complex_threads','1',
    '-f','lavfi','-i','color=blue:s=64x64:r=30:d=1.5',
    '-f','lavfi','-i','testsrc=s=40x64:r=30:d=1',
    '-filter_complex',graph,'-map','[vout]','-c:v','libx264','-pix_fmt','yuv420p','-f','null','-']);
}
console.log('Effect: both generated export graphs encode with crop, fade and overlay.');
