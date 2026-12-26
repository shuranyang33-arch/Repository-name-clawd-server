const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
test('trip kind is single truth, return messages not merged across kinds',()=>{
  assert.match(html,/kind:'job',job:j/);
  assert.match(html,/OUT\.kind='beach'/); /* 出门统一赶海，不再有 plaza/resident 出门类型 */
  assert.match(html,/o\.kind=o\.job!=null\?'job':'beach'/);
  for(const k of ['return-job','return-beach'])assert.ok(html.includes(k),k);
  assert.match(html,/kind\.startsWith\('return-'\)\|\|kind==='spend'\|\|kind==='friend'\?text:/);
  assert.match(html,/items=s\.q\.filter\(x=>x\.kind===top\.kind\);s\.q=s\.q\.filter\(x=>x\.kind!==top\.kind\)/);
  assert.match(html,/out:OUT\?\(OUT\.job!=null\?'work':'comb'\)/);
  assert.doesNotMatch(html,/OUT&&OUT\.job\)plazaBack/);
});
test('shells balance vs allowance pouch labelled',()=>{
  assert.match(html,/你现在有 /);assert.match(html,/小钳钱袋里另有/);
  assert.match(html,/零花钱，和你的贝壳分开算/);
  assert.doesNotMatch(html,/你的贝壳一共/);
});
test('beach live title and player+resident counts, no plaza wording',()=>{
  assert.match(html,/🏖️ 沙滩现场/);
  assert.match(html,/位玩家 \+ '\+nRes\+' 位居民在沙滩/);
  assert.ok(!html.includes('广场'),'广场残留');
  assert.ok(!/ Plaza[ ']/.test(html),'Plaza文案残留'); /* 函数名 buildPlazaLive 等内部标识保留 */
});
test('shop filter one row short labels',()=>{
  assert.match(html,/🧑‍🎨 小人/);assert.match(html,/🪑 家具/);assert.match(html,/🍤 食物/);
  assert.match(html,/\.shop-tabs\{display:flex;flex-wrap:nowrap;overflow-x:auto/);
  assert.match(html,/\.shop-tabs button\{[^}]*white-space:nowrap/);
  assert.match(mob,/\.cr-types\{[^}]*flex-wrap:nowrap;overflow-x:auto/);
});
test('first tab fixed Xiaoqian, friends contrast',()=>{
  assert.match(html,/b\.textContent=\(\(typeof isNonCrab==='function'&&isNonCrab\(\)\)\?'✨ ':'🦀 '\)\+PNAME;/);
  assert.doesNotMatch(html,/cSolo'\)\.textContent='🦀 '\+PNAME/);
  assert.match(html,/\.rel \.off\{opacity:\.85\}/);
  assert.match(mob,/\.fr\.off\{opacity:\.85\}/);
});
test('danger zone counts unchanged',()=>{
  for(const[p,n]of[['through',20],['setBounds',2],['fit()',45],['poll',37],['resize',12],['setInterval',52]])
    assert.equal(html.split(p).length-1,n,p);
});
test('focus: ring ticks each second via existing interval, start rebuilds forced',()=>{
  assert.match(html,/setInterval\(\(\)=>\{yardSettle\(\);try\{pomoRingTick\(\)\}catch\(e\)\{\}try\{remoteTick\(\)\}catch\(e\)\{\}\},1000\)/);
  assert.match(html,/function pomoRingTick\(\)\{if\(tab!=='pomo'/);
  assert.match(html,/pomoSay\('start'\);if\(p\.autoOpen!==false&&POMO_OPEN_ONLY\.includes\(pomoKind\(p\.playlist\)\)\)pomoOpen\(p\.playlist\);if\(tab==='pomo'\)buildPomoPage\(true\)/); // 开始专注自动打开完整版歌单（可关）
  assert.match(html,/if\(t==='pomo'\)\{buildPomoPage\(true\);return\}/);
});
test('home beach button three states, call-back-then-beach, visiting leaves room',()=>{
  assert.match(html,/id="soloBeachBtn"/);
  assert.match(html,/🌊 主动去赶海/);assert.match(html,/🌊 叫回来去赶海/);assert.match(html,/🌊 查看海滩/);
  assert.match(html,/if\(OUT\)\{await plazaBack\(true\);if\(OUT\)return\}/);
  assert.match(html,/await matchExit\(true\)/);
  assert.match(html,/plazaGo\(true,true\);if\(beachTrip\(\)\)beachSceneOpen\(\)/);
  assert.match(html,/function plazaGo\(manual,forceBeach,inviteP\)/);
  assert.match(html,/PLAZA&&!forceBeach&&!inviteP\?plazaPref/);
});
test('beach auto-open: any source pops when switch on, no idle gate',()=>{
  assert.match(html,/if\(beachTrip\(\)&&BAUTO&&!trip\.beachClosed&&!trip\.beachSeen&&!flwing\(\)\)beachSceneOpen\(\)/); // 开着「跟着鼠标跑」时不弹；其余新出发弹，本趟关掉/已看过不重弹
  assert.doesNotMatch(html,/BAUTO&&\(OUT\.manual\|\|OUT\.host\|\|idle<60000\)/);
  assert.ok(html.indexOf("let BAUTO=")<html.indexOf("function outVisual"),'BAUTO declared before outVisual');
});
