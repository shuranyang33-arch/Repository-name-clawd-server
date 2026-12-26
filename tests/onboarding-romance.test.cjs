const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const d=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const m=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
test('onboarding is a follow/stay choice + 3 steps / 30 seconds with actions',()=>{
  const block=d.slice(d.indexOf('function tourSteps'),d.indexOf('Object.assign(I18N.en,{"新手教程'));
  assert.equal((block.match(/\{e:'/g)||[]).length,4);
  assert.match(block,/30 秒认识我/);assert.match(block,/30 seconds/);assert.match(block,/30 Sekunden/);
  assert.match(block,/面板「朋友」→「加好友」/);assert.ok(!/右键 → 👥 朋友/.test(block));assert.match(block,/带我去沙滩/);assert.match(block,/现在扫码/);
});
test('romance stages trilingual desktop+mobile',()=>{
  for(const h of [d,m]){assert.match(h,/RSTAGE/);assert.match(h,/心动萌芽/);assert.match(h,/A little spark/);assert.match(h,/Ein kleiner Funke/);assert.match(h,/暗恋中/)}
});
test('romance crossing logs diary moment',()=>{
  assert.match(d,/sparkKey\(\)===k/);assert.match(d,/o\.log=/);assert.match(d,/感情线：/);
});

test('only one spark: compat + often-play + highest fond',()=>{
  for(const h of [d,m]){assert.match(h,/RCOMPAT/);assert.match(h,/好朋友/);assert.match(h,/Good friends/);assert.match(h,/Gute Freunde/)}
  assert.match(d,/sparkKey\(\)==='u:'\+p\.by/); /* 情侣只问心动的那位 */
  const block=d.slice(d.indexOf('const RCOMPAT'),d.indexOf('function romanceStage'));
  const run=(FOND,PKEY)=>new Function('FOND','PKEY',block+';return sparkKey()')(FOND,PKEY);
  // 性格不合的最高分也不心动，次高且合的胜出
  assert.equal(run({'u:a':{n:200,plays:50,ps:'sharp'},'u:b':{n:60,plays:20,ps:'genki'}},'tsun'),'u:b');
  // 不常一起玩不心动
  assert.equal(run({'u:a':{n:200,plays:3,ps:'genki'}},'tsun'),null);
  // 好感最高者胜出
  assert.equal(run({'u:a':{n:60,plays:20,ps:'genki'},'u:b':{n:90,plays:9,ps:'friendly'}},'tsun'),'u:b');
  // 已心动锁定，后来者更高也顶不掉
  assert.equal(run({'u:a':{n:40,plays:20,ps:'genki',rs:2},'u:b':{n:300,plays:99,ps:'friendly'}},'tsun'),'u:a');
  // 老存档无 plays 用好感近似
  assert.equal(run({'u:a':{n:40,ps:'genki'}},'tsun'),'u:a');
});
