const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const code = /let GANG=null,gangT=0;[\s\S]*?(?=\nfunction toggleAIV\(\))/.exec(src)[0];
const mk = (o = {}) => new Function('o', `let OUT=o.OUT||null,MATCH=o.MATCH||null,VISIT=o.VISIT||null,PLAY=null,myPeer='me',said=[],yard=0;
  const RESIDENTS=Array.from({length:10},(_,i)=>({id:'r'+i})),villName=i=>'居民'+i,villPeerOf=i=>({by:'v:r'+i,peer:'v:r'+i,ri:i,isVillager:true}),L3=x=>x,say=t=>said.push(t),wake=()=>{},sfx=()=>{},refreshYard=()=>{yard++},playStart=()=>{},setTimeout=()=>1,clearTimeout=()=>{};
  ${code}
  return{gangCome,gangGo,gangPeers,said,set:q=>{if('OUT'in q)OUT=q.OUT;if('MATCH'in q)MATCH=q.MATCH}}`)(o);

test('一次来 3 只不重复的居民，说清楚是 AI 角色', () => { const g = mk(); assert.ok(g.gangCome(false)); const p = g.gangPeers(); assert.equal(new Set(p.map(x => x.by)).size, 3); assert.ok(p.every(x => x.isVillager)); assert.match(g.said[0], /AI 角色/); });
test('不会和正在做客的居民重复', () => { for (let k = 0; k < 40; k++) { const g = mk({ VISIT: { i: 4 } }); g.gangCome(false); assert.ok(!g.gangPeers().some(x => x.ri === 4)); } });
test('小钳出门、真朋友来了就让位', () => { const g = mk(); g.gangCome(false); g.set({ OUT: {} }); assert.equal(g.gangPeers().length, 0); g.set({ OUT: null, MATCH: { host: 'me', members: [1, 2] } }); assert.equal(g.gangPeers().length, 0); });
test('可以只送走一只，也可以全送走', () => { const g = mk(); g.gangCome(false); g.gangGo(g.gangPeers()[0].ri); assert.equal(g.gangPeers().length, 2); g.gangGo(); assert.equal(g.gangPeers().length, 0); });
test('居民不会被当成真人好友邀请联机雪仗', () => assert.match(src, /duelHere=\(\)=>duelUniq\(friends\.filter\(p=>!p\.isVillager\)\)/));
