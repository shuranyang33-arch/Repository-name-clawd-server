// 手机搬电脑的功能，第二批：串门、跳舞、飞行、作者榜、二创、村民瓶子
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mob = rd('mobile.html'), desk = rd('clawd2/index.html'), server = rd('server.js');
test('串门：互相是好友、主人在线才进得去，赶海的人不会被并进别人家', () => {
  const f = server.slice(server.indexOf("m.t === 'homeVisit'"), server.indexOf("m.t === 'focusGet'"));
  assert.match(f, /Object\.hasOwn\(mine2, host\) && d\.friends && Object\.hasOwn\(d\.friends, by\)/); assert.match(f, /!on\.length\) return no\('off'\)/);
  const seg = server.slice(server.indexOf('/*BEACH_SYNC*/'), server.indexOf('/*/BEACH_SYNC*/')), ctx = vm.createContext({ console, setTimeout: () => 1, clearTimeout: () => {}, send: () => {}, gameName: c => c.by });
  vm.runInContext(seg + '\nglobalThis.a={homeVisit,beachSyncBegin,beachSyncMove,beachSyncStop,BEACH_SYNC};', ctx); const a = ctx.a, c = by => ({ by, peer: by, ws: {}, presence: {} }), A = c('alice001'), B = c('bob00002'), C = c('carol003');
  a.homeVisit(A, 'bob00002', { by: 'bob00002' }); const r = a.homeVisit(B, 'bob00002', { by: 'bob00002' }); assert.equal(r.peers.length, 2); assert.equal(r.items.length, 0); assert.ok(a.beachSyncMove(A, { x: 90, y: 20 }).ok);
  const s = a.beachSyncBegin(C, { unlimited: 1 }); assert.equal(s.peers.length, 1); assert.ok(s.items.length > 0); a.beachSyncStop(A); a.beachSyncStop(B); assert.equal(a.BEACH_SYNC.has('h:bob00002'), false);
});
test('村民的话和电脑同一份，并写明不是真人', () => { const g = (s, k) => { const i = s.indexOf(k) + k.length; return s.slice(i, i + 400); }; assert.equal(g(mob, 'const RB_M='), g(desk, 'const RB_CANNED=')); assert.match(mob, /沙滩居民写的，不是真人/); });
test('串门不给贝壳，也不算赶海', () => { assert.match(mob, /if\(o\.home\)\{avPause=Date\.now\(\)\+600000;seaClose\(\)/); assert.match(mob, /const bch=BM&&!BM\.home\?1:0/); });
