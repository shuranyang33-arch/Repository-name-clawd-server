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
  assert.match(src,/#remnote\{position:absolute;left:2px;bottom:calc\(var\(--ph\)\*\.52\)/);
  assert.match(src,/\.chat #remnote\{display:none\}/);
  assert.match(src,/#stmenu,#remnote/); // hitAt 名单
  assert.match(src,/e\.key==='Escape'&&remDue/);
  assert.match(src,/remind:\(\)=>/);
  assert.match(src,/sfx\('remind'\)/);
  assert.match(src,/const remAns=!files\.length\?remHandle\(text\):null/);
  assert.doesNotMatch(src,/clawd-reminders[^\n]*fetch|fetch[^\n]*clawd-reminders/);
});
