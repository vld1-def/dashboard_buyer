/* Private file-content search: all test values are fictional. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const makeNode = () => ({
  value:'', innerHTML:'', textContent:'', hidden:false,
  setAttribute(k,v){this[k]=v;}, classList:{contains:k=>k==='open',add(){},remove(){}},
  querySelectorAll(){return [];}, addEventListener(){}
});
const nodeIds = ['fl-q','fl-list','fl-count','fl-hidden-toggle','fl-search-status','cmd-list','cmd-overlay','cmd-input'];
const nodes = Object.fromEntries(nodeIds.map(k=>[k,makeNode()]));
const rows = [
  {id:1, title:'ordinary.txt', path:'a.txt', size:510000, tags:[],cabs:[]},
  {id:2, title:'visible.txt', path:'b.txt', tags:[],cabs:[]},
  {id:3, title:'photo.png', path:'c.png', tags:[],cabs:[]},
  {id:4, title:'<unsafe>.txt', path:'d.txt', tags:[],cabs:[]}
];
const contents = {'a.txt':'x'.repeat(500000)+' Ukrainian Привіт unique-secret #test-old @12345678',
  'b.txt':'visible text #test', 'd.txt':'unique-secret'};
const store = new Map(), reads=[];
const ctx = {
  currentTeam:'team', myUid:'user', console, TextDecoder, TextEncoder, Uint8Array,
  document:{getElementById:k=>nodes[k], querySelector:()=>({}), body:{classList:{contains:()=>false}},addEventListener(){}},
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
  setTimeout(fn,ms){const t=setTimeout(fn,ms); if(ms>5000)t.unref();return t;},clearTimeout,
  sb:{from:()=>({select:()=>({eq:()=>({order:()=>({limit:async()=>({data:rows})})})})}),
    storage:{from:()=>({createSignedUrl:async path=>({data:{signedUrl:path}})})}},
  fetch:async path=>{reads.push(path);return {ok:true,arrayBuffer:async()=>new TextEncoder().encode(contents[path] || '').buffer};}
};
ctx.window=ctx;
vm.createContext(ctx);
const run=s=>vm.runInContext(s,ctx);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
run(fs.readFileSync('build/files.js','utf8').replace(/^<script>\s*/,'').replace(/<\/script>\s*$/,''));
await run('flLoad()');
run('flToggleHidden(0)');
assert.doesNotMatch(nodes['fl-list'].innerHTML,/ordinary.txt/);
nodes['fl-q'].value='unique-secret';run('flRender()');
assert.match(nodes['fl-search-status'].textContent,/Searching/);
await wait(400);
assert.match(nodes['fl-list'].innerHTML,/ordinary.txt/);
assert.match(nodes['fl-list'].innerHTML,/Content match/);
assert.match(nodes['fl-list'].innerHTML,/Hidden/);
assert.doesNotMatch(nodes['fl-list'].innerHTML,/unique-secret/);
assert.doesNotMatch(nodes['fl-list'].innerHTML,/visible.txt/);
assert.ok(!reads.includes('c.png'));
nodes['fl-q'].value='#test';run('flRender()');await wait(400);
assert.match(nodes['fl-list'].innerHTML,/visible.txt/);
assert.doesNotMatch(nodes['fl-list'].innerHTML,/ordinary.txt/);
nodes['fl-q'].value='@12345678';run('flRender()');await wait(400);
assert.match(nodes['fl-list'].innerHTML,/ordinary.txt/);
assert.equal(reads.length,3); // cached across queries
nodes['fl-q'].value='Привіт';run('flRender()');await wait(400);
assert.match(nodes['fl-list'].innerHTML,/ordinary.txt/);
nodes['fl-q'].value='';run('flRender()');
assert.doesNotMatch(nodes['fl-list'].innerHTML,/ordinary.txt/);
const globalResult=await run("flFindFiles('unique-secret', () => true)");
assert.deepEqual(Array.from(globalResult.rows,r=>r.id),[1,4]);
assert.deepEqual(Array.from(globalResult.contents).sort(),['1','4']);
const source=fs.readFileSync('build/widgets.js','utf8');
run(source.slice(source.indexOf('  const CMDS = ['),source.indexOf('  /* ─────────── Нижні інсайт-картки')));
run("cmdRender('unique-secret')");await wait(400);
assert.match(nodes['cmd-list'].innerHTML,/ordinary.txt/);
assert.match(nodes['cmd-list'].innerHTML,/Hidden/);
assert.match(nodes['cmd-list'].innerHTML,/&lt;unsafe&gt;/);
assert.doesNotMatch(nodes['cmd-list'].innerHTML,/<unsafe>/);
ctx.navHiddenFns=new Set(['openFilesModal']);
run("cmdRender('unique-secret')");await wait(400);
assert.doesNotMatch(nodes['cmd-list'].innerHTML,/ordinary.txt/);
ctx.navHiddenFns=new Set();
run("cmdRender('unique-secret'); cmdClose();");await wait(400);
assert.doesNotMatch(nodes['cmd-list'].innerHTML,/ordinary.txt/);
const full='hello@example.test|password|skipped-data|'+'z'.repeat(2500)+' #tag [ads:42]';
ctx.full=full;
const remark=run("flApBody(flApParse(full).rows[0], ['login','pass','skip','skip'], '0', 'test.txt').remark");
assert.match(remark,/skipped-data/);assert.ok(remark.includes('z'.repeat(2500)));
assert.match(remark,/#tag/);assert.doesNotMatch(remark,/\[ads:42\]/);
assert.match(run("flApRemarkIssue({remark:'z'.repeat(2500)})"),/2500 characters/);
run('flClearContentCache()');
console.log('PASS: hidden files, full text over 400 KB, tags, cabinet IDs, UTF-8, cache, global search, permission gate, escaping, cancellation and complete non-cookie/UA Remark with preflight limit');
