const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const server = rd('server.js'), shim = rd('app/shim.js'), html = rd('clawd2/index.html');
const fn = s => /function lookHash\(t\) \{[^\n]*\}(?= \/\/|\n)/.exec(s)[0];
test('造型指纹：服务器和客户端是同一个算法', () => {
  const a = eval('(' + fn(server) + ')'), b = eval('(' + fn(shim) + ')');
  for (const t of ['', '{"c":"#fff"}', '\u4000\u4001'.repeat(5000)]) assert.equal(a(t), b(t));
  assert.notEqual(a('ab'), a('ba'));
});
test('只有服务器说支持才省；对不上会重发整张', () => {
  assert.match(shim, /srvSlim = m\.ls === 1; sentLook = '';/); assert.match(shim, /m\.t === 'needLook'/); assert.match(server, /t: 'needLook'/);
});
test('商店：带上已有的指纹，没变的从本机补图', () => {
  assert.match(html, /t:'shopList',canvas2:1,have,max:150000\}/); assert.match(html, /if\(x\?\.same\|\|x\?\.later\)/); assert.match(server, /have\[x\.id\] === x\.hv/);
});
test('卡片里的小贝壳、小锁不会被撑成作品那么大', () => assert.match(html, /button\.card svg\.px,[^{]*\{width:1\.2em;height:1\.2em/));
test('商店分小包：没下完不做清理，断了接着下', () => {
  assert.match(server, /x\.later = 1; more\+\+/);
  assert.match(html, /if\(!more\)shopHealOwn\(\)/); assert.match(html, /if\(!more&&typeof shopPruneFalseOwned/);
  assert.match(html, /if\(x\.later\)x\.hv=''/);
});
test('多帧家具：再大也动，不再有上限', () => { assert.match(html, /artCanMove=u=>cxFr\(u\)\.length>1;/); assert.match(html, /function artFrames\(u\)/); });

test('分包下载：客户端筛掉的作品也记「收过」，不会每包重发、把后面的挤没', async () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
  const i = s.indexOf('async function shopSync(){'), j = s.indexOf("setInterval(()=>{shopSync();giftGet()", i);
  const all = Array.from({ length: 12 }, (_, k) => ({ id: 'w' + k, n: 'n' + k, k: 'i', u: k < 4 ? 'BAD' + k : 'ok' + k, hv: 'h' + k }));
  let calls = 0;
  const room = { _request: async m => { calls++; let used = 0, more = 0; const l = all.map(x => { const o = { ...x }; if (m.have[x.id] === x.hv) { delete o.u; o.same = 1; } else if (used >= 2) { delete o.u; o.later = 1; more++; } else used++; return o; }); return { ok: true, l, more }; } };
  const f = new Function('room', `let SHOP=[],ITEMS=[],PACKS=[],OWN=new Set(),HM={coins:0},tab='',mode='',wsLook=null;const btlOK=()=>true,okShop=x=>x&&typeof x.u==='string'&&!x.u.startsWith('BAD'),cleanName=x=>x||'',T=x=>x,validSize=x=>x,UOK={test:()=>true},shopDedup=l=>l,store={set(){}},shopHealOwn=()=>{};${s.slice(i, j)};return{shopSync,get SHOP(){return SHOP}}`);
  const o = f(room); await o.shopSync();
  assert.equal(o.SHOP.length, 8); assert.equal(calls, 6);
  await o.shopSync(); assert.equal(calls, 7); assert.equal(o.SHOP.length, 8);
});
