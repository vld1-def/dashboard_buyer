/* Pure JS regression test; no local browser or real Drive is required. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const leg=fs.readFileSync('index-legacy.html','utf8');
const uniq=fs.readFileSync('build/uniq.js','utf8');
const css=fs.readFileSync('build/design.css','utf8');
const built=fs.readFileSync('index.html','utf8');
const docNodes={ 'task-list-container':{innerHTML:''}, 'tab-all':{classList:{add(){}}}, 'uq-drive-st':{textContent:'',classList:{toggle(){}}} };
const messages=[], files=[];
const ctx={
  document:{getElementById:id=>docNodes[id]||null,querySelectorAll:()=>[]},
  taskData:[
    {id:'one',status:'Completed',priority:'Low',text:'Done',created_at:'2026-12-24'},
    {id:'two',status:'In progress',priority:'High',text:'<img src=x onerror=alert(1)>\nNext step',created_at:'2026-12-25',tag:'TeamLead'},
    {id:'three',status:'Not in progress',priority:'Medium',text:'Plan',created_at:'2026-12-25'}
  ],
  normalizeDate:x=>x, tkRemindBadge:()=>'<span class="tk-badge">Reminder</span>',
  uqFiles:files, uiSrc:[], uqBusy:false, uqQueueDirty:false, teamDriveFolderId:'folder',
  _driveKey:()=> 'fake', driveFindCreative:async cid=>cid==='BAD'?null:{id:cid,name:cid+'.mp4',mimeType:'video/mp4'},
  fetch:async()=>new Response(new Uint8Array(4),{headers:{'content-type':'video/mp4'}}),
  Response, Uint8Array, File, TypeError, setTimeout, setInterval, clearInterval,
  uqMode(){}, uqRenderFileList(){}, uiPick:async()=>{}, openUniqModal:()=>{throw Error('Uniqueizer opened');},
  toast:(msg,kind)=>messages.push({msg,kind}), toastStep:()=>({say(){},done(){}}),
  crQueueOnly:false
};
ctx.window=ctx;vm.createContext(ctx);
const run=s=>vm.runInContext(s,ctx);
run(leg.slice(leg.indexOf('function escapeHtml(str)'),leg.indexOf('function populateGeoFilter')));
run(leg.slice(leg.indexOf('function renderTasks(filter)'),leg.indexOf('// Функція видалення таска (SQL)')));
run("renderTasks('All')");
const cards=docNodes['task-list-container'].innerHTML;
assert.equal((cards.match(/<article class="mission-card/g)||[]).length,3);
assert.ok(cards.indexOf('is-high')<cards.indexOf('is-medium'));
assert.match(cards,/&lt;img src=x onerror=alert\(1\)&gt;/);
assert.doesNotMatch(cards,/<img src=x/);
assert.match(cards,/openTaskDetails\(this.dataset.taskId\)/);
assert.match(cards,/changeStatus\(this.dataset.taskId, this.dataset.status\)/);
assert.match(cards,/deleteTaskRow\(this.dataset.taskId\)/);
assert.match(cards,/mission-tl/);
assert.match(cards,/tk-badge/);
assert.match(cards,/aria-pressed="true"/);
assert.equal(ctx.taskData[0].id,'one');
run("renderTasks('In progress')");
assert.equal((docNodes['task-list-container'].innerHTML.match(/<article/g)||[]).length,1);
run("renderTasks('Unknown')");
assert.match(docNodes['task-list-container'].innerHTML,/mission-empty/);
assert.match(css,/\.mission-grid \{ display:grid; grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.match(css,/@media\(max-width:620px\)[\s\S]*?\.mission-grid \{ grid-template-columns:minmax\(0,1fr\)/);
assert.match(built,/class="mission-header"/);
assert.match(built,/Creative ' \+ c \+ ' added to the Uniqueizer/);
run(uniq.slice(uniq.indexOf('let uqDriveBusy = false;'),uniq.lastIndexOf('</script>')));
let stopped=0,prevented=0;
const ev={stopPropagation(){stopped++},preventDefault(){prevented++}};
await ctx.crUniqRow(ev,'A');
assert.equal(files[0].name,'A.mp4');
assert.equal(stopped,1);assert.equal(prevented,1);
assert.ok(messages.some(x=>x.msg==='Creative A added to the Uniqueizer' && x.kind==='ok'));
await ctx.crUniqRow(ev,'BAD');
assert.ok(messages.some(x=>x.kind==='error'&&x.msg.includes('BAD')));
assert.ok(!messages.some(x=>x.msg==='Creative BAD added to the Uniqueizer'));
await ctx.crUniqRow(null,'a');
assert.equal(files.length,1);
ctx.crQueueOnly=true;
await ctx.crUniqRow(null,'B');
assert.equal(files.length,2);
let release;
ctx.fetch=()=>new Promise(r=>{release=()=>r(new Response(new Uint8Array(4),{headers:{'content-type':'video/mp4'}}));});
const pending=ctx.crUniqRow(null,'C');
while(!release) await new Promise(r=>setTimeout(r,0));
await ctx.crUniqRow(null,'c');
assert.ok(!messages.some(x=>x.msg==='Creative C added to the Uniqueizer'));
release();await pending;
assert.equal(files.filter(f=>f.name==='C.mp4').length,1);
assert.ok(messages.some(x=>x.msg==='Creative C added to the Uniqueizer'));
ctx.teamDriveFolderId=null;
await ctx.crUniqRow(null,'D');
assert.ok(!files.some(f=>f.name==='D.mp4'));
assert.ok(messages.some(x=>x.kind==='warn'&&x.msg.includes('Connect Google Drive')));
console.log('PASS: Mission task grid, priority order, escaped text, controls, filter, mobile rules; silent Creative list additions, named success, failure, duplicates and missing Drive');
