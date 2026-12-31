const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
const server=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');

test('ring map: wrap/delta/nearest, camera shift, triplicated layers',()=>{
  const m=desk.match(/const brWrap=[\s\S]*?const brNear=[^\n]*/);assert.ok(m);
  const ctx=vm.createContext({BRW:260});vm.runInContext(m[0]+'\n;globalThis.api={brWrap,brDelta,brNear}',ctx);
  const a=ctx.api;
  assert.equal(a.brWrap(265),5);assert.equal(a.brWrap(-5),255);
  assert.equal(a.brDelta(10-250),20);assert.equal(a.brDelta(250-10),-20);
  assert.equal(a.brNear(10,250),270);assert.equal(a.brNear(250,10),-10);
  assert.match(desk,/x=brNear\(brWrap\(x\),cur\.x\)/); // 点地走最近环形方向
  assert.match(desk,/\[-BRW,0,BRW\]/); // 复制层接缝
  assert.match(desk,/整组平移一个世界宽/);
  assert.doesNotMatch(desk,/Math\.max\(-1\.6\*SW/); // 镜头不再钳死在两端
});

test('server ring: move wraps, pickup/distance use ring delta',()=>{
  assert.match(server,/const beachWrap =/);
  assert.match(server,/let x = beachWrap\(/);
  assert.match(server,/Math\.abs\(beachDelta\(it\.x - p\.x\)\) <= 9/);
  assert.match(server,/beachDelta\(q\.x - p\.x\)/);
});

test('villagers beachcomb: 3 residents, wander+pick anim, greet, mobile presence',()=>{
  assert.match(desk,/function brVillagers\(\)/);
  assert.match(desk,/villLookSpec\(vi\)/); // 真实造型
  assert.match(desk,/BR\.vtgt\[k\]/); // 自己走动找东西
  assert.match(desk,/brVillSay\(vi,'greet'\)/); // 性格台词打招呼（AI现编+模板兜底）
  assert.match(desk,/bv:beachTrip\(\)\?brVillagers\(\)/);
  assert.match(mob,/deskPeer\(\)\?\.presence\?\.bv/);
  assert.doesNotMatch(desk,/brVillagers\(\)[\s\S]{0,200}specialPicked/); // 不抢特别战利品
});

test('shells fade in with wave sparkle, fade out on pick, counts unchanged',()=>{
  assert.match(desk,/\.br-item\.born\{animation:brBorn/);
  assert.match(desk,/@keyframes brBorn/);
  assert.match(desk,/knownItems/); // 只新刷的淡入
  assert.match(desk,/classList\.add\('gone'\)/);
  assert.match(server,/untaken < 32/); // 刷新数量不变
});

test('error toasts never show [object Object]',()=>{
  for(const src of [desk,mob]){
    assert.match(src,/function errText\(e\)/);
    assert.match(src,/replaceAll\('\[object Object\]',''\)/);
    assert.doesNotMatch(src,/String\(e\?\.\s*message\|\|e\)/);
  }
  assert.doesNotMatch(desk,/礼物稍后自动再试（'\+why/);
  const m=desk.match(/function errText\(e\)\{[\s\S]*?return m&&[^\n]*/);const ctx=vm.createContext({});
  vm.runInContext(m[0]+'\n;globalThis.f=errText',ctx);
  assert.equal(ctx.f({}),'');assert.equal(ctx.f({err:'gone'}),'gone');
  assert.equal(ctx.f(new Error('慢')),'慢');assert.equal(ctx.f('[object Object]'),'');
});

test('danger zone counts unchanged',()=>{
  for(const[p,n]of[['through',20],['setBounds',2],['fit()',45],['poll',37],['resize',12],['setInterval',52]])
    assert.equal((desk.match(new RegExp(p.replace(/[()]/g,'\\$&'),'g'))||[]).length,n,p);
});

// --- 在家/赶海中标签：只在我出门时挂，回家清掉 ---
test('friend home/beach tags only while I am out, cleared on return', () => {
  assert.ok(desk.includes("tg.className='frtag stbub'"), 'status cloud always on friend');
  assert.ok(desk.includes("const out=OUT?(partyBys().has(frNow(el)?.by)?'comb':frNow(el)?.presence?.out):null"), 'frsign gated on OUT');
  assert.ok(desk.includes("pet.classList.remove('out');try{renderFriends()}"), 'plazaBack re-renders yard');
  assert.ok(mob.includes("away=pc&&!!dk?.out"), 'mobile status gated on my crab out');
});

// --- 好友卡邀请一起赶海 ---
test('friend card invite-to-beach button desktop+mobile, offline grey', () => {
  assert.ok(desk.includes("🌊 邀请一起赶海") && desk.includes('inviteBeach(p)'));
  assert.ok(desk.includes("x.disabled=true;x.title=off"), 'offline grey with hint');
  assert.ok(desk.includes('function inviteBeach(p)'));
  assert.ok(desk.includes("plazaGo(true,true,p)"), 'self departs unlimited with target');
  assert.ok(desk.includes("fr:'comb',ms:0,unlimited:1"), 'existing comb invite flow');
  assert.ok(desk.includes("k==='mcomb'") && desk.includes('p.by===myBy()'), 'mobile relay only own phone');
  assert.ok(mob.includes('一起赶海') && mob.includes('inviteBeachM(pc)'));
  assert.ok(mob.includes("fr:'mcomb'"), 'mobile relays to own desktop');
  assert.ok(mob.includes('if(pc&&deskPeer()){'), 'mobile only offers it when both computers are on');
  assert.ok(server.includes('beachSyncAllow'), 'server allows late invite into trip');
  assert.ok(desk.includes('br-bg'), 'loop background copies');
});
