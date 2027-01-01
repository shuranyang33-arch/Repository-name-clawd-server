/* 2027-01-01 舒然：手机上线也会自动去朋友家，规矩和电脑一样 */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), srv = read('server.js'), mob = read('mobile.html');
test('主人开着自动聚会才能自己来；拉黑、请出去、关门、出门都不行', () => {
  const rooms = new Map(), MATCH_ROOMS = new Map(), x = { rooms, MATCH_ROOMS, matchSentOff: (c, by) => !!c.matchOut && c.matchOut.has(by) }; vm.createContext(x);
  vm.runInContext(srv.slice(srv.indexOf('const homeRoom = '), srv.indexOf('// 主人请出去的人：不再自动聚到一起')) + ';globalThis.T={homeOpen,homeShut}', x);
  const d = { by: 'host', presence: {}, matchAuto: true, matchAllowed: new Set(['me']), matchBlocked: new Set(), matchOut: new Set() }; rooms.set('r', new Set([d])); const can = () => x.T.homeOpen('r', 'host', 'me');
  assert.equal(can(), false, '没开门'); MATCH_ROOMS.set('p', { host: d }); assert.equal(can(), true);
  d.matchAuto = false; assert.equal(can(), false); d.matchAuto = true; d.presence.vis = false; assert.equal(can(), false); d.presence = { out: 'work' }; assert.equal(can(), false); d.presence = {};
  d.matchOut.add('me'); assert.equal(can(), false); assert.equal(x.T.homeShut('host', 'me'), true); d.matchOut.clear(); d.matchBlocked.add('me'); assert.equal(can(), false);
  const m = { by: 'ph', mob: true, presence: { av: 1 } }; rooms.get('r').add(m); const cm = () => x.T.homeOpen('r', 'ph', 'me'); assert.equal(cm(), true); m.afk = 1; assert.equal(cm(), false, '挂机的不打扰'); m.afk = 0; m.presence.hv = 'zz'; assert.equal(cm(), false);
});
test('只在停在首页、没碰屏幕时才走；叫回家后歇一会儿；能关掉；自动来的不弹窗', () => {
  assert.match(mob, /const avFree=\(\)=>avOn\(\).*tab==='home'.*!deskPeer\(\).*Date\.now\(\)>avPause&&Date\.now\(\)-avTouch>9000/); assert.match(mob, /avPause=Date\.now\(\)\+600000/); assert.match(mob, /L3\('自动串门'/); assert.match(mob, /if\(d\.auto\)\{toast\(/);
});
