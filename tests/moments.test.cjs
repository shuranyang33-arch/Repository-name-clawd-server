const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const core = html.slice(html.indexOf('/*MOMENTS*/'), html.indexOf('/*/MOMENTS*/'));
const ctx = {};
vm.createContext(ctx);
vm.runInContext(core, ctx);
const { pubMoments, peerMoments } = ctx;

const mom = (t, k, at = 1000) => ({ t, at, ...(k ? { k } : {}) });

test('friends get the latest 10 moments, newest first', () => {
  const list = Array.from({ length: 25 }, (_, i) => mom('动态' + i, null, 1000 - i));
  const out = pubMoments(list, false);
  assert.equal(out.length, 10);
  assert.equal(out[0].t, '动态0');
  assert.equal(out[9].t, '动态9');
});

test('trade moments (allowance/stocks) stay private unless owner opts in', () => {
  const list = [mom('👛 收到零花钱 🐚100000', 'trade'), mom('去赶海啦'), mom('用零花钱请朋友吃了冰淇淋 🐚640', 'trade'), mom('沙堡扩建了 🏰')];
  assert.deepEqual([...pubMoments(list, false).map(m => m.t)], ['去赶海啦', '沙堡扩建了 🏰']);
  assert.equal(pubMoments(list, true).length, 4);
  // private cap counts after filtering: 10 public ones still shown behind trade entries
  const mixed = [...Array.from({ length: 5 }, (_, i) => mom('交易' + i, 'trade')),
    ...Array.from({ length: 12 }, (_, i) => mom('公开' + i))];
  assert.equal(pubMoments(mixed, false).length, 10);
});

test('published moments are slim {t, at} capped at 80 chars, junk dropped', () => {
  const out = pubMoments([mom('x'.repeat(200), 'trade', 'bad'), null, { t: 42 }, { at: 5 }, mom('好')], true);
  assert.equal(out.length, 2);
  assert.equal(out[0].t.length, 80);
  assert.equal(out[0].at, 0);
  assert.deepEqual([...Object.keys(out[1])].sort(), ['at', 't']); // no k leaks to friends
  assert.equal(pubMoments(null, false).length, 0);
  assert.equal(pubMoments('nope', false).length, 0);
});

test('reading a friend: new dys array, capped at 10, trade entries dropped', () => {
  const dys = [...Array.from({ length: 15 }, (_, i) => mom('动态' + i)), mom('秘密交易', 'trade')];
  const out = peerMoments({ dys, dy: '动态0' });
  assert.equal(out.length, 10);
  assert.ok(!out.some(m => m.t === '秘密交易'));
});

test('reading a friend: old client with only dy still shows one moment', () => {
  assert.equal(JSON.stringify(peerMoments({ dy: '刚去沙滩玩啦' })), JSON.stringify([{ t: '刚去沙滩玩啦', at: 0 }]));
  assert.equal(peerMoments({}).length, 0);
  assert.equal(peerMoments(null).length, 0);
  assert.equal(JSON.stringify(peerMoments({ dys: 'junk', dy: '旧格式' })), JSON.stringify([{ t: '旧格式', at: 0 }]));
});

test('broadcast keeps dy for old clients and adds dys for new ones', () => {
  assert.match(html, /const dys=pubMoments\(MOM,PLPUB\);return\{dy:dys\[0\]\?\.t\|\|'',dys\}/);
  assert.match(html, /peerMoments\(p\.presence\)/); // friend card reads the list
  assert.match(html, /最近 10 条动态/); // owner-facing note updated
});

test('friend-card moments fold away by default, expandable, state kept across rebuilds', () => {
  assert.match(html, /const dyOpen=new Set\(\)/); // empty = every friend's updates start folded
  assert.match(html, /el\('details','dyfold'\);det\.open=dyOpen\.has\(k\)/);
  assert.match(html, /det\.ontoggle=\(\)=>\{if\(det\.open\)dyOpen\.add\(k\);else dyOpen\.delete\(k\)\}/);
  assert.match(html, /📣 TA 的动态 · '\+dys\.length\+' 条/); // folded title still shows the count
  assert.match(html, /\.rel \.dyfold>summary\{cursor:pointer/);
  // folding touches only the moments list: friend rows and visiting stay as they were
  assert.match(html, /B\(L3\('🏠 去 TA 家','🏠 Visit','🏠 Besuchen'\),\(\)=>matchVisit\(p\)\)/);
  assert.match(html, /top\.onclick=\(\)=>\{relOpen=relOpen===k\?null:k;buildRel\(\)/);
});

test('mobile page reads dys with dy fallback; server caps the broadcast list', () => {
  const mobile = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
  assert.match(mobile, /function peerMoments\(pr\)/);
  assert.match(mobile, /pr\.dys/);
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(server, /c\.presence\.dys = c\.presence\.dys\.filter/);
  assert.match(server, /\.slice\(0, 10\)/);
});
