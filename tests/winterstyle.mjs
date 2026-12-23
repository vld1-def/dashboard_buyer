/* Dashboard style: default, persistence, off/on, and decoration only. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=fs.readFileSync('build/widgets.js','utf8');
const snippet=source.slice(source.indexOf("  const DASH_STYLE_KEY ="),source.indexOf('  /* ─────────── Вигляд графіка'));
const css=fs.readFileSync('build/design.css','utf8');
const html=fs.readFileSync('index.html','utf8');
const prefs=new Map();
function init() {
  const nodes=new Map();
  function node() {
    return {children:[],attrs:{},style:{props:{},setProperty(k,v){this.props[k]=v;}},
      setAttribute(k,v){this.attrs[k]=v;},
      appendChild(v){this.children.push(v); if(v.id)nodes.set(v.id,v);},
      remove(){nodes.delete(this.id);shell.children=shell.children.filter(x=>x!==this);}
    };
  }
  const shell=node(), select=node();
  nodes.set('dashboard-style',select);
  let saves=0;
  const ctx={document:{getElementById:k=>nodes.get(k),querySelector:()=>shell,createElement:node},
    localStorage:{getItem:k=>prefs.get(k),setItem:(k,v)=>prefs.set(k,v)},setSaved:()=>saves++};
  ctx.window=ctx;
  vm.createContext(ctx);vm.runInContext(snippet,ctx);
  return {ctx,shell,select,nodes,get saves(){return saves;}};
}
let a=init();
assert.equal(a.select.value,'winter');
assert.equal(a.shell.children.length,1);
const layer=a.nodes.get('dashboard-snow');
assert.equal(layer.children.length,28);
assert.equal(layer.attrs['aria-hidden'],'true');assert.equal(layer.attrs.inert,'');
assert.ok(layer.children.every(f=>f.style.props['--snow-delay'].startsWith('-')));
a.ctx.setDashboardStyle('winter');assert.equal(a.shell.children.length,1);
a.ctx.setDashboardStyle('none');assert.equal(a.shell.children.length,0);
assert.equal(prefs.get('dashboard_style'),'none');assert.equal(a.select.value,'none');assert.equal(a.saves,2);
a=init();assert.equal(a.select.value,'none');assert.equal(a.shell.children.length,0);
a.ctx.setDashboardStyle('winter');assert.equal(a.shell.children.length,1);
assert.equal(init().select.value,'winter');
assert.match(css,/\.dashboard-snow, \.dashboard-snow \* \{ pointer-events: none !important; \}/);
assert.match(css,/@media \(prefers-reduced-motion: reduce\) \{\s*\.dashboard-snow \{ display: none !important/);
assert.match(css,/@keyframes dashboard-snow-fall/);
assert.doesNotMatch(snippet,/addEventListener|requestAnimationFrame/);
assert.match(html,/id="dashboard-style" onchange="setDashboardStyle\(this.value\)"/);
assert.doesNotMatch(html,/class="app-shell winter-theme"/);
console.log('PASS: snowfall, default, persistence, complete disable, reduced motion, no pointer interaction, built UI');
