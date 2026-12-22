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
  assert.match(src,/#remnote\{position:absolute;left:calc\(10px \+ var\(--pex,0px\) \+ var\(--pl,0px\) \+ min\(var\(--pw\)\*\.79,62px\)\);bottom:10px/);
  assert.doesNotMatch(src,/#remnote\{[^}]*bottom:calc\(var\(--ph\)\*\.52\)/);
  assert.match(src,/\.rempaper\{[^}]*max-width:104px;max-height:46px/);
  assert.match(src,/\.remtxt\{[^}]*-webkit-line-clamp:2/);
  assert.match(src,/paper\.title=r\.text/); // 全文放 title，纸条不撑开
});
test('status cloud hidden while reminding, matter only on the note',()=>{
  assert.match(src,/\.wrap\.reminding #petst\{opacity:0!important;visibility:hidden/);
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
test('bubble line: personality template first, AI in character replaces, matter never sent',()=>{
  for(const k of ['friendly','tsun','sharp','genki','cool','dumb','poet'])assert.match(src,new RegExp(k+':\\[L3\\('));
  const ai=src.slice(src.indexOf('function remAiSay'),src.indexOf('function remFire'));
  assert.match(ai,/sysText\(\)/); // 带性格的系统提示
  assert.match(ai,/sample\(p,\{cache:false\}\)/);
  assert.match(ai,/clawd-rem-ai/);assert.match(ai,/st\.n>=12/); // 每天限额，超了用模板
  assert.match(ai,/noAI\(\)/); // AI 没连上用模板
  assert.doesNotMatch(ai,/\+r\.text|r\.text\+/); // 事项不发给 AI
  assert.match(ai,/remDue===r/); // 已关掉/等会儿就不换气泡
  assert.match(ai,/t\.includes\(r\.text\)/); // AI 说出事项就不采用，留模板
  const fire=src.slice(src.indexOf('function remFire'),src.indexOf('function remTick'));
  assert.match(fire,/say\(remTemplate\(\),9000\)/); // 先模板立刻说
  assert.match(fire,/remAiSay\(r\)/);
});
