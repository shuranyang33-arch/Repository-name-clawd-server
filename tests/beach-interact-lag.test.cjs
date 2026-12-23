const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');

test('sync move does not rebuild beach: only roster/carry/act changes full render',()=>{
  assert.match(desk,/BR\.srvSig===sig\)\{brItems\(\);brHead\(\);brPlace\(\)\}/);
  assert.match(desk,/只有名单\/驮人\/互动变了才全量重建/);
});
test('act buttons not rebuilt when unchanged (click not swallowed)',()=>{
  assert.match(desk,/if\(BR\.actsSig===sig&&bar\.querySelector\('button'\)\)return/);
  assert.match(desk,/同步每600ms重建会把正按下的按钮换掉/);
});
test('items not rebuilt when spawn set unchanged',()=>{
  assert.match(desk,/if\(BR\.itemsSig===sig&&w\.querySelector\('\.br-item'\)\)return/);
});
test('press gives immediate feedback before server roundtrip',()=>{
  assert.ok(desk.includes('button[data-act="'+"'+act+'"+'"]'));
  assert.match(desk,/classList\.add\('pressed'\)/);
  assert.match(desk,/\.br-acts button\.pressed\{/);
  assert.match(desk,/先演出来：气泡立刻换字\+特效，服务器确认后对方那边同步/);
  assert.match(desk,/申请驮 '\+m\.pn\+' 中/);
});
test('far act walks over instead of dead button; errors speak',()=>{
  assert.match(desk,/我走过去啦，走近了就/);
  assert.match(desk,/Walking over — will do it when close/);
  assert.match(desk,/没连上，再点一次试试/);
  assert.doesNotMatch(desk,/beachSyncAct[\s\S]{0,600}catch\(e\)\{\}/);
});
test('danger zone counts unchanged',()=>{
  for(const[p,n]of[['through',20],['setBounds',2],['fit()',45],['poll',37],['resize',12],['setInterval',52]])
    assert.equal((desk.match(new RegExp(p.replace(/[()]/g,'\\$&'),'g'))||[]).length,n,p);
});

const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
const dl=fs.readFileSync(path.join(__dirname,'..','download.html'),'utf8');
test('party is single truth: friend tag and sign derive from party, not stale presence',()=>{
  assert.match(desk,/const o=partyBys\(\)\.has\(p\?\.by\)\?'comb':p\?\.presence\?\.out/);
  assert.match(desk,/partyBys\(\)\.has\(frNow\(el\)\?\.by\)\?'comb'/);
  assert.match(desk,/function outSignSync\(\)\{if\(!OUT\|\|OUT\.job!=null\)return;const names=\(OUT\.party\|\|\[\]\)/);
  assert.match(mob,/deskPeer\(\)\?\.presence\?\.bp\|\|\[\]\)\.some\(m=>m\.by&&m\.by===p\.by\)\?L3\('🌊 赶海中'/);
});
test('three states: invited-not-accepted no together sign, accepted tag comb, offline pruned',()=>{
  const src=desk.slice(desk.indexOf('function partyBys'),desk.indexOf('function combNo'));
  let OUT={job:null,party:[],inv:[{by:'f1'}],sign:'🌊 赶海中'},allFriends=[{by:'f1'}];
  const pet={classList:{contains:()=>true}},$=()=>({textContent:''}),L3=(a)=>a,T=(a)=>a,stBubSet=()=>{},document={getElementById:()=>null};let stNow='';
  let renders=0;const beachShow=()=>{},beachSceneSync=()=>{},combPartySync=()=>{},pushMe=()=>{},renderFriends=()=>renders++;
  eval(src+';globalThis.__gone=partyGoneAt');const partyGoneAt=globalThis.__gone;
  outSignSync();assert.equal(OUT.sign,'🌊 赶海中');assert.equal(partyBys().has('f1'),false); // 未接受：在家标签、不写一起
  OUT.party=[{by:'f1',pn:'江月'}];outSignSync();
  assert.match(OUT.sign,/和 江月 赶海中/);assert.equal(partyBys().has('f1'),true); // 已接受：标签赶海中
  allFriends=[];partyTruthSync();assert.equal(OUT.party.length,1); // 离线宽限内不摘
  partyGoneAt.f1=Date.now()-16000;partyTruthSync();
  assert.equal(OUT.party.length,0);assert.equal(OUT.sign,'🌊 赶海中');assert.ok(renders>0); // 离线摘除，牌子同步
});
test('download page windows links all v1.3.22',()=>{
  assert.equal((dl.match(/releases\/download\/v1\.3\.22\/xiaoqian-setup\.exe/g)||[]).length,1); // 备用指 GitHub v1.3.22
  assert.equal((dl.match(/dl\.xiaoqian\.app\/xiaoqian-setup-1\.3\.22\.exe/g)||[]).length,1); // 主按钮指 dl 直链 v1.3.22
  assert.equal((dl.match(/xiaoqian-setup-1\.3\.19\.exe/g)||[]).length,0);
  assert.equal((dl.match(/dl\.xiaoqian\.app\/xiaoqian-win\.zip/g)||[]).length,6);
  assert.doesNotMatch(dl,/1\.3\.17/);
});
