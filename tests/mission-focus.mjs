import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
for (const path of process.argv.slice(2).length ? process.argv.slice(2) : ['index-legacy.html','index.html']) {
  const src = fs.readFileSync(path, 'utf8');
  const start = src.indexOf('function missionTaskParts(text) {');
  const end = src.indexOf('// Функція видалення таска (SQL)',start);
  assert.ok(start >= 0 && end > start);
  const container = {innerHTML:'',open:false,querySelector(){return this.open ? {} : null}};
  let active = '';
  const tabs = ['all','not-in-progress','in-progress','completed'].map(id=>({id:'tab-'+id,classList:{remove(){},add(){active=id}}}));
  const taskData = [
    {id:1,priority:'Low',status:'Not in progress',text:'Low title\nLow details',created_at:'2026-12-30'},
    {id:2,priority:'High',status:'In progress',text:'High <title>\r\nDescription & notes\r\nAnother line',created_at:'2026-12-30',tag:'TeamLead'},
    {id:3,priority:'High',status:'Completed',text:'Completed title',created_at:'2026-12-30'}
  ];
  const ctx = {taskData,document:{getElementById:id=>id==='task-list-container'?container:tabs.find(t=>t.id===id),querySelectorAll:()=>tabs},
    escapeHtml:s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),
    normalizeDate:s=>s,tkRemindBadge:()=>'<span>reminder</span>'};
  vm.runInNewContext(src.slice(start,end),ctx);
  assert.equal(ctx.missionTaskParts('  \nTitle\r\nDescription\r\nNext').title,'Title');
  assert.equal(ctx.missionTaskParts('  \nTitle\r\nDescription\r\nNext').description,'Description\nNext');
  assert.equal(ctx.missionTaskParts('One line').description,'');
  ctx.renderTasks('All');
  let html = container.innerHTML;
  assert.equal(active,'all');
  assert.ok(html.indexOf('High priority') < html.indexOf('Up next'));
  assert.ok(html.indexOf('Up next') < html.indexOf('<details class="mission-completed"'));
  assert.ok(html.includes('mission-item-title">High &lt;title&gt;'));
  assert.ok(html.includes('mission-item-description">Description &amp; notes\nAnother line'));
  assert.ok(html.includes('class="mission-completed"><summary>'));
  assert.ok(html.includes('<option value="In progress" selected>'));
  assert.ok(html.includes('openTaskDetails(this.dataset.taskId)'));
  assert.ok(html.includes('deleteTaskRow(this.dataset.taskId)'));
  assert.ok(!html.includes('High <title>'));
  container.open = true;
  ctx.renderTasks('All');
  assert.ok(container.innerHTML.includes('class="mission-completed" open>'));
  ctx.renderTasks('Completed');
  assert.equal(active,'completed');
  assert.ok(container.innerHTML.includes('Completed title'));
  assert.ok(!container.innerHTML.includes('High &lt;title&gt;'));
  assert.ok(!container.innerHTML.includes('<details'));
  ctx.renderTasks('In progress');
  assert.ok(container.innerHTML.includes('High &lt;title&gt;'));
  assert.ok(!container.innerHTML.includes('Low title'));
  taskData.length=0;
  ctx.renderTasks('All');
  assert.ok(container.innerHTML.includes('No tasks in this view'));
  console.log(path + ': title, description, ordering, filters, status controls, completed disclosure and safe escaping passed');
}
