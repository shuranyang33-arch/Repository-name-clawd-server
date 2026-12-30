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
test('switches stop only new rounds; notice is limited and expires',()=>{
  const C=vm.runInNewContext(cut('/*CTRL*/','/*/CTRL*/')+';({FLAGS,FLAG_GATE,isOff,ctrlState,noticeSet})',{PMap,Date,String,Number,Math});
  assert.deepEqual([...C.ctrlState().off],[]);C.FLAGS.set('lotto',1);assert.equal(C.isOff('lotto'),true);assert.deepEqual([...C.ctrlState().off],['lotto']);assert.equal(C.isOff('noalert'),false);
  for(const k of ['gameCash','gameStep','flPay','flTake','scratchClaim','savePut','giftGet','constructor'])assert.equal(Object.hasOwn(C.FLAG_GATE,k),false,k);
  assert.ok(C.noticeSet('',5));assert.ok(C.noticeSet('x'.repeat(121),5));assert.ok(C.noticeSet('好',999));assert.equal(C.noticeSet(' 今晚\n更新 ',1,1000),'');
  assert.equal(C.ctrlState(2000).notice.text,'今晚 更新');assert.equal(C.ctrlState(1000+36e5).notice,null);
});
test('rollback: daily copy, keeps chat and gift receipts, can be undone',()=>{
  const cast=[],R=vm.runInNewContext(srv.slice(srv.indexOf('const SAVE = '),srv.indexOf('/*FLOAN*/'))+';({SAVE,SAVE_DAY,saveCommit,saveRecord,saveChoices,saveRollback,dayKey})',{PMap,Date,JSON,Math,Number,Object,Array,String,Map,Set,ADMSTAT:new Map(),PERSIST:true,rooms:new Map([['r',new Set([{by:'u1234567',ws:{readyState:1}}])]]),send:(w,m)=>cast.push(m),console});
  const by='u1234567',d=(c,chat,gr)=>({fromDesktop:1,profile:{name:'A'},home:{coins:c,inv:{rug:c},giftReceipts:gr},life:{market:{pos:{xq:{n:c}}}},hist:[{role:'user',content:chat,at:1}],mom:[],friends:{},fond:{}});
  const put=(x,rev)=>R.saveCommit(by,x,'desktop',rev);assert.ok(put(d(100,'a',['r1']),0).ok);R.saveRecord(by).updatedAt=Date.now()-864e5;
  for(let i=1;i<=6;i++)assert.ok(put(d(i,'b',['r1','r2']),i).ok);
  assert.equal(R.SAVE_DAY.get(by).length,1);const c=R.saveChoices(by),day=c.find(x=>x.id.startsWith('d:'));assert.equal(day.data.home.coins,100);assert.equal('hist' in day.data,false);
  assert.equal(R.saveRollback(by,'d:nope').ok,false);assert.equal(R.saveRollback(by,day.id).ok,true);
  let n=R.saveRecord(by);assert.equal(n.rev,8);assert.equal(n.data.home.coins,100);assert.equal(n.data.home.inv.rug,100);assert.equal(n.data.hist[0].content,'b');assert.deepEqual([...n.data.home.giftReceipts],['r1','r2']);assert.equal(cast.at(-1).topic,'saveChanged');
  const u=R.saveChoices(by).find(x=>x.undo);assert.ok(R.saveRollback(by,u.id).ok);assert.equal(R.saveRecord(by).data.home.coins,6);
});
test('a synced client follows a rollback instead of merging the old coins back',()=>{
  const m=vm.runInNewContext(mob.slice(mob.indexOf('/*SAVEMERGE*/'),mob.indexOf('let blkOpen='))+';mergeSave',{Number,Math,JSON,Object,Array,Set,Map,String,Date});
  const s=(c,n)=>({home:{coins:c,inv:{rug:n}},life:{market:{pos:{xq:{n,c:n}}}},profile:{aff:1},hist:[],mom:[],plaza:[],friends:{},fond:{}}),now=s(6,6);
  const r=m(now,JSON.parse(JSON.stringify(now)),s(100,40),false);assert.equal(r.home.coins,100);assert.equal(r.home.inv.rug,40);assert.equal(r.life.market.pos.xq.n,40);
});
test('a big save with photos is accepted and the whole record stays small enough for the database',()=>{
  const R=vm.runInNewContext(srv.slice(srv.indexOf('const SAVE = '),srv.indexOf('/*DAYSTAT*/'))+';({SAVE,saveCommit,saveRecord,saveAdjustCoins,SAVE_ROW_MAX,SAVE_DAY})',{PMap,Date,JSON,Math,Number,Object,Array,String,Map,Set,ADMSTAT:new Map(),PERSIST:true,rooms:new Map(),send(){},console,dayUse(){},saveUsage(){return{}},dayKey:t=>String(Math.floor(t??Date.now()/1))});
  const img='data:image/png;base64,'+'A'.repeat(60000),by='u1234567',d=c=>({fromDesktop:1,profile:{name:'A',look:{x:'z'.repeat(50000)}},home:{coins:c},life:{},hist:[],mom:Array.from({length:11},(_,i)=>({t:'照片'+i,at:i,img})),friends:{},fond:{}});
  let rev=0;for(let i=1;i<=5;i++){const r=R.saveCommit(by,d(i),'desktop',rev);assert.equal(r.ok,true);rev=r.rev}
  const rec=R.saveRecord(by);assert.ok(JSON.stringify(rec.data).length>700000);assert.equal(rec.data.mom.filter(x=>x.img).length,11);
  assert.equal(rec.backups.length,3);assert.ok(rec.backups.every(b=>!('mom' in b.data)&&b.data.home.coins));assert.ok(JSON.stringify(rec).length<R.SAVE_ROW_MAX);
  rec.backups=[1,2,3].map(r=>({rev:r,updatedAt:r,device:'desktop',data:d(r)}));assert.equal(R.saveAdjustCoins(by,5,'x'),true);assert.ok(JSON.stringify(R.saveRecord(by)).length<R.SAVE_ROW_MAX); // 老的大备份顺手瘦身
  const big=d(1);big.mom=Array.from({length:30},()=>({t:'x',at:1,img}));assert.equal(R.saveCommit(by,big,'desktop',R.saveRecord(by).rev).err,'bad');
});
test('desktop notice sits on the search row until closed, never spoken over, search comes back',()=>{
  const d=rd('clawd2/index.html'),store={m:{},get(k,x){return k in this.m?this.m[k]:x},set(k,v){this.m[k]=v}},moms=[],mk=()=>({hidden:true,innerHTML:'',kids:[],classList:{toggle(){},remove(){}},append(...a){this.kids=a},setAttribute(){}}),bar=mk();let opened=0;
  const code=d.slice(d.indexOf('let NOTICE=null;'),d.indexOf('/*/NOTICE*/'));
  const N=vm.runInNewContext(code+';({ctrlApply,noticeNew,noticeRead})',{store,L3:a=>a,Date,Array,String,el:(t,c,x)=>({...mk(),textContent:x}),fit(){},moment:x=>moms.push(x),hop(){},sfx(){},lifeRefreshMarketUI(){},stBubSet(){},stNow:'',document:{getElementById:k=>k==='ntbar'?bar:mk(),body:{classList:{toggle(){}}}}});
  const n={id:'a',text:'今晚更新',until:Date.now()+1e6};N.ctrlApply({off:[],notice:n});N.ctrlApply({off:[],notice:n});
  assert.equal(moms.length,1);assert.equal(bar.hidden,false);assert.match(bar.kids[0].textContent,/今晚更新/);
  bar.kids[1].onclick();assert.equal(bar.hidden,true);assert.equal(N.noticeNew(),false);N.ctrlApply({off:[],notice:{...n}});assert.equal(bar.hidden,true);
  N.ctrlApply({off:[],notice:{...n,id:'b'}});assert.equal(bar.hidden,false);N.ctrlApply({off:[],notice:null});assert.equal(bar.hidden,true);
});
