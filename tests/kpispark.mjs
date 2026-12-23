/* Daily KPI trends: use the same selected rows/fees/revenue as the dashboard. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=fs.readFileSync('build/widgets.js','utf8');
const snippet=source.slice(source.indexOf('  const sparkContext ='),source.indexOf('  window.kpiNetPaint ='));
const html=fs.readFileSync('index.html','utf8');
const css=fs.readFileSync('build/design.css','utf8');
const keys=['spend','regs','deposits','r2d','profit'];
const nodes=Object.fromEntries(keys.map(k=>['kpi-spark-'+k,{innerHTML:'',title:'',attrs:{},
  classList:{on:new Set(),toggle(k,v){if(v)this.on.add(k);else this.on.delete(k);},remove(k){this.on.delete(k);}},
  setAttribute(k,v){this.attrs[k]=v;}}]));
let mode='gross';
const ctx={currentTeam:'A',currentMonthFilter:'2026-12',revenueOf:r=>r.revenue,
  netMoney:v=>'$'+v.toFixed(2),netGet:()=>mode,
  document:{getElementById:id=>nodes[id]}};
ctx.window=ctx;vm.createContext(ctx);vm.runInContext(snippet,ctx);
const run=s=>vm.runInContext(s,ctx);
const rows=[
 {date:'2026-12-03',spend:100,regs:10,deposits:1,revenue:200,agent:'A (10%)'},
 {date:'2026-12-01',spend:80,regs:4,deposits:1,revenue:30},
 {date:'2026-12-03',spend:50,regs:5,deposits:2,revenue:50,agent:'B (5.5%)'},
 {date:'2026-12-04',spend:40,regs:0,deposits:0,revenue:0}
];
ctx.kpiSparksSetRows(rows);
const series=(k,m='gross')=>JSON.parse(JSON.stringify(run(`sparkSeries('${k}','${m}')`)));
assert.deepEqual(series('spend').map(x=>x.value),[80,150,40]);
assert.deepEqual(series('regs').map(x=>x.value),[4,15,0]);
assert.deepEqual(series('deposits').map(x=>x.value),[1,3,0]);
assert.deepEqual(series('r2d').map(x=>x.value),[25,20,null]);
assert.deepEqual(series('profit').map(x=>x.value),[-50,100,-40]);
for(const k of keys){
  assert.match(nodes['kpi-spark-'+k].innerHTML,/<svg/);
  const svg=nodes['kpi-spark-'+k].innerHTML;
  assert.ok(svg.includes('id="kpi-area-'+k+'"'));
  assert.ok(svg.includes('mask="url(#kpi-mask-'+k+')"'));
  assert.match(svg,/offset="0%" stop-color="currentColor" stop-opacity="0"/);
  assert.match(svg,/offset="100%" stop-color="currentColor" stop-opacity="1"/);
  assert.match(svg,/fill="url\(#kpi-area-/);
  assert.match(svg,/<path d="M[^"]+ C[^"]+"/);
  assert.doesNotMatch(svg,/<polyline|<polygon/);
  assert.doesNotMatch(nodes['kpi-spark-'+k].innerHTML,/NaN|Infinity/);
  assert.match(html,new RegExp('id="kpi-spark-'+k+'"'));
}
assert.match(nodes['kpi-spark-r2d'].title,/Latest: 20.0%/);
ctx.kpiSparksSetExpenses([{date:'2026-12-03',amount:20},{date:'2026-12-02',amount:7}]);
mode='net';run("sparkPaint('profit', 'net')");
assert.deepEqual(series('profit','net').map(x=>x.value),[-50,-7,67.25,-40]);
assert.ok(nodes['kpi-spark-profit'].classList.on.has('is-loss'));
assert.match(nodes['kpi-spark-profit'].title,/Net profit/);
assert.deepEqual(series('profit').map(x=>x.value),[-50,100,-40]);
ctx.currentMonthFilter='2027-01';
ctx.kpiSparksSetRows([{date:'2027-01-02',spend:5,regs:1,deposits:1,revenue:15}]);
assert.deepEqual(series('profit','net').map(x=>x.value),[10]);
assert.match(nodes['kpi-spark-spend'].innerHTML,/<circle/);
assert.doesNotMatch(nodes['kpi-spark-spend'].innerHTML,/<path/);
ctx.kpiSparksSetRows([]);
for(const k of keys)assert.equal(nodes['kpi-spark-'+k].innerHTML,'');
assert.match(html,/kpiLensApply\(data\) \|\| \[\];\s*if \(typeof kpiSparksSetRows/);
assert.match(html,/if \(_expenseTeam !== currentTeam \|\| _expenseMonth !== currentMonthFilter\) return;/);
assert.match(css,/#kpi-row \.kpi-spark \{\s*grid-column:2; grid-row:2\/4/);
assert.match(css,/margin:7px -15px -13px 0/);
assert.match(css,/@container \(max-width:150px\)/);
for (const k of keys) assert.match(html,new RegExp('</div>\\s*<span class="kpi-spark" id="kpi-spark-'+k+'"'));
const curve = run("sparkCurve([['3','31'],['15','5'],['50','30'],['97','3']])");
assert.match(curve,/^M3,31 C/);
const segments = [...curve.matchAll(/C([\d.]+),([\d.]+) ([\d.]+),([\d.]+) ([\d.]+),([\d.]+)/g)];
const ys=[31,5,30,3];
assert.equal(segments.length,3);
segments.forEach((m,i)=>{
  const lo=Math.min(ys[i],ys[i+1]),hi=Math.max(ys[i],ys[i+1]);
  assert.equal(Number(m[6]),ys[i+1]);
  for (const n of [Number(m[2]),Number(m[4])]) assert.ok(n>=lo&&n<=hi);
});
console.log('PASS: day grouping, real KPI values, R2D weighted by regs, gross/net expenses, scope changes, single point, empty data, responsive lower-right chart, gradient fill, edge fade, smooth cubic curves without overshoot');
