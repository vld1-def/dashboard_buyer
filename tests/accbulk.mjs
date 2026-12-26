/* Bulk add regression test against the generated production JS, no database writes. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url),'utf8');
const region = html.slice(html.indexOf('function accKyivOffset()'), html.indexOf('function renderAccountsModal()'));
let next = [], forms = [], inserts = [], messages = [], fail = null, painted = 0, checked = 0;
const active = { id:1, account_id:'101', provider_name:'Old', timezone:2, profile:'Existing', tags:['old'] };
const hidden = { id:2, account_id:'act_202', status:'archive', profile:null, tags:[] };
const db = [active, hidden];
const ctx = vm.createContext({
  currentTeam:'Team', accRows:[{...active}],
  getTeamSetting:async()=>[],
  ask:async o=>{ forms.push(o); assert.ok(next.length,'unexpected modal'); return next.shift(); },
  sbFetchAll:async(t,build)=>{
    checked++; assert.equal(t,'accounts_mapping');
    const q = {eq:(field,value)=>{assert.equal(field,'team_name'); assert.equal(value,'Team'); return q}, order:()=>q};
    build(q);
    if(fail==='query') throw Error('read failed');
    return db.slice();
  },
  sb:{from:t=>({insert:rows=>({select:async()=>{
    assert.equal(t,'accounts_mapping'); inserts.push(rows);
    if(fail==='insert') return {error:{message:'insert failed'}};
    const saved=rows.map((r,i)=>({...r,id:100+i,created_at:'2026-12-26'}));
    db.push(...saved); return {data:saved,error:null};
  }})})},
  toast:(...a)=>messages.push(a),
  tell:(...a)=>messages.push(a),
  renderAccountsModal:()=>painted++,
  console
});
vm.runInContext(region,ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
const batch={acc:'101, 202\\nact_9007199254740999 303; 303\\t404', agent:'Shared', browser:'Browser 5', tz:'0', tags:'#warm, KG, warm'};
// Actual newline, tab, CRLF and comma separators – preserve full ID, not Number.
batch.acc = batch.acc.replace(/\\n/g,'\n').replace(/\\t/g,'\t')+'\r\n505';
const parsed=plain(ctx.accAccountIds(batch.acc));
assert.deepEqual(parsed,{ids:['101','202','9007199254740999','303','404','505'],invalid:[],duplicates:1});
assert.deepEqual(plain(ctx.accAccountIds('12abc, act_, 34')).invalid,['12abc','act_']);
next=[{...batch,acc:'bad, 303'},batch];
await ctx.accAdd();
assert.equal(forms.length,2);
assert.equal(forms[0].fields[0].type,'area');
assert.equal(forms[1].fields[0].value,'bad, 303');
assert.equal(forms[1].fields.find(f=>f.key==='browser').value,'Browser 5');
assert.equal(checked,1);
assert.equal(inserts.length,1);
assert.deepEqual(plain(inserts[0]).map(r=>r.account_id),['9007199254740999','303','404','505']);
for(const row of plain(inserts[0])) assert.deepEqual(row,{account_id:row.account_id,provider_name:'Shared',timezone:0,team_name:'Team',profile:'Browser 5',tags:['warm','KG']});
assert.equal(ctx.accRows.length,5);
assert.equal(ctx.accRows[0].provider_name,'Old');
assert.equal(ctx.accRows[1].id,100);
assert.equal(painted,1);
assert.match(messages.at(-1)[0],/Added: 4.*Already exist: 2.*Duplicate IDs skipped: 1/);

next=[{...batch,acc:'101, 202, 303, act_303'}];
await ctx.accAdd();
assert.equal(inserts.length,1);
assert.match(messages.at(-1)[0],/Added: 0.*Already exist: 3.*Duplicate IDs skipped: 1/);

next=[{...batch,acc:'606'}]; fail='query';
await ctx.accAdd();
assert.equal(inserts.length,1);
assert.equal(messages.at(-1)[1],'error');

next=[{...batch,acc:'606'}]; fail='insert';
await ctx.accAdd();
assert.equal(inserts.length,2);
assert.equal(ctx.accRows.length,5);
assert.equal(messages.at(-1)[1],'error');
assert.equal(painted,1);

next=[false]; fail=null;
await ctx.accAdd();
assert.equal(inserts.length,2);
console.log('Bulk accounts: valid/prefilled retry, long IDs, separators, shared metadata, hidden/existing/repeated skips, cancel and failed reads/writes passed.');
