/* Run without browser: real add/edit functions, stub Supabase and ask. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const region = html.slice(html.indexOf('function accKyivOffset()'), html.indexOf('function renderAccountsModal()'));
const original = { id: 1, account_id: '101', provider_name: 'Agent A', timezone: 0,
  profile: 'Browser 1', tags: ['warm', 'KG'], status: 'problem', status_note: 'keep' };
const calls = [], notices = [];
let next, last, fail = false, painted = 0;
const ctx = vm.createContext({
  accRows: [{ ...original }, { id: 2, account_id: '202', provider_name: 'hidden', tags: ['KG', 'other'] }],
  cabRows: [{ ...original }], currentTeam: 'TEAM',
  getTeamSetting: async () => ['hidden'],
  sbFetchAll: async () => [{ ...original }, { account_id: '404', status: 'archive', profile: null }],
  ask: async o => (last = o, next),
  toast: (...a) => notices.push(a), tell: (...a) => notices.push(a), console,
  renderAccountsModal: () => painted++, cabRender: () => {},
  sb: { from: t => ({
    insert: rows => ({ select: async () => {
      calls.push({ t, row: rows[0] }); return { data: [{ id: 3, ...rows[0] }], error: null };
    } }),
    update: patch => ({ eq: async (key,id) => {
      calls.push({t,key,id,patch}); return {error: fail ? {message:'failure'} : null};
    } })
  }) }
});
const plain = x => JSON.parse(JSON.stringify(x));
vm.runInContext(region,ctx);
next = {acc:'303',agent:'Agent A',tz:'0',browser:'B 3',tags:'#warm, KG, warm, new tag'};
await ctx.accAdd();
const f = plain(last.fields);
assert.deepEqual(f.map(x => x.key), ['acc','tz','agent','browser','tags','tag-options']);
assert.equal(f.find(x=>x.key==='browser').full,undefined);
assert.equal(f[0].type,'area');
assert.equal(f.find(x=>x.key==='tag-options').multi,true);
assert.deepEqual(f.find(x=>x.key==='tag-options').opts,['KG','other','warm']);
assert.deepEqual(f.find(x=>x.key==='agent').list,['Agent A']);
assert.equal(last.body,undefined);
assert.equal(f.find(x=>x.key==='browser').hint,undefined);
assert.deepEqual(plain(calls[0].row.tags),['warm','KG','new-tag']);
assert.equal(calls[0].row.timezone,0);
assert.equal(ctx.accRows[2].id,3);
next = {acc:'999',tz:'',agent:'New',browser:'',tags:'fresh, #fresh'};
await ctx.accEdit(1);
assert.equal(last.fields[0].readonly,true);
assert.equal(last.fields[0].value,'101');
assert.equal(last.fields[1].value,0);
assert.deepEqual(plain(calls[1]),{t:'accounts_mapping',key:'id',id:1,patch:{provider_name:'New',timezone:null,profile:null,tags:['fresh']}});
assert.equal(ctx.accRows[0].account_id,'101');
assert.equal(ctx.accRows[0].status_note,'keep');
assert.equal(ctx.accRows[0].status,'problem');
assert.deepEqual(plain(ctx.cabRows[0]),plain(ctx.accRows[0]));
next = false;
await ctx.accEdit(1);
assert.equal(calls.length,2);
next = {tz:'2',agent:'should not save',browser:'fail',tags:'fail'};
fail = true;
await ctx.accEdit(1);
assert.equal(ctx.accRows[0].provider_name,'New');
assert.equal(ctx.cabRows[0].profile,null);
assert.equal(painted,2);
assert.equal(notices.at(-1)[1],'error');
console.log('Accounts: multi-tag add, prefills, edit, cancellation, database error, status/ID retention and FB LIVE cache all passed.');
