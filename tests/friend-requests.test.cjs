const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const d=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8'),block=d.slice(d.indexOf('/*FREQ*/'),d.indexOf('/*/FREQ*/'));
const run=(disk,peers=[])=>{const sent=[],ctx={Date,Object,JSON,Array,Math,console,setTimeout:()=>0,T:x=>x,L3:a=>a,store:{get:(k,v)=>k in disk?JSON.parse(JSON.stringify(disk[k])):v,set:(k,v)=>{disk[k]=JSON.parse(JSON.stringify(v))}},
  frWait:{},FRIENDS:{},BLOCK:{},allFriends:peers,myNum:'12345678',room:{emit:(t,m)=>{sent.push(m);return Promise.resolve()}},$:()=>null,tab:'solo',mode:'pet',navLabel(){},noticePaint(){},buildRel(){},
  lookOf:()=>({c:'#d97757'}),pNum:()=>'87654321',petName:()=>'小钳',rawName:p=>p.name,nameOf:p=>p.name,saveFriends(){},refreshYard(){},hop(){},heart(){},say(){},sendProfileToFriend(){}};
  ctx.befriend=p=>{ctx.FRIENDS[p.by]={name:p.name}};vm.createContext(ctx);vm.runInContext(block+';globalThis.X={frGot,frAnswer,frFlush,frMark,frList,get FRSENT(){return FRSENT},get FROKQ(){return FROKQ},get FRNO(){return FRNO}}',ctx);return{ctx,sent,X:ctx.X,disk}};
const P=(by,name=by)=>({by,name,peer:'p-'+by,presence:{}});
test('an unanswered friend request survives a restart and can still be accepted while the sender is offline',()=>{
  const disk={};run(disk).X.frGot(P('a','阿一'));const r=run(disk);assert.equal(r.X.frList().length,1);
  r.X.frAnswer('a',true);assert.equal(r.ctx.FRIENDS.a.name,'阿一');assert.equal(r.X.frList().length,0);assert.equal(r.sent.length,0);
  const r2=run(disk);r2.ctx.FRIENDS.a={name:'阿一'};r2.X.frFlush(P('a'));assert.deepEqual(r2.sent.map(m=>m.fr),['ok']);r2.X.frFlush(P('a'));assert.equal(r2.sent.length,1);
});
test('a pending request is repeated at most three times, twelve hours apart, never to friends or blocked people',()=>{
  const r=run({}),p=P('b');r.X.frMark(p);r.X.frFlush(p);assert.equal(r.sent.length,0);
  for(let i=0;i<6;i++){r.X.FRSENT.b.t-=13*3600e3;r.X.frFlush(p);r.X.frFlush(p)}assert.equal(r.sent.length,3);assert.ok(r.sent.every(m=>m.again===1));
  const q=run({}),c=P('c');q.X.frMark(c);q.X.FRSENT.c.t-=13*3600e3;q.ctx.BLOCK.c=1;q.X.frFlush(c);assert.equal(q.sent.length,0);
});
test('declining tells the sender and automatic repeats stay quiet afterwards',()=>{
  const p=P('e'),r=run({},[p]);r.X.frGot(p);r.X.frAnswer('e',false);assert.deepEqual(r.sent.map(m=>m.fr),['no']);assert.ok(r.X.FRNO.e);assert.equal(r.X.frList().length,0);
  assert.match(d,/if\(m\.data\.again&&FRNO\[p\.by\]\)/);assert.match(d,/const fresh=frGot\(p\)/);
});
