const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const NOW=Date.UTC(2026,11,23,12);
const root=path.join(__dirname,'..'),d=fs.readFileSync(path.join(root,'clawd2/index.html'),'utf8'),m=fs.readFileSync(path.join(root,'mobile.html'),'utf8');
test('mobile poke friend: desktop protocol, 10s cooldown, receive toast, trilingual',()=>{
  const code=m.slice(m.indexOf('/*POKELOGIC*/'),m.indexOf('/*/POKELOGIC*/'));
  const ctx=vm.createContext({});vm.runInContext(code+'\nglobalThis.api={pokeReady,pokeWait};',ctx);
  const cd={};assert.equal(ctx.api.pokeReady(cd,'a',NOW),true);
  cd.a=NOW+10000;assert.equal(ctx.api.pokeReady(cd,'a',NOW),false);      // 冷却中不能连戳
  assert.equal(ctx.api.pokeReady(cd,'a',NOW+10000),true);
  assert.equal(ctx.api.pokeWait(cd,'a',NOW),10);
  assert.equal(ctx.api.pokeReady(cd,'b',NOW),true);                       // 冷却按朋友分开
  assert.match(m,/emit\('poke',\{to:peer,act:'poke',mob:1\}\)/);          // 复用桌面协议
  assert.match(m,/d\.act==='poke'/);                                      // 手机收到有提示
  assert.match(m,/pokeGot\[m\.by\]/);                                     // 接收防刷屏
  for(const t of ['戳一戳','Poke','Stupsen','戳了你一下','poked you','hat dich gestupst','刚戳过啦'])
    assert.ok(m.includes(t),t);
  // 服务器 poke topic 已有通用转发，无需改协议
  const srv=fs.readFileSync(path.join(root,'server.js'),'utf8');
  assert.match(srv,/'poke'/);
});

test('小宝宝和村民感情线去掉了，好友的感情线还在（2026-12-31 舒然）',()=>{
  for(const h of[d,m]){assert.ok(!/BABIES|babyBirth|babyChoose|svBabiesPick/.test(h));assert.match(h,/delete out\.baby;delete out\.babies;delete out\.babyWish;/);assert.match(h,/!k\.startsWith\('v:'\)/)}
  assert.ok(!/villWish|villTogether/.test(d));assert.match(d,/感情线：/);assert.match(m,/romanceLine\(f\)/);
});
