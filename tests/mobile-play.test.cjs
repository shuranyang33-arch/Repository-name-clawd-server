/* 2027-01-01 舒然：手机也能玩桌面玩法、串门互相看得见、切后台挂机并收到提醒 */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), mob = read('mobile.html'), desk = read('clawd2/index.html'), srv = read('server.js');
const play = mob.slice(mob.indexOf('/*PLAY-M*/'), mob.indexOf('/*/PLAY-M*/')), hang = srv.slice(srv.indexOf('/*HANG*/'), srv.indexOf('/*/HANG*/'));
test('桌面玩法手机上都有，每天最多 30 个贝壳', () => {
  for (const k of ['bubble', 'hide', 'fish', 'snow', 'volley', 'tower', 'fight']) assert.match(play, new RegExp('\\n  ' + k + '\\(c\\)\\{'));
  assert.match(play, /30-s\.got/); assert.doesNotMatch(mob, /flyGo|FLY_M|flyOpen|\['fly',/);
});
test('打雪仗和电脑版用同一套消息，电脑也能约手机上的好友', () => {
  assert.match(play, /fr:'snow',s,id/); assert.match(desk, /allPeers\.filter\(p=>p\.presence\?\.mob\)/);
  assert.match(desk, /p\.presence\.hv===me/);
});
function room() {
  const sent = [], pushed = []; const recs = { aaaaaaaa: { data: { friends: { bbbbbbbb: {} } } } }, rooms = new Map();
  const x = { rooms, Map, Date, setTimeout, console, saveRecord: b => recs[b], readTok: t => t && { b: t }, PUSH_MINE: new Map([['aaaaaaaa', 'aaaaaaaa']]), pushRate: new Map(), gameName: () => '', webPush: async () => 201, toRoom: (r, o) => sent.push(o), info: c => ({ peer: c.peer, by: c.by, presence: c.presence }), beachSyncStop() {}, mailFor: () => [], MAIL: new Map() };
  vm.createContext(x); vm.runInContext(hang + ';globalThis.T={hangSet,hangKeep,hangBack,hangHold,hangTell,hangKind,hangExpire,setPush:f=>{hangPush=f}}', x); x.T.setPush((o, m) => pushed.push(m));
  const a = { room: 'r', by: 'aaaaaaaa', mob: true, peer: 'pa', presence: {}, ws: { readyState: 1 } }, b = { room: 'r', by: 'bbbbbbbb', mob: false, peer: 'pb', presence: { nick: '江月' }, ws: { readyState: 1 } }, s = { ...b, by: 'cccccccc', peer: 'pc' };
  rooms.set('r', new Set([a, b, s])); return { ...x.T, rooms, a, b, s, sent, pushed };
}
test('切后台断线后小钳还在，朋友一戳就发手机提醒，同一件事不连着响', () => {
  const r = room(); assert.equal(r.hangTell(r.b, r.a.by, 'poke'), false, '手机开着不发');
  r.hangSet(r.a, { on: 1, lang: 'zh', st: '挂机中' }); assert.equal(r.hangKeep(r.a), true); assert.ok(r.rooms.get('r').has(r.a));
  assert.equal(r.hangTell(r.b, r.a.by, 'poke'), true); assert.equal(r.hangTell(r.b, r.a.by, 'poke'), false); assert.equal(r.pushed[0].body, '江月 戳了戳你的小钳');
  assert.equal(r.hangTell(r.s, r.a.by, 'poke'), false, '不是好友不提醒'); assert.equal(r.hangTell(r.s, r.a.by, 'req'), true);
});
test('回来时旧的那只让位，攒下的纸条补给新连接；没开挂机照旧离开', () => {
  const r = room(); assert.equal(r.hangKeep(r.a), false); r.hangSet(r.a, { on: 1 }); r.hangKeep(r.a);
  r.hangHold(r.a, { topic: 'note', data: { t: '在吗', to: 'pa' }, by: r.b.by }); r.hangHold(r.a, { topic: 'poke', data: { fr: 'snow', s: 'ask' } });
  const n = { ...r.a, ghost: 0, afk: 0, peer: 'pn' }; const q = r.hangBack(n); assert.equal(q.length, 1); assert.equal(q[0].data.t, '在吗'); assert.ok(!r.rooms.get('r').has(r.a));
});
test('挂满 8 小时自己离开', () => { const r = room(); r.hangSet(r.a, { on: 1 }); r.hangKeep(r.a); assert.equal(r.hangExpire(r.a, Date.now() + 3600000), false); assert.equal(r.hangExpire(r.a, Date.now() + 9 * 3600000), true); assert.ok(!r.rooms.get('r').has(r.a)); });
