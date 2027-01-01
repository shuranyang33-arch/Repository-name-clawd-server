/* 2027-01-01 舒然：两只合成一只、春节红包、每天一件小事、壁纸 */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), srv = read('server.js'), mob = read('mobile.html'), desk = read('clawd2/index.html');
const clone = v => JSON.parse(JSON.stringify(v));
function world() {
  class PMap extends Map { constructor() { super(); } } const M = () => new PMap(), x = { PMap, Map, Set, Date, Object, Number, Math, JSON, process: { env: { HB_ALWAYS: '1' } }, crypto, console, rooms: new Map(), send() {}, gifts: [] };
  for (const k of ['SAVE', 'FLOAN', 'GAME_SESS', 'SHOP', 'SUBQ', 'SEA', 'GIFT', 'GAME_MAIL', 'PROP', 'SHOP_N', 'MAIL', 'SHOP_O', 'SHOP_E', 'BTL', 'BTL_P', 'LOTTO', 'REFM', 'REFK', 'PUSH_MINE']) x[k] = M();
  Object.assign(x, { saveClone: clone, saveCleanData: clone, saveRecord: b => x.SAVE.get(b) || null, saveBroadcast() {}, persistRecord: async () => {}, okBy: b => /^[a-z0-9]{8,40}$/.test(b), floanOf: b => [...x.FLOAN.values()].filter(v => v.a === b || v.b === b), giftPush: (to, g) => x.gifts.push([to, g]), giftPushSafe: async (to, g) => { x.gifts.push([to, g]); } });
  x.saveCoinsOf = b => x.SAVE.get(b)?.data.home.coins ?? null; x.saveAdjustCoins = (b, d) => { const r = x.SAVE.get(b); if (!r) return false; x.SAVE.set(b, { ...r, rev: r.rev + 1, data: { ...r.data, home: { ...r.data.home, coins: r.data.home.coins + d } } }); return true; };
  vm.createContext(x); vm.runInContext(srv.slice(srv.indexOf('/*HB*/'), srv.indexOf('/*/MERGE2*/')) + ';globalThis.T={HB,MOVED,hbReq,hbSweep,hbSplit,mergeDo,mergeUndo,mergeTwo,movedGet,movedTo}', x);
  const put = (b, data) => x.SAVE.set(b, { rev: 1, data: { home: {}, life: { market: { pos: {}, lev: [] } }, profile: {}, friends: {}, fond: {}, mom: [], hist: [], plaza: [], ...data } }); return { x, put, ...x.T, coins: b => x.SAVE.get(b).data.home.coins };
}
const P = 'phone0000', D = 'desktop00', F = 'friend000';
function two(w) {
  w.put(P, { born: 'phone', home: { coins: 1000, giftXmas2026: 1, inv: { s1: 2 } }, life: { market: { pos: { xq: { n: 3, c: 90 } }, lev: [] } }, profile: { pname: '小绿', look: { c: '#1' }, aff: 5 }, friends: { [F]: { name: '江月' } }, fond: { ['u:' + F]: { n: 7 } }, mom: [{ t: '手机的事', at: 2 }] });
  w.put(D, { home: { coins: 2000, giftXmas2026: 1, inv: { s1: 1 } }, life: { market: { pos: { xq: { n: 2, c: 50 } }, lev: [] } }, profile: { pname: '大橘', look: { c: '#2' }, aff: 9 }, mom: [{ t: '电脑的事', at: 1 }] });
  w.put(F, { home: { coins: 1 }, friends: { [P]: { name: '然' } }, fond: { ['u:' + P]: { n: 4 } } });
}
test('合并：东西相加，开局 666 只算一份，没选的变小人偶，朋友那边换编号', async () => {
  const w = world(); two(w); w.x.SHOP.set('a', { by: P }); assert.equal((await w.mergeDo(P, D, 'phone')).ok, true); const d = w.x.SAVE.get(D).data;
  assert.equal(d.home.coins, 1000 - 666 + 2000); assert.equal(d.home.inv.s1, 3); assert.equal(d.life.market.pos.xq.n, 5); assert.equal(d.life.market.pos.xq.c, 140); assert.equal(d.profile.pname, '小绿'); assert.equal(d.profile.aff, 9); assert.equal(Object.values(d.profile.dolls)[0].n, '大橘'); assert.equal(d.mom.length, 2); assert.ok(d.friends[F]);
  const f = w.x.SAVE.get(F).data; assert.ok(f.friends[D] && !f.friends[P]); assert.equal(f.fond['u:' + D].n, 4); assert.equal(w.x.SHOP.get('a').by, D); assert.equal(w.movedGet(F, [P]).l[0][1], D); assert.equal((await w.mergeDo(P, D, 'pc')).err, 'moved', '不能合第二次');
});
test('分开：来回合并变不出贝壳和股票，花掉的要扣，超过 7 天不行，别人不能替我分', async () => {
  const w = world(); two(w); await w.mergeDo(P, D, 'pc'); const r = w.x.SAVE.get(D), t = clone(r.data); t.home.coins -= 2100; t.life.market.pos.xq.n = 1; t.home.inv.s1 = 1; w.x.SAVE.set(D, { ...r, data: t });
  assert.equal((await w.mergeUndo(F, P)).ok, false); assert.equal((await w.mergeUndo(D, P, Date.now() + 8 * 864e5)).err, 'old'); assert.equal((await w.mergeUndo(D, P)).ok, true);
  assert.equal(w.coins(P) + w.coins(D), 3000 - 2100); const n = b => w.x.SAVE.get(b).data.life.market.pos.xq.n, i = b => w.x.SAVE.get(b).data.home.inv.s1; assert.equal(n(P) + n(D), 1); assert.equal(i(P) + i(D), 1); assert.ok(w.x.SAVE.get(F).data.friends[P]); assert.equal(w.movedTo(P), null);
});
test('有没还清的借条、没玩完的一局，先不合，两边都不动', async () => { const w = world(); two(w); w.x.FLOAN.set('x', { a: F, b: P }); assert.equal((await w.mergeDo(P, D, 'pc')).err, 'loan'); w.x.FLOAN.clear(); w.x.GAME_SESS.set('g', { by: P }); assert.equal((await w.mergeDo(P, D, 'pc')).err, 'game'); assert.equal(w.coins(D), 2000); });
test('红包：发的时候先扣，一人一份，领光为止，没领完的退回，总数一个不多一个不少', async () => {
  const w = world(), A = 'sender000', who = ['aaaaaaaa1', 'aaaaaaaa2', 'aaaaaaaa3']; for (const b of [A, ...who]) w.put(b, { home: { coins: 100 } }); const c = by => ({ by, presence: { nick: by.slice(-3) } });
  assert.equal((await w.hbReq(c(A), { t: 'hbNew', c: 500, n: 2 })).err, 'broke'); const r = await w.hbReq(c(A), { t: 'hbNew', c: 90, n: 2 }); assert.equal(w.coins(A), 10);
  await w.hbReq(c(who[0]), { t: 'hbGet', hb: r.hb }); await w.hbReq(c(who[0]), { t: 'hbGet', hb: r.hb }); const mid = w.coins(who[0]); w.hbSweep(Date.now() + 4 * 864e5); assert.equal(mid + w.coins(A), 200); assert.equal((await w.hbReq(c(who[1]), { t: 'hbGet', hb: r.hb })).err, 'old');
  const q = await w.hbReq(c(A), { t: 'hbNew', c: 10, n: 2 }); await w.hbReq(c(who[1]), { t: 'hbGet', hb: q.hb }); await w.hbReq(c(who[2]), { t: 'hbGet', hb: q.hb }); assert.equal((await w.hbReq(c(who[0]), { t: 'hbGet', hb: q.hb })).empty, 1); assert.equal([A, ...who].reduce((s, b) => s + w.coins(b), 0), 400);
  for (let i = 0; i < 200; i++) { const l = w.hbSplit(88, 7); assert.equal(l.reduce((a, b) => a + b, 0), 88); assert.ok(l.every(v => v >= 1)); }
});
test('手机和电脑都认得合并；每天的小包一天一次；壁纸按手机屏幕比例', () => { assert.match(mob, /function movedFix/); assert.match(desk, /function movedFix/); assert.match(mob, /d\.home\.dly===dlyDay\(\)/); assert.match(mob, /W=390,H=844,Z=3/); assert.match(srv, /ws\.close\(4003, 'moved'\)/); });
