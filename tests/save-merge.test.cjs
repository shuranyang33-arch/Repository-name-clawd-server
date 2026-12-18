const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8');
const mobile = fs.readFileSync(path.join(root, 'mobile.html'), 'utf8');
function load(html) {
  const code = html.slice(html.indexOf('/*SAVEMERGE*/'), html.indexOf('/*/SAVEMERGE*/'));
  const ctx = vm.createContext({ console });
  vm.runInContext(code + '\nglobalThis.api={mergeSave};', ctx);
  return ctx.api.mergeSave;
}
const mergeSave = load(page);
const base = () => ({ v: 1, profile: { pname: '小钳', pers: 'friendly', aff: 100 },
  home: { coins: 1000, pocket: 100, pocketLog: [{ k: 'in', a: 100, at: 1 }], inv: { h1: 2 }, unl: 5, slots: [] },
  life: { on: true, mem: [{ id: 'm1', t: '旧记忆', at: 1 }], reports: [],
    market: { pin: 'xq', pos: { kelp: { n: 10, c: 120 } }, lev: [{ id2: 'L1', id: 'kelp', side: 'long', n: 5, entry: 12, lev: 2, margin: 30, debt: 30, at: 1 }],
      newsCum: { win: 0, loss: 0 } } },
  hist: [{ role: 'user', content: 'hi', at: 1 }], mom: [{ t: '旧动态', at: 1 }], plaza: [], friends: {}, fond: {} });

test('merge: phone spends while desktop earns, both kept', () => {
  const b = base();
  const local = base(); local.home.coins = 1300; local.home.pocket = 80; // 桌面赚300、零花钱花20
  const server = base(); server.home.coins = 700; server.home.pocket = 200; // 手机花300、发零花钱100
  const m = mergeSave(b, local, server, false);
  assert.equal(m.home.coins, 1000); // 700 + (1300-1000)
  assert.equal(m.home.pocket, 180); // 200 + (80-100)
});

test('merge: lists union without duplicating shared entries', () => {
  const b = base();
  const local = base(); local.hist.push({ role: 'user', content: '电脑说的', at: 2 });
  local.mom.unshift({ t: '电脑动态', at: 2 });
  const server = base(); server.hist.push({ role: 'assistant', content: '手机回的', at: 3 });
  server.mom.unshift({ t: '手机动态', at: 3 });
  server.home.pocketLog.unshift({ k: 'in', a: 50, at: 3 });
  const m = mergeSave(b, local, server, false);
  assert.deepEqual([...m.hist.map(h => h.content)], ['hi', '电脑说的', '手机回的']);
  assert.deepEqual([...m.mom.map(x => x.t)], ['手机动态', '电脑动态', '旧动态']);
  assert.equal(m.home.pocketLog.length, 2);
});

test('merge: stock position delta, closed lev does not resurrect', () => {
  const b = base();
  const local = base(); local.life.market.pos.kelp = { n: 15, c: 180 }; local.life.market.lev = []; // 桌面买5股、平仓
  const server = base(); server.life.market.pos.kelp = { n: 8, c: 96 }; // 手机卖2股
  const m = mergeSave(b, local, server, false);
  assert.equal(m.life.market.pos.kelp.n, 13);
  assert.equal(m.life.market.lev.length, 0);
});

test('merge: scalar changed on one side wins; both changed uses newer', () => {
  const b = base();
  const local = base(); local.profile.pname = '电脑改名';
  const server = base();
  assert.equal(mergeSave(b, local, server, false).profile.pname, '电脑改名');
  server.profile.pname = '手机改名';
  assert.equal(mergeSave(b, local, server, true).profile.pname, '电脑改名');
  assert.equal(mergeSave(b, local, server, false).profile.pname, '手机改名');
});

test('merge: first sync without base takes max, no double counting', () => {
  const local = base(); const server = base();
  const m = mergeSave(null, local, server, false);
  assert.equal(m.home.coins, 1000);
  assert.equal(m.hist.length, 1);
  assert.equal(m.life.market.pos.kelp.n, 10);
});

test('desktop and mobile share identical merge code', () => {
  const a = page.slice(page.indexOf('/*SAVEMERGE*/'), page.indexOf('/*/SAVEMERGE*/'));
  const c = mobile.slice(mobile.indexOf('/*SAVEMERGE*/'), mobile.indexOf('/*/SAVEMERGE*/'));
  assert.ok(c.length > 1000, 'mobile has merge code');
  assert.equal(c, a);
});

test('merge: empty friends on one side never deletes friends, fond heal restores', () => {
  const b = base(); b.friends = { abcdefgh: { num: '12345678', pn: '小钳', name: '江月' } };
  b.fond = { 'u:abcdefgh': { n: 50, pn: '小钳', name: '江月' } };
  const local = base(); local.friends = { ...b.friends }; local.fond = { ...b.fond };
  const server = base(); server.friends = {}; server.fond = { ...b.fond }; // 手机空骨架
  const m = mergeSave(b, local, server, false);
  assert.equal(m.friends.abcdefgh.name, '江月');
  // 两边好友都空、只剩好感：从好感补回
  const m2 = mergeSave(null, { ...base(), friends: {}, fond: b.fond }, { ...base(), friends: {}, fond: {} }, false);
  assert.equal(m2.friends.abcdefgh.name, '江月');
  assert.equal(m2.friends.abcdefgh.pn, '小钳');
});
