const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const rd=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),srv=rd('server.js'),mob=rd('mobile.html');
const cut=(a,b)=>srv.slice(srv.indexOf(a),srv.indexOf(b));
class PMap extends Map{constructor(){super()}}
const day=()=>vm.runInNewContext(cut('/*DAYSTAT*/','/*/DAYSTAT*/')+';({DAYSTAT,dayKey,daySeen,dayUse,saveUsage,loanOweOf,stockWorth})',{PMap,Date,Math,JSON});
test('daily totals: each person once a day, features counted, nobody named, 90 days kept',()=>{
  const D=day(),now=new Date(2026,11,30,15).getTime();
  D.daySeen(0,now);D.daySeen(now-36e5,now);D.daySeen(now-864e5,now);D.dayUse({trade:2,feed:0,sea:-3},now);D.dayUse({trade:999},now);
  assert.deepEqual(JSON.parse(JSON.stringify(D.DAYSTAT.get('2026-12-30'))),{a:2,f:{trade:52}});
  for(let i=1;i<=120;i++)D.daySeen(0,now+i*864e5);assert.equal(D.DAYSTAT.size,90);
});
test('usage comes from save changes; bankruptcy wipe is not a trade',()=>{
  const {saveUsage}=day(),p={home:{coins:100,fd:{d:'A',n:2},slots:[null]},life:{market:{pos:{xq:{n:5}},lev:[]}},hist:[]},c=()=>JSON.parse(JSON.stringify(p));
  let n=c();n.home.coins=90;n.life.market.pos.xq.n=6;n.home.fd.n=3;n.home.slots=['rug'];n.hist=[{role:'user',at:1},{role:'assistant',at:2}];n.life.seaN=1;
  const u=saveUsage(p,n);assert.deepEqual([u.trade,u.feed,u.castle,u.chat,u.sea,u.pomo,u.loan],[1,1,1,1,1,0,0]);
  n=c();n.life.market.pos.xq.n=0;assert.equal(saveUsage(p,n).trade|0,0);
  assert.ok(Object.values(saveUsage(p,c())).every(x=>!x));assert.doesNotThrow(()=>saveUsage({},{}));
});
test('loan shown to admin equals the loan shown in the app',()=>{
  const D=day(),A=vm.runInNewContext(mob.match(/const AID_BELOW=[^\n]*/)[0]+'\n'+mob.match(/const loanTotal=[^\n]*/)[0]+'\n'+mob.match(/const loanOwe=[^\n]*/)[0]+'\n;loanOwe',{Math});
  const t0=1e12;for(const h of [0,5,30,80,900])for(const paid of [0,300]){const l={p:1500,t:t0,paid};assert.equal(D.loanOweOf({bank:{loan:l}},t0+h*36e5),A(l,t0+h*36e5))}
  assert.equal(D.loanOweOf(null),0);assert.equal(D.stockWorth({pos:{a:{n:3}},lev:[{id:'a',side:'long',n:2,debt:15,margin:5}]},()=>10),35);
});
test('developer gift: labelled, limited, never sent twice, refused when unsure who',async()=>{
  const sent=[];let fail=false;const ids=new Map([['abcdef111111',1],['abcdef222222',1],['zzzzzz111111',1]]);
  const G=vm.runInNewContext(cut('const ADM_GRANT','const grantRows')+';({adminGrant,ADM_GRANT})',{PMap,FIRST:ids,AUTH:new Map(),LASTSEEN:new Map(),SAVE:new Map(),shortId:b=>b.slice(0,6),okBy:v=>/^[a-z0-9]{8,40}$/i.test(v),console:{log(){}},Map,Set,Number,String,Date,
    giftPushSafe:async(to,x)=>{if(fail)throw new Error('db');sent.push([to,x.f,x.c])}});
  const go=(who,c,rid='rid-00000001')=>G.adminGrant({who,c,rid});
  for(const c of [0,-5,1.5,1000001,'x'])assert.equal((await go('zzzzzz',c)).ok,undefined);
  assert.match((await go('abcdef',10)).err,/分不清/);assert.match((await go('nobody',10)).err,/找不到/);
  fail=true;assert.match((await go('zzzzzz',10)).err,/没有送出去/);fail=false;
  assert.equal((await go('zzzzzz',10)).ok,true);assert.equal((await go('zzzzzz',10)).dup,1);
  assert.deepEqual(sent,[['zzzzzz111111','开发者',10]]);assert.equal(G.ADM_GRANT.size,1);
  assert.ok(srv.indexOf('timingSafeEqual(a, b)')<srv.indexOf("m.act === 'grant'")); // 先验密码
});
test('privacy page says what is counted',()=>{const p=rd('privacy.html');for(const s of ['每天的总数','Daily totals','Tagessummen','云存档：','Cloud save:','Cloud-Spielstand:'])assert.ok(p.includes(s),s);assert.ok(!p.includes('不做统计追踪')&&!p.includes('no analytics'))});
test('logs: secrets masked, blocked AI talks never shown, capped at 200',()=>{
  const con={log(){},warn(){},error(){}},x=vm.runInNewContext(cut('/*OPS*/','/*/OPS*/')+';({LOGS,OPS,opsMsg})',{process:{env:{ADMIN_KEY:'geheim123',AI_KEY:'sk-xyz987'}},console:con,Date,JSON,String,Object,Error});
  con.log('key geheim123 sk-xyz987 Bearer abc.def');con.log('AI 提问被拦：','abc123');con.log('存数据库失败，稍后重试：','x');
  assert.equal(x.LOGS.length,2);assert.equal(x.LOGS[0].s,'key *** *** Bearer ***');assert.equal(x.LOGS[1].l,'error');
  for(let i=0;i<300;i++)con.log('n'+i);assert.equal(x.LOGS.length,200);
  x.opsMsg('saveGet');x.opsMsg('__proto__');x.opsMsg({});assert.equal(x.OPS.types.saveGet,1);assert.equal(x.OPS.msgs,3);
});
test('peek gives counts, never chat text or moments',()=>{const p=srv.slice(srv.indexOf('function adminPeek'),srv.indexOf('const seaRow'));assert.match(p,/chat: n\(d\.hist\)/);assert.doesNotMatch(p,/data: d\b|hist: d\.hist|mom: d\.mom|push: PUSH_MINE\.get/);assert.match(srv,/=== '开发者'\) m\.data\.nick = ''/)});
