const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const rd=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),desk=rd('clawd2/index.html'),phone=rd('mobile.html');
const core=s=>s.match(/\/\*BANK\*\/[\s\S]*?\/\*\/BANK\*\//)[0],view=s=>s.match(/\/\* 贝壳街里「低保社 · 高利贷」那一栏[\s\S]*?\/\*\/BANKVIEW\*\//)[0],srv=rd('server.js');
const D=86400000,T=1798600000000;
const C=vm.runInNewContext(core(desk)+'({bankOf,loanOwe,loanLate,aidBlock,aidTake,loanTake,loanPay,loanCollect,seaPay,seaPick,SEA_KINDS,seaStart,seaStep})',{});
test('bank rules and panel are the same on computer and phone',()=>{assert.equal(core(phone),core(desk));assert.equal(view(phone),view(desk))});
test('relief: only when really broke, once per 24h',()=>{
  const life={market:{pos:{xq:{n:0,c:0}},lev:[]}},home={coins:99};
  assert.equal(C.aidTake(life,home,T),1000);assert.equal(home.coins,1099);
  home.coins=0;assert.equal(C.aidBlock(life,0,T+D-1),'wait');assert.equal(C.aidBlock(life,0,T+D),'');
  assert.equal(C.aidBlock(life,100,T+D),'rich');
  life.market.pos.xq.n=1;assert.equal(C.aidBlock(life,0,T+D),'stock');
  life.market.pos.xq.n=0;life.market.lev=[{n:1}];assert.equal(C.aidBlock(life,0,T+D),'stock');
  life.market.lev=[];C.loanTake(life,home,500,T);assert.equal(C.aidBlock(life,0,T+D),'loan')});
test('loan: 10% a day, min one day, capped at double, one at a time',()=>{
  const life={},home={coins:10};
  for(const bad of [0,-5,5001,1.5,NaN])assert.equal(C.loanTake(life,home,bad,T),0);
  assert.equal(C.loanTake(life,home,5000,T),5000);assert.equal(home.coins,5010);assert.equal(C.loanTake(life,home,500,T),0);
  const l=life.bank.loan;assert.deepEqual([T,T+D,T+D+1,T+3*D,T+10*D,T+99*D].map(n=>C.loanOwe(l,n)),[5500,5500,6000,6500,10000,10000]);
  assert.equal(C.loanPay(life,home,T),5010);assert.equal(home.coins,0);assert.equal(C.loanOwe(life.bank.loan,T),490);
  home.coins=9000;assert.equal(C.loanPay(life,home,T),490);assert.equal(life.bank.loan,null);assert.equal(home.coins,8510)});
test('collectors take half of new income only after 3 days, never old savings, and stop when paid',()=>{
  const life={},home={coins:0};C.loanTake(life,home,1000,T);home.coins=5000;
  assert.equal(C.loanCollect(life,home,T+2*D),0);const n=T+3*D+1;
  assert.equal(C.loanCollect(life,home,n),0);assert.equal(home.coins,5000);
  home.coins+=300;assert.equal(C.loanCollect(life,home,n),150);assert.equal(home.coins,5150);assert.equal(C.loanCollect(life,home,n),0);
  home.coins-=5000;assert.equal(C.loanCollect(life,home,n),0);home.coins+=10;assert.equal(C.loanCollect(life,home,n),5);
  home.coins+=1e6;const owe=C.loanOwe(life.bank.loan,n);assert.equal(C.loanCollect(life,home,n),owe);assert.equal(life.bank.loan,null)});
test('broken saves are repaired, debts block gifting shells, only the computer collects',()=>{
  for(const bank of [null,[],{aid:'x',loan:{p:1e9,t:1}},{loan:{p:5}}]){const l={bank};assert.equal(C.bankOf(l).loan,null);assert.equal(l.bank.aid||0,0)}
  for(const f of ['giveShells(fr)','shopGiftMenu(x)'])assert.ok(desk.includes('async function '+f+'{if(bankNoGift())return;'));
  assert.equal((desk.match(/if\(bankNoGift\(\)\)return;/g)||[]).length,3);
  assert.equal((phone.match(/loanCollect\(/g)||[]).length,1);assert.match(phone,/off:GS\.busy\|\|svPendingDesktop\(\)/)});
test('catching seafood: harder pays more, misses pay nothing, no daily cap, shark debt first',()=>{
  const life={},home={coins:0};C.loanTake(life,home,500,T);home.coins=0;
  assert.equal(C.seaPay(life,home,T,'fish',false,.9).c,0);assert.equal(C.seaPay(life,home,T,'nope',true,0),null);
  assert.equal(C.seaPay(life,home,T,'gold',true,0).v,300);const r=C.seaPay(life,home,T,'gold',true,.999999);assert.equal(r.v,500);assert.equal(r.c,250);assert.equal(r.done,true);assert.equal(home.coins,0);
  for(let i=0;i<200;i++)assert.equal(C.seaPay(life,home,T,'shrimp',true,0).c,50);assert.equal(home.coins,10000);
  C.SEA_KINDS.slice(1).forEach((k,i)=>{const p=C.SEA_KINDS[i];assert.ok(k[2]>=p[3]&&k[4]<p[4]&&k[6]>p[6])});assert.equal(C.SEA_KINDS.reduce((s,k)=>s+k[1],0),100);assert.equal(C.seaPick(0),'shrimp');assert.equal(C.seaPick(.9999),'gold')});
test('chasing the fish: easy ones forgive slow hands, doing nothing or always holding loses',()=>{
  const mk=n=>{let s=n;return()=>(s=s*16807%2147483647)/2147483647};
  /* 真人反应慢：看到的是 0.25 秒前的画面 */
  const play=(seed,kind,how,dt=1/60,lag=.25)=>{const r=mk(seed),s=C.seaStart(kind,r),past=[];while(!s.end){past.push({x:s.x,v:s.v,z:s.z});C.seaStep(s,dt,how(past[Math.max(0,past.length-1-Math.round(lag/dt))],s),r)}return s};
  const follow=p=>p.x+p.v*.3<p.z,win=(k,how,dt,lag)=>{let n=0;for(let i=1;i<=50;i++)if(play(i*7919,k,how,dt,lag).end==='hit')n++;return n*2};
  const rate=C.SEA_KINDS.map(k=>win(k[0],follow));console.log('win% at 0.25s reaction',rate.join(' '));
  assert.ok(rate[0]>=95&&rate[1]>=90);assert.ok(rate[4]>=30);assert.ok(win('fish',follow,1/30)>=85);assert.ok(win('fish',()=>false)<=35);assert.ok(win('fish',()=>true)<=35);assert.ok(win('lobster',()=>false)<=4)});
const A='a'.repeat(12),B='b'.repeat(12),Z='z'.repeat(12);
function server(){const sent=[],coins={};let fail=false;const ctx=vm.createContext({PMap:class extends Map{constructor(){super()}},rooms:new Map(),send(){},Buffer,crypto:require('node:crypto'),okBy:v=>/^[a-z0-9]{8,40}$/i.test(v),gameCoins:by=>coins[by]??null,giftPushSafe:async(to,x)=>{if(fail)throw new Error('x');sent.push([to,x.c,x.ln])}});
  vm.runInContext(srv.match(/\/\*FLOAN\*\/[\s\S]*?\/\*\/FLOAN\*\//)[0]+';globalThis.S={floanReq,FLOAN}',ctx);
  return{q:(by,m,now=T)=>ctx.S.floanReq({by,presence:{nick:by[0]}},m,now),sent,coins,book:ctx.S.FLOAN,setFail:v=>{fail=v}}}
test('friend loan: lender sets terms, borrower agrees, money moves once, force only after the deadline',async()=>{const s=server();
  for(const m of [{to:B,p:10},{to:A,p:0},{to:A,p:100001}])assert.equal((await s.q(B,{t:'flAsk',...m})).ok,false);
  assert.ok((await s.q(B,{t:'flAsk',to:A,p:1000})).ok);assert.equal((await s.q(B,{t:'flAsk',to:A,p:5})).err,'dup');
  const id=[...s.book.keys()][0],terms={t:'flOffer',id2:id,r:2,due:3};
  assert.equal((await s.q(B,terms)).ok,false);assert.equal((await s.q(Z,terms)).err,'gone');assert.equal((await s.q(A,{...terms,r:50})).err,'bad');assert.equal((await s.q(A,{...terms,due:2})).err,'bad');
  s.coins[A]=999;assert.equal((await s.q(A,terms)).err,'broke');s.coins[A]=5000;assert.equal((await s.q(A,terms)).c,1000);assert.equal((await s.q(A,terms)).ok,false);assert.equal(s.sent.length,0);
  assert.equal((await s.q(A,{t:'flTake',id2:id})).ok,false);
  s.setFail(true);assert.equal((await s.q(B,{t:'flTake',id2:id})).err,'storage');assert.equal(s.book.get(id).st,'offer');s.setFail(false);
  const two=await Promise.all([s.q(B,{t:'flTake',id2:id}),s.q(B,{t:'flTake',id2:id})]);assert.equal(two.filter(r=>r.ok).length,1);assert.deepEqual(s.sent,[[B,1000,1]]);
  assert.equal((await s.q(B,{t:'flList'},T+D+1)).list[0].owe,1040);assert.equal((await s.q(B,{t:'flList'},T+500*D)).list[0].owe,2000);
  assert.equal((await s.q(A,{t:'flForce',id2:id},T+3*D)).err,'early');assert.equal((await s.q(B,{t:'flForce',id2:id},T+4*D)).ok,false);assert.ok((await s.q(A,{t:'flForce',id2:id},T+3*D+1)).ok);assert.equal((await s.q(B,{t:'flList'})).list[0].force,true);
  /* 延期：借的人申请，借出的人点头，强制取消，期限往后挪 */
  assert.equal((await s.q(A,{t:'flExt',id2:id,d:3})).ok,false);assert.equal((await s.q(B,{t:'flExt',id2:id,d:99})).ok,false);assert.ok((await s.q(B,{t:'flExt',id2:id,d:3})).ok);assert.equal((await s.q(B,{t:'flExt',id2:id,d:1})).ok,false);assert.equal((await s.q(B,{t:'flExtRe',id2:id,ok:1})).ok,false);
  assert.ok((await s.q(A,{t:'flExtRe',id2:id,ok:0},T+4*D)).ok);assert.equal(s.book.get(id).due,3);assert.equal(s.book.get(id).force,1);await s.q(B,{t:'flExt',id2:id,d:3});assert.ok((await s.q(A,{t:'flExtRe',id2:id,ok:1},T+4*D)).ok);assert.equal(s.book.get(id).due,7);assert.ok(!s.book.get(id).force);assert.equal((await s.q(A,{t:'flForce',id2:id},T+7*D)).err,'early');
  s.setFail(true);assert.equal((await s.q(B,{t:'flPay',id2:id,c:9999})).err,'storage');assert.equal(s.book.get(id).paid,0);s.setFail(false);
  assert.equal((await s.q(B,{t:'flPay',id2:id,c:100})).c,100);assert.ok((await s.q(A,{t:'flKnock',id2:id})).ok);assert.equal((await s.q(A,{t:'flKnock',id2:id})).err,'wait');
  const r=await s.q(B,{t:'flPay',id2:id,c:9999});assert.equal(r.c,920);assert.equal(r.done,true);assert.equal(s.book.size,0);assert.deepEqual(s.sent.slice(1),[[A,100,2],[A,920,2]])});
test('friend loan: refused offers are refunded once, trust loans are never forced, forgiving closes it',async()=>{const s=server(),start=async due=>{await s.q(B,{t:'flAsk',to:A,p:10});const id=[...s.book.keys()][0];await s.q(A,{t:'flOffer',id2:id,r:0,due});return id};
  let id=await start(1);assert.ok((await s.q(B,{t:'flNo',id2:id})).ok);assert.equal((await s.q(A,{t:'flNo',id2:id})).ok,false);assert.deepEqual(s.sent,[[A,10,3]]);
  id=await start(0);await s.q(B,{t:'flTake',id2:id});assert.equal((await s.q(A,{t:'flForce',id2:id},T+999*D)).err,'early');assert.equal((await s.q(A,{t:'flNo',id2:id})).ok,false);
  assert.equal((await s.q(B,{t:'flDrop',id2:id})).ok,false);assert.ok((await s.q(A,{t:'flDrop',id2:id})).ok);assert.equal(s.book.size,0)});
test('the catch stays a mystery until it is landed',()=>{for(const s of [desk,phone]){const v=view(s),run=v.slice(v.indexOf('const down=()=>'),v.indexOf('up=()=>'));assert.ok(run.length>100);assert.doesNotMatch(run,/show\(kind\)|seaSprite\(kind\)|kind===/);assert.match(run,/seaSprite\('what'\)/)}});
