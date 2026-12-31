const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
function load(){
  const seg=html.split('/*POMO*/')[1].split('/*/POMO*/')[0];
  const store={_:{},get(k,d){return k in this._?this._[k]:d},set(k,v){this._[k]=v}};
  const fn=new Function('L3','store','sample','noAI','sysText','PKEY','HM','say','moment','heart','tab','mode','buildHome',
    seg+';return{pomoClean,pomoEmbed,pomoReward,pomoFmt,pomoCaughtOK,pomoFallback,pomoBudget,pomoAILine,pomoState,pomoStart,pomoTick,pomoOnCategory,POMO_LINES}');
  const HM={coins:100};const said=[],moms=[];
  const api=fn((a,b,c)=>a,store,null,()=>true,()=>'SYS','tsun',HM,t=>said.push(t),t=>moms.push(t),()=>{},'home','pet',()=>{});
  return{api,store,HM,said,moms};
}
test('pomo: clean defaults 25/5, clamp, ban filter',()=>{
  const{api}=load();const p=api.pomoClean(null);
  assert.equal(p.focusMin,25);assert.equal(p.breakMin,5);assert.deepEqual(p.ban,['media','game']);assert.equal(p.phase,'idle');
  assert.equal(api.pomoClean({focusMin:999,breakMin:0,ban:['game','hack','game']}).focusMin,180);
  assert.deepEqual(api.pomoClean({ban:['game','hack','game']}).ban,['game']);
  assert.equal(api.pomoFmt(25*60000),'25:00');assert.equal(api.pomoFmt(61000),'01:01');
});
test('pomo: reward minus caught, floor 5',()=>{
  const{api}=load();assert.equal(api.pomoReward({focusMin:25,caught:0}),25);
  assert.equal(api.pomoReward({focusMin:25,caught:3}),19);
  assert.equal(api.pomoReward({focusMin:15,caught:99}),5);
});
test('pomo: caught only banned during focus, 5min cooldown',()=>{
  const{api}=load();const now=1000000;
  const p={phase:'focus',ban:['media','game'],endAt:now+600000,lastCaughtAt:0};
  assert.ok(api.pomoCaughtOK(p,'media',now));assert.ok(api.pomoCaughtOK(p,'game',now));
  assert.equal(api.pomoCaughtOK(p,'browser',now),false);
  assert.equal(api.pomoCaughtOK({...p,phase:'break'},'media',now),false);
  assert.equal(api.pomoCaughtOK({...p,lastCaughtAt:now-60000},'media',now),false);
  assert.ok(api.pomoCaughtOK({...p,lastCaughtAt:now-5*60000},'media',now));
});
test('pomo: personality templates all 7, caught asks agreed-not-to',()=>{
  const{api}=load();
  for(const k of['friendly','tsun','sharp','genki','cool','dumb','poet']){
    for(const kind of['start','caught','done','break'])assert.ok(api.POMO_LINES[k][kind],k+kind);
    assert.match(api.POMO_LINES[k].caught,/不是说好不用吗/)}
  assert.match(api.pomoFallback('tsun','caught'),/才不是/);
  assert.match(api.pomoFallback('unknown','start'),/陪你专注/);
});
test('pomo: AI budget 6/day, no-AI fallback',async()=>{
  const{api}=load();const t0=new Date(2026,11,19,10).getTime();
  for(let i=0;i<6;i++){const b=api.pomoBudget(t0);assert.ok(b.ok);b.spend()}
  assert.equal(api.pomoBudget(t0).ok,false);
  assert.equal(await api.pomoAILine('caught','media',10),api.pomoFallback('tsun','caught'));
});
test('pomo: start->caught->finish reward once->break->idle',async()=>{
  const{api,HM,moms}=load();
  api.pomoStart();let p=api.pomoState();assert.equal(p.phase,'focus');
  assert.ok(api.pomoOnCategory('media',Date.now()+1000));assert.equal(api.pomoState().caught,1);
  assert.equal(api.pomoOnCategory('media',Date.now()+2000),false); // cooldown
  const end=p.endAt;api.pomoTick(end+1);
  p=api.pomoState();assert.equal(p.phase,'break');assert.equal(HM.coins,100+23);
  api.pomoTick(end+2);assert.equal(HM.coins,123); // no double reward
  api.pomoTick(p.endAt+1);assert.equal(api.pomoState().phase,'idle');
  assert.ok(moms.some(t=>/开始专注/.test(t)));assert.ok(moms.some(t=>/抓包/.test(t)));
  assert.ok(moms.some(t=>/专注完成.*奖励/.test(t)));
});
test('pomo: mobile sync block, same state key, trilingual',()=>{
  assert.match(mob,/data-blk="pomo"/);assert.match(mob,/home\.pomo/);assert.match(mob,/renderPomo/);
  assert.match(mob,/pomoRewardM/);assert.match(html,/HM\.pomo/);
  for(const s of['🍅 专注（番茄钟）','🍅 Focus (Pomodoro)','开始专注','Start focus','Fokus starten','这轮先不用','Off-limits','Tabu'])
    assert.ok(html.includes(s)||mob.includes(s),s);
});
test('pomo: danger zone counts unchanged',()=>{
  for(const[p,n]of[['through',20],['setBounds',2],['fit()',45],['poll',37],['resize',12],['setInterval',52]])
    assert.equal(html.split(p).length-1,n,p)});
test('pomo: focus entry on top bar desktop, own section mobile',()=>{
  const d=fs.readFileSync('clawd2/index.html','utf8'),m=fs.readFileSync('mobile.html','utf8');
  assert.equal((d.match(/<div class="tabs">.*?<\/div>/s)[0].match(/<button/g)||[]).length,5);assert.match(d,/<div class="tabs">[\s\S]*?id="tPomo"/);
  assert.match(d,/id="tPomo">🍅 专注</);assert.match(d,/🍅 专注（番茄钟）/);assert.match(d,/id="pomoPage"/);assert.doesNotMatch(d,/foldBlock\('pomo'/);
  assert.match(m,/data-t="pomo"><svg.*?<\/svg>专注/);assert.match(m,/id="s-pomo"/);
});

test('pomo: playlist link remembered, embed only full-playback platforms (Spotify opens full version)',()=>{
  const{api}=load();
  const sp='https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc';
  assert.equal(api.pomoEmbed(sp),null); // Spotify 嵌进来只能预览，不嵌，点开完整版
  const ne='https://music.163.com/#/playlist?id=123456789';
  assert.match(api.pomoEmbed(ne,true).src,/music\.163\.com\/outchain\/player\?type=0&id=123456789&auto=1/);
  assert.match(api.pomoEmbed('https://music.163.com/song?id=42').src,/type=2&id=42&auto=0/);
  assert.equal(api.pomoEmbed('https://evil.example/playlist/1'),null);
  assert.equal(api.pomoEmbed('javascript:alert(1)'),null);
  assert.equal(api.pomoClean({playlist:sp}).playlist,'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M'); // 粘贴一次记住（归一化去 si 参数），随存档同步
  assert.equal(api.pomoClean({playlist:'https://evil.example/x'}).playlist,'');
  assert.equal(api.pomoClean({playlist:''}).playlist,''); // 删除后为空
  for(const s of['专注（番茄钟）','我的歌单','网易云','Spotify','这轮先不用','按「你用什么打开它」分类','删除'])
    assert.ok(html.includes(s)||mob.includes(s),s);
  assert.match(mob,/pomoEmbedM/);assert.match(mob,/dataset\.sig/); // 手机重渲染不重载播放器
});

test('pomo: custom minutes 37 kept, reward follows, junk clamps',()=>{
  const{api}=load();
  assert.equal(api.pomoClean({focusMin:37,breakMin:7}).focusMin,37);
  assert.equal(api.pomoClean({focusMin:37,breakMin:7}).breakMin,7);
  assert.equal(api.pomoReward({focusMin:37,caught:0}),37);
  assert.equal(api.pomoReward({focusMin:37,caught:1}),35);
  assert.equal(api.pomoClean({focusMin:'abc',breakMin:-3}).focusMin,25);
  assert.equal(api.pomoClean({focusMin:0,breakMin:999}).breakMin,60);
});
test('pomo: cat/mins clicks write fresh state, not stale pre-tick object',()=>{
  // regression: buildPomoBlk took p=pomoState() then pomoTick() rebuilt HM.pomo,
  // so clicks mutated a detached object and nothing changed on the real device.
  assert.match(html,/function buildPomoBlk\(box\)\{pomoTick\(\);const p=pomoState\(\)/);
  assert.match(html,/const upd=fn=>\{const q=pomoState\(\);fn\(q\);pomoSave\(\);buildPomoPage\(true\)\}/);
  assert.match(html,/q\.ban=q\.ban\.includes\(c\)/);
  assert.doesNotMatch(html,/p\.ban=on\?p\.ban\.filter/);
  assert.doesNotMatch(mob,/Off-limits this round/); // 手机网页看不到别的软件，这块只在电脑上设（2026-12-31 舒然）
});
test('pomo: custom duration UI desktop+mobile, trilingual, input guard',()=>{
  for(const src of[html,mob]){
    assert.match(src,/自选/);assert.match(src,/Custom/);assert.match(src,/Eigene/);
    assert.match(src,/\[15,25,45,60\],180/);assert.match(src,/\[5,10,15\],60/);
    assert.match(src,/pomo-custom/);
  }
  assert.match(html,/ctrlBusy\(box\)/);
  assert.match(mob,/dataset\.force/);
});
