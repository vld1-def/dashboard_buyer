/* Regression: real chart reader, manual ban recording and server owner assignment. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const raw = [
  { account_id:'act_100',at:'2026-12-24T12:00:00Z',to_state:'banned' },
  { account_id:'100',at:'2026-12-25T12:00:00Z',to_state:'banned' },
  { account_id:'200',at:'2026-12-28T12:00:00Z',to_state:'banned' }
];
const host = {innerHTML:''}, filters = { 'chart-from':{value:'2026-12-01'},'chart-to':{value:'2026-12-31'} };
let failed = false, queries = [], calls = [], logs = [], redraws=0;
const sb = {from:table=>{
  const q={select:()=>q,eq:(...v)=>{queries.push([table,'eq',...v]);return q},in:(...v)=>{queries.push([table,'in',...v]);return q},order:()=>q,not:()=>q,
    range:async()=>table==='account_events'? (failed?{error:{message:'RLS denied'}}:{data:raw,error:null}):{data:[],error:null},
    update:p=>({eq:async()=>({error:failed?{message:'denied'}:null})}),
    insert:rows=>({select:async()=>{calls.push(...rows);return{data:[],error:null}}})};
  return q;
}};
const ctx=vm.createContext({sb,currentTeam:'T',window:null,console:{warn:(...a)=>logs.push(a)},localStorage:{getItem:()=>null},
  document:{getElementById:id=>id==='ce-strip'?host:filters[id]||null}, setInterval:()=>0,setTimeout:()=>0,clearTimeout(){},performance:{now:()=>0},requestAnimationFrame(){},
  accRows:[{id:1,account_id:'200',acc_status:'active'}],accCol:()=> 'acc_status',renderAccountsModal(){},alert(){},rawData:[]});
ctx.window=ctx;
vm.runInContext(read('build/chartev.js'),ctx);
const normalize=x=>JSON.parse(JSON.stringify(x));
const loaded=await ctx.ceLoad();
assert.equal(loaded.ev.length,3);
assert.ok(queries.some(q=>q[0]==='account_events'&&q[2]==='kind'&&q[3].includes('account_ban')));
const built=normalize(ctx.ceBuild(loaded,[]));
assert.deepEqual(built['2026-12-24'].ban,['100']);
assert.ok(!built['2026-12-25']);
assert.deepEqual(built['2026-12-28'].ban,['200']);
vm.runInContext("ceByDay = ceBuild(ceRaw, []); ceStrip(['2026-12-24']);",ctx);
assert.match(host.innerHTML,/Cabinet bans: 2 in this period/);
assert.match(host.innerHTML,/No imported statistics on: 2026-12-28/);
failed=true;
assert.equal((await ctx.ceLoad(true)).ev.length,3,'retain previous events on temporary read failure');
vm.runInContext("ceStrip(['2026-12-24'])",ctx);
assert.match(host.innerHTML,/Cabinet events unavailable/);
ctx.currentTeam='Other';
assert.equal((await ctx.ceLoad()).ev.length,0,'do not reuse another team history');
ctx.currentTeam='T';failed=false;

vm.runInContext(read('build/events.js').split('/* ── синхронізація після завантаження даних ── */')[0],ctx);
ctx.evPaint=()=>{};
ctx.ceEventsChanged=()=>redraws++;
const legacy=read('index-legacy.html');
vm.runInContext(legacy.slice(legacy.indexOf('async function accSetStatus('),legacy.indexOf('async function accSetNote(')),ctx);
await ctx.accSetStatus(1,'ban');
assert.equal(calls.length,1);
assert.equal(calls[0].kind,'account_ban');
assert.equal(calls[0].to_state,'banned');
assert.equal(calls[0].team_name,'T');
assert.equal(redraws,1);
await ctx.accSetStatus(1,'ban');
assert.equal(calls.length,1,'same manual status does not log twice');
failed=true;ctx.accRows[0].acc_status='active';
await ctx.accSetStatus(1,'ban');
assert.equal(calls.length,1,'failed status write does not log event');

const ts=read('supabase/functions/fb-sync/index.ts');
const start=ts.indexOf('const EV_WORD:');
const end=ts.indexOf('/* ── один токен',start);
let requests=[], fallback=false;
const edge=vm.createContext({console,fetch:async(url,opts)=>{
  requests.push(JSON.parse(opts.body));
  return fallback && requests.length===1?{ok:false,text:async()=> 'PGRST204 could not find created_by'}:{ok:true};
}});
vm.runInContext(stripTypeScriptTypes('type Json = Record<string, any>;\n'+ts.slice(start,end)),edge);
await edge.noteChanges('https://example.invalid',{},'T','owner-123',[{account_id:'100',from:'active',to:'banned',note:'',reason:''}]);
assert.equal(requests[0][0].created_by,'owner-123');
assert.equal(requests[0][0].to_state,'banned');
requests=[];fallback=true;
await edge.noteChanges('https://example.invalid',{},'T','owner-123',[{account_id:'100',from:'active',to:'banned',note:'',reason:''}]);
assert.equal(requests.length,2);assert.ok(!('created_by' in requests[1][0]));
const sql=read('CASHFLOW_EVENTS_FIX.sql');
assert.match(sql,/having count\(distinct f.created_by\) = 1/i);
assert.match(sql,/and not \(kind in \('state', 'account_ban'\) and to_state in \('banned', 'running'\)\)/);
console.log('Cashflow: manual and FB bans, owner assignment, deduplication, date-range count, read-error cache, team isolation, preservation predicate passed.');
