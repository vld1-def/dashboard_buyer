import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const sources = process.argv.slice(2).length ? process.argv.slice(2) : ['build/trend.js', 'index.html'];
for (const path of sources) {
  const context2d = { font: '', measureText: text => ({width: text.length * 6}), fillRect(){}, beginPath(){}, moveTo(){}, lineTo(){}, stroke(){}, createPattern(){return 'pattern';} };
  const chartCanvas = {getContext:()=>context2d};
  const window = {};
  class Chart {
    static register(){}
    constructor(ctx, config) {this.config=config;this.data=config.data;this.options=config.options;}
    destroy(){this.destroyed=true;}
  }
  const ctx = {window,Chart,currentChartMode:'daily',localStorage:{getItem:()=> 'bars'},cfWait:()=>true,
    getComputedStyle:()=>({fontFamily:'sans-serif',getPropertyValue:()=>''}),
    document:{documentElement:{},body:{},getElementById:id=>id==='chart-trend'?chartCanvas:null,createElement:()=>chartCanvas},
    revenueOf:r=>r.revenue};
  let code=fs.readFileSync(path,'utf8');
  if (path.endsWith('.html')) {
    const start=code.indexOf("const CF_SPEND = '#EAB308'");
    const end=code.indexOf('  function calculateDeltas(data)',start);
    assert.ok(start >= 0 && end > start);
    code=code.slice(start,end);
  }
  vm.runInNewContext(code,ctx);
  const sample=[
    {date:'2026-12-03',spend:300,revenue:100,geo:'US'},
    {date:'2026-12-01',spend:500,revenue:1500,geo:'US'},
    {date:'2026-12-02',spend:100,revenue:300,geo:'US'}
  ];
  ctx.renderTrend(sample);
  let config=window.chart1.config, sets=config.data.datasets;
  assert.deepEqual(Array.from(sets[0].data),[500,100,300]);
  assert.deepEqual(Array.from(sets[1].data),[1000,200,-200]);
  assert.deepEqual(Array.from(sets[2].data),[1000,1200,1000]);
  assert.equal(sets[2].type,'line');
  assert.equal(sets[2].yAxisID,'yTotal');
  assert.equal(config.options.scales.yTotal.position,'right');
  assert.equal(sets[2].datalabels.display({dataIndex:1}),true);
  assert.equal(sets[2].datalabels.display({dataIndex:2}),false);
  const tip=config.options.plugins.tooltip.callbacks;
  tip.beforeBody([{datasetIndex:2}]);
  assert.ok(tip.label({datasetIndex:2,dataIndex:1}).some(l=>l.includes('Total Profit: +$1,200') && l.includes('Peak')));
  tip.beforeBody([{datasetIndex:1}]);
  assert.ok(tip.label({datasetIndex:1,dataIndex:2}).some(l=>l.includes('Net Profit:')));
  assert.ok(!tip.label({datasetIndex:1,dataIndex:2}).some(l=>l.includes('Total Profit:')));
  ctx.renderTrend(sample.slice(0,1));
  assert.deepEqual(Array.from(window.chart1.config.data.datasets[2].data),[-200]);
  assert.equal(window.chart1.config.data.datasets[2].datalabels.display({dataIndex:0}),true);
  assert.deepEqual(Array.from(ctx.cfRunningProfit([{rev:1.49,s:0},{rev:1.49,s:0},{rev:0,s:0.5}])),[1.49,2.98,2.48]);
  ctx.currentChartMode='geo';
  ctx.renderTrend(sample);
  assert.equal(window.chart1.config.data.datasets.length,1);
  assert.equal(window.chart1.config.options.scales.yTotal,undefined);
  const old=window.chart1;
  ctx.renderTrend([]);
  assert.equal(window.chart1,null);
  assert.equal(old.destroyed,true);
  console.log(path + ': cumulative, peak, tooltip, period, geo and empty-state passed');
}
