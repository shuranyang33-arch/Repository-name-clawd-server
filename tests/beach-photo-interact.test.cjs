const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
const srv=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');

test('photo is real: canvas scene+both looks+names/date, modal save, day timeline',()=>{
  assert.match(desk,/function brPhotoMake\(m\)/);
  assert.match(desk,/brDrawLook\(x,\{\.\.\.LOOK\},235,364,8\);brDrawLook\(x,beachPalLook\(m\),415,364,8\)/);
  assert.match(desk,/canvasBlob\(cv,\.95\)/);assert.doesNotMatch(desk,/cv\.toDataURL/);
  assert.match(desk,/保存照片/);assert.match(desk,/Save photo/);assert.match(desk,/Foto speichern/);
  assert.match(desk,/MOM\.unshift\(\{t,at:Date\.now\(\),k:'photo',img:ph.thumb}\)/);
  assert.match(desk,/只留最近6张/);
  assert.match(desk,/x\.img\.startsWith\('data:image\/'\)/); // timeline carries img
  assert.match(mob,/x\.img\.startsWith\('data:image\/'\)/); // mobile day can view
  // public moments strip img (no bloat to friends)
  const pub=desk.slice(desk.indexOf('function pubMoments'),desk.indexOf('function peerMoments'));
  assert.doesNotMatch(pub,/img/);
});
test('poke/splash immediate: bubble text updates now, not on next rebuild',()=>{
  assert.match(desk,/querySelectorAll\('#brScene \.bactor\[data-k="'\+key\+'"\] \.brsay'\)\.forEach\(e=>e\.textContent=t\)/);
  assert.match(desk,/brSayAt\('p:'\+m\.by,act,m\.ps,beachPalLook\(m\),true\);brActFx\(act,myBy\(\),m\.by\)/);
});
test('far act walks over and auto-does it on arrival; errors speak reasons',()=>{
  assert.match(desk,/BR\.pendingAct=\{act,by:m\.by,until:Date\.now\(\)\+15000\}/);
  assert.match(desk,/BR\.pendingAct=null;BR\.sel='p:'\+pa\.by;brAct\(pa\.act\)/);
  assert.match(desk,/好像已经离开海滩啦/);
  assert.match(desk,/刚玩过这个，等几秒再来/);
});
test('party member not in sync still acts locally instead of silent server reject',()=>{
  assert.match(desk,/const inSync=BSRV&&\(BSRV\.peers\|\|\[\]\)\.some\(x=>x\.by===m\.by\)/);
  assert.match(desk,/没真进同步（认识新朋友\/邀请还没挂上）：本地照样演/);
});
test('leaving friend pruned immediately: party/tag/bubble/selection + server residue',()=>{
  assert.match(desk,/function brPartyPrune\(by\)/);
  assert.match(desk,/\(BR\.peerBys\|\|\[\]\)\.forEach\(by=>\{if\(by!==my&&!peerBys\.has\(by\)\)brPartyPrune\(by\)\}\)/);
  assert.match(desk,/delete BR\.sayBy\['p:'\+by\]/);
  assert.match(srv,/r\.pos\.delete\(c\.by\); if \(r\.lastAct/);
  assert.match(srv,/离开就清位置和互动残留/);
});
test('danger zone counts unchanged',()=>{
  for(const[p,n]of[['through',20],['setBounds',2],['fit()',39],['poll',37],['resize',12],['setInterval',52]])
    assert.equal((desk.match(new RegExp(p.replace(/[()]/g,'\\$&'),'g'))||[]).length,n,p);
});
