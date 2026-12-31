const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
test('desktop tabs: DM is private chat, rel tab is merged friends',()=>{
  assert.ok(desk.includes('id="cDM">💌 私聊</button>'));
  assert.ok(desk.includes('id="tRel">♥ 好友</button>'));
  assert.ok(desk.includes('"好友 ♥":"Friends ♥"')&&desk.includes('"好友 ♥":"Freunde ♥"'));
});
test('friends block first in rel page, quick actions always visible',()=>{
  assert.ok(desk.includes('#rel>.blk[data-blk="pals"]{order:-1}'));
  assert.ok(desk.includes("el('div','ra quick')"));
  assert.ok(desk.includes("QB(T('💌 私聊'),()=>dmOpen(by))"));
  assert.ok(desk.includes('poke(p)'));
  assert.ok(desk.includes('matchVisit(p)'));
});
test('visit button not hidden behind homeReady/homeRoom',()=>{
  assert.ok(!desk.includes("p.presence?.homeRoom===1&&p.presence?.vis!==false)B(L3('去 TA 家'"));
  assert.ok(desk.includes("if(MATCH?.host!==p.peer)B(L3('🏠 去 TA 家'"));
});
test('mobile friend list: one line each, actions in a sheet, romance only inside the sheet',()=>{
  const fr=mob.slice(mob.indexOf('function renderFr(){'),mob.indexOf('const mkMid='));
  assert.ok(!fr.slice(0,fr.indexOf('function frSheet(')).includes('romanceLine')&&fr.includes('romanceLine(f)')); // 2026-12-31 舒然：手机上只留好友
  assert.ok(fr.includes('chatOpen(by)')&&fr.includes("L3('去 TA 家'")&&fr.includes('knock(pc)'));
  assert.ok(mob.includes('pokeFriend(p.peer,p.by'));
});
test('offline friend card does not TDZ-crash the pals block',()=>{
  const i=desk.indexOf("list.forEach(({k,o,p})=>{const n=o.n|0");
  const seg=desk.slice(i,i+700);
  assert.ok(seg.indexOf("isV=k.startsWith('v:')")<seg.indexOf('const pn='),seg);
});
