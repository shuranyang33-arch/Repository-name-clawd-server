const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const code=src.slice(src.indexOf('/*REMIND-PARSE-START*/'),src.indexOf('/*REMIND-PARSE-END*/'));
const parseReminder=new Function(code+';return parseReminder')();
const now=new Date('2026-12-22T18:00:00').getTime();
const iso=p=>p&&p.at?new Date(p.at).toISOString():null;
test('zh clock: bare hour in afternoon means tonight, morning means tomorrow',()=>{
  assert.equal(iso(parseReminder('八点提醒我练琴',now)),'2026-12-22T20:00:00.000Z');
  assert.equal(parseReminder('八点提醒我练琴',now).text,'练琴');
  assert.equal(iso(parseReminder('早上八点提醒我起床',now)),'2026-12-23T08:00:00.000Z');
  assert.equal(iso(parseReminder('晚上8点半提醒我练琴',now)),'2026-12-22T20:30:00.000Z');
  assert.equal(iso(parseReminder('明天早上7:30提醒我起床',now)),'2026-12-23T07:30:00.000Z');
  assert.equal(parseReminder('提醒我明天八点练琴',now).text,'练琴');
});
test('zh relative, en and de',()=>{
  assert.equal(iso(parseReminder('10分钟后提醒我喝水',now)),'2026-12-22T18:10:00.000Z');
  assert.equal(iso(parseReminder('半小时后提醒我休息',now)),'2026-12-22T18:30:00.000Z');
  assert.equal(iso(parseReminder('一刻钟后提醒我喝水',now)),'2026-12-22T18:15:00.000Z');
  assert.equal(parseReminder('remind me at 8pm to practice',now).text,'practice');
  assert.equal(iso(parseReminder('remind me in 10 minutes to drink water',now)),'2026-12-22T18:10:00.000Z');
  assert.equal(parseReminder('erinnere mich um 20 Uhr ans Üben',now).text,'Üben');
  assert.equal(iso(parseReminder('erinnere mich in 10 Minuten ans Trinken',now)),'2026-12-22T18:10:00.000Z');
});
test('list/cancel and non-reminders pass through to chat',()=>{
  assert.deepEqual(parseReminder('我的提醒',now),{list:true});
  assert.deepEqual(parseReminder('取消提醒',now),{cancel:true});
  assert.equal(parseReminder('今天天气怎么样',now),null);
  assert.equal(parseReminder('八点见',now),null);
});
test('local only, note only when due, safe popup, sound via sfx switch',()=>{
  assert.match(src,/store\.get\('clawd-reminders',\[\]\)/);
  assert.match(src,/store\.set\('clawd-reminders',REMS\)/);
  assert.match(src,/\.chat #remnote\{display:none\}/);
  assert.match(src,/#stmenu,#remnote/); // hitAt 名单
  assert.match(src,/e\.key==='Escape'&&remDue/);
  assert.match(src,/remind:\(\)=>/);
  assert.match(src,/sfx\('remind'\)/);
  assert.match(src,/const remAns=!files\.length\?remHandle\(text\):null/);
  assert.doesNotMatch(src,/clawd-reminders[^\n]*fetch|fetch[^\n]*clawd-reminders/);
});
test('note held low at the claw, eyes clear, long text capped at two lines',()=>{
  assert.match(src,/#remnote\{position:absolute;left:calc\(10px \+ var\(--pex,0px\) \+ var\(--pl,0px\) \+ min\(var\(--pw\)\*\.92,74px\)\);bottom:10px/);
  assert.doesNotMatch(src,/#remnote\{[^}]*bottom:calc\(var\(--ph\)\*\.52\)/);
  assert.match(src,/\.remsnooze\{position:absolute;right:-13px;bottom:-17px/); // 等会儿往下挪，不压纸条文字
  assert.match(src,/\.rempaper\{[^}]*max-width:104px;max-height:46px/);
  assert.match(src,/\.remtxt\{[^}]*-webkit-line-clamp:2/);
  assert.match(src,/paper\.title=r\.text/); // 全文放 title，纸条不撑开
});
test('status cloud hidden while reminding, matter only on the note',()=>{
  assert.match(src,/\.wrap\.bubbling #petst\{opacity:0!important;visibility:hidden/);
  assert.match(src,/wrap\.classList\.add\('reminding'\)/);
  assert.match(src,/wrap\.classList\.remove\('reminding'\)/);
  const fire=src.slice(src.indexOf('function remFire'),src.indexOf('function remTick'));
  assert.match(src,/到点啦，我来叫你啦/);
  assert.doesNotMatch(fire,/r\.text/); // 气泡不重复事项
  assert.doesNotMatch(src,/点纸条或按 Esc 知道了/); // 不再写系统弹窗式说明
});
test('small check button with tooltip, snooze 10 minutes',()=>{
  assert.match(src,/ok\.className='remok';ok\.textContent='✓'/);
  assert.match(src,/ok\.title=L3\('知道了','Got it','Verstanden'\)/);
  assert.match(src,/later\.textContent=L3\('等会儿','Later','Später'\)/);
  assert.match(src,/at:Date\.now\(\)\+10\*60e3/);
});
test('two due at once queue, sleep wake catch-up, quiet defers ding',()=>{
  assert.match(src,/function remTick\(\)\{if\(remDue\)return/); // 一个一个来
  assert.match(src,/remmore/); // 排队角标 +n
  assert.match(src,/setTimeout\(remTick,700\)/); // 关掉/等会儿后下一个接着来
  assert.match(src,/\['visibilitychange','focus','pageshow'\][^\n]*remTick/); // 睡眠醒来补
  assert.match(src,/function remQuiet\(\)/);
  assert.match(src,/isDnd\(\)\)return true/);
  assert.match(src,/SCREEN_CAT==='game'&&Date\.now\(\)-SCREEN_CAT_AT<150000/);
  assert.match(src,/if\(due\.length&&!remQuiet\(\)\)remFire\(due\[0\]\)/); // 安静时段不发，结束后补
});
test('bubble line: batch pool/template, matter verbatim on paper only',()=>{
  for(const k of ['friendly','tsun','sharp','genki','cool','dumb','poet'])assert.match(src,new RegExp(k+':\\[L3\\('));
  assert.doesNotMatch(src,/remAiSay/); // 不再实时生成
  const fire=src.slice(src.indexOf('function remFire'),src.indexOf('function remTick'));
  assert.match(fire,/say\(remTemplate\(\),9000,\{cat:'remind'\}\)/);
  assert.match(src,/txt\.textContent='📝 '\+\(r\.text/); // 事项原样
});
test('quickbar only reminder, note form picks time, right menu first layer',()=>{
  const qb=src.indexOf('id="quickbar"'),form=src.indexOf('<form id="form">');
  assert.ok(qb>0&&qb<form);
  for(const id of ['qbRem','remform','remtext','remwhen','remok'])assert.ok(src.includes('id="'+id+'"'),id);
  for(const id of ['qbFeed','qbHide','feedpick'])assert.ok(!src.includes('id="'+id+'"'),id+' 不放按钮');
  assert.match(src,/data-min="10"/);assert.match(src,/data-min="60"/);assert.match(src,/data-min="0"/);
  assert.match(src,/remPickMin\*60000/);
  const menu=src.slice(src.indexOf('function petMenu'));
  assert.ok(menu.indexOf('📝 提醒我')<menu.indexOf('做个动作')); // 右键第一层，不在设置里
  assert.ok(menu.indexOf('🫥 藏起来')>menu.indexOf('⚙️ 设置')&&menu.indexOf('🫥 藏起来')<menu.indexOf('🚪 退出')); // 藏起来在分隔线下、退出上面，防手滑
  assert.match(src,/function remOpen\(\)\{setChat\(true\);setTab\('solo'\);remFormShow\(true\)\}/);
  // 提醒按钮和便利贴与面板统一样式，不用浅蓝
  assert.doesNotMatch(src,/#8ec9ee|#eaf7ff|#f4fbff|#d9f0ff|#17618f|#174a6b/);
  assert.match(src,/#quickbar button\{[^}]*background:var\(--soft\);color:var\(--ink\)/);
  assert.match(src,/\.rempaper\{[^}]*background:var\(--paper\);color:var\(--ink\)/);
  assert.match(src,/#remform\{[^}]*background:var\(--paper\);color:var\(--ink\)/);
  // 小钳身上不用 Chromium 黑色抓手光标（看起来像身体黑了一块）
  assert.match(src,/#pet\{[^}]*cursor:pointer/);
});

test('reminder list: each item can be edited and deleted', () => {
  assert.match(src, /id="remlist"/);
  assert.match(src, /function remListRender\(\)/);
  assert.match(src, /REMS=REMS\.filter\(x=>x\.id!==r\.id\)/); // delete single
  assert.match(src, /remEditId=r\.id/); // edit fills form
  assert.match(src, /r\.at=at;r\.text=text;remSave\(\)/); // save edit in place
});
