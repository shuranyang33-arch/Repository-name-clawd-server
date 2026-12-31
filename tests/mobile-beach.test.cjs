// 手机赶海：和电脑同一片海滩（2026-12-31 舒然：手机上的角色也要会动、和电脑差不多）
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mob = rd('mobile.html'), desk = rd('clawd2/index.html'), server = rd('server.js');
const api = () => { const seg = server.slice(server.indexOf('/*BEACH_SYNC*/'), server.indexOf('/*/BEACH_SYNC*/'));
  const ctx = vm.createContext({ console, setTimeout: () => 1, clearTimeout: () => {}, send: () => {}, gameName: c => c.by });
  vm.runInContext(seg + '\nglobalThis.api={beachSyncBegin,beachSyncMove,beachSyncStop,BEACH_SYNC};', ctx); return ctx.api; };

test('同一个人的手机和电脑在海滩上是同一只，关掉一台另一台还在', () => {
  const a = api(), pc = { by: 'alice001', peer: 'p1', ws: {}, presence: {} }, ph = { by: 'alice001', peer: 'p2', mob: true, ws: {}, presence: {} };
  a.beachSyncBegin(pc, { unlimited: 1 }); const r = a.beachSyncBegin(ph, { unlimited: 1 });
  assert.equal(a.BEACH_SYNC.size, 1); assert.equal(r.peers.length, 1);
  const x0 = r.peers[0].x; a.beachSyncMove(ph, { x: x0 + 4, y: 20 }); const m = a.beachSyncMove(ph, { x: x0 + 8, y: 20 });
  assert.ok(m.peers[0].mm > 0 && m.peers[0].x !== x0); // 手机挪的是同一只，电脑知道是手机挪的
  a.beachSyncStop(ph); assert.equal(a.BEACH_SYNC.size, 1); a.beachSyncStop(pc); assert.equal(a.BEACH_SYNC.size, 0);
});
test('战利品只结算一次：电脑在赶海就由电脑结算，手机不加贝壳', () => {
  const f = mob.slice(mob.indexOf('async function seaHome()'), mob.indexOf('/* 首页的入口'));
  assert.ok(f.indexOf('if(o.desk)') < f.indexOf('svMutate')); assert.match(f, /if\(o\.desk\)\{[^\n]*return\}/);
  assert.match(desk, /k==='mbeach'\)\{if\(p\.by===myBy\(\)\)/); // 只听自己手机的
});
test('在手机上领养的存档到了电脑，缺的栏要补上，不然电脑广播状态会报错', () => {
  const f = desk.slice(desk.indexOf('function srvApply(d){'), desk.indexOf('function srvApply(d){') + 1500);
  assert.match(f, /for\(const k of \['fx','fxOn','deco'\]\)if\(!Array\.isArray\(HM\[k\]\)\)HM\[k\]=\[\]/);
});
