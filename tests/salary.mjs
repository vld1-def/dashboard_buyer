import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

class Element {
  constructor() { this.children=[]; this.value=''; this.dataset={}; this.style={}; this.hidden=false; this.disabled=false; this.textContent=''; const set=new Set(['hidden']); this.classList={add:x=>set.add(x),remove:x=>set.delete(x),contains:x=>set.has(x)}; }
  replaceChildren(...nodes){this.children=nodes; this.value=nodes[0]?.value || '';}
  append(...nodes){this.children.push(...nodes);}
  add(n){this.children.push(n);}
  insertRow(){const n=new Element();this.append(n);return n;}
  insertCell(){return this.insertRow();}
  querySelectorAll(){return this.children.flatMap(n=>n.children.flatMap(c=>c.children.filter(b=>b.tag==='button')));}
  addEventListener(_,fn){this.click=fn;}
  setAttribute(){} reset(){} reportValidity(){return true;} focus(){}
}
const elements=new Map();
const el=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
let data=[{id:1,created_by:'me',team_name:'A',paid_at:'2026-12-10',salary_month:'2026-11-01',kind:'salary',currency:'USD',amount:100,note:'<img onerror=alert(1)>'},
  {id:2,created_by:'me',team_name:'A',paid_at:'2026-12-11',salary_month:'2026-12-01',kind:'bonus',currency:'UAH',amount:200,note:''},
  {id:3,created_by:'other',team_name:'A',paid_at:'2026-12-12',salary_month:'2026-12-01',kind:'salary',currency:'USD',amount:999,note:'private'},
  {id:4,created_by:'me',team_name:'B',paid_at:'2026-12-12',salary_month:'2026-12-01',kind:'salary',currency:'USD',amount:999,note:'other team'}];
let authHandler, nextId=5;
class Query {
  constructor(){this.filters=[];this.action='read';}
  eq(k,v){this.filters.push([k,v]);return this;}
  select(){return this;}
  order(){return this;}
  insert(row){this.action='insert';this.row=row;return this;}
  update(row){this.action='update';this.row=row;return this;}
  delete(){this.action='delete';return this;}
  then(resolve){const matched=data.filter(r=>this.filters.every(([k,v])=>r[k]===v));let result=matched;
    if(this.action==='insert'){const row={...this.row,id:nextId++};data.push(row);result=[row];}
    if(this.action==='update')matched.forEach(r=>Object.assign(r,this.row));
    if(this.action==='delete')data=data.filter(r=>!matched.includes(r));
    return Promise.resolve(resolve({data:result,error:null}));}
}
const window={confirm:()=>true};
const context={window,currentTeam:'A',sb:{from:()=>new Query(),auth:{getSession:async()=>({data:{session:{user:{id:'me'}}}}),onAuthStateChange:fn=>{authHandler=fn;}}},
  sbAllRows:async make=>await make(),document:{getElementById:el,createElement:tag=>Object.assign(new Element(),{tag}),body:new Element(),addEventListener(){}},
  Option:class{constructor(text,value){this.text=text;this.value=value;}}};
vm.runInNewContext(fs.readFileSync(new URL('../build/salary.js',import.meta.url),'utf8'),context);
await window.openSalaryModal();
assert.equal(el('salary-rows').children.length,2);
assert.equal(el('salary-totals').children.length,2);
assert.equal(el('salary-rows').children[0].children[4].textContent,'<img onerror=alert(1)>');
el('salary-filter').value='2026-12';window.salaryRender();
assert.equal(el('salary-rows').children.length,1);
assert.equal(el('salary-totals').children.length,1);
window.salaryOpenForm();
el('salary-paid').value='2026-12-29';el('salary-month').value='2026-12';el('salary-kind').value='advance';
el('salary-amount').value='49.99';el('salary-currency').value='USD';el('salary-note').value='test';
await window.salarySave({preventDefault(){}});
assert.equal(data.find(r=>r.id===5).created_by,'me');
assert.equal(data.find(r=>r.id===5).salary_month,'2026-12-01');
assert.equal(data.find(r=>r.id===5).amount,49.99);
window.salaryOpenForm(data.find(r=>r.id===5));el('salary-amount').value='60';
await window.salarySave({preventDefault(){}});
assert.equal(data.find(r=>r.id===5).amount,60);
const row=el('salary-rows').children.find(r=>r.children[4].textContent==='test');
await row.children[5].children[1].click();
assert.ok(!data.find(r=>r.id===5));
assert.equal(data.length,4);
authHandler('SIGNED_OUT',null);
assert.equal(el('salary-rows').children.length,0);
assert.ok(el('salary-modal').classList.contains('hidden'));
console.log('Salary: owner/team isolation, filters, totals, escaped notes, add/edit/delete, sign-out passed');
