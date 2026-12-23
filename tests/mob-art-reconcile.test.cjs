const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const a = html.indexOf('let mobSyncAt=0');
const b = html.indexOf('let giftBusy=false', a);
assert.ok(a > 0 && b > a);
const code = html.slice(a, b);
const U = 'A'.repeat(100) + '.'.repeat(380) + '~ff0000';
const U2 = 'B'.repeat(100) + '.'.repeat(380) + '~00ff00';

function make(arts, { items = [], packs = [], deleted = [] } = {}) {
  const storeData = { 'clawd-mobdel': deleted };
  const ctx = vm.createContext({
    console, ITEMS: items, PACKS: packs, tab: '', mode: '', wsLook: null,
    ARTK: ['f', 'g', 's', 'x', 'h', 'u', 'v', 'b', 'd', 'q'],
    UOK: { test: u => typeof u === 'string' && u.length > 100 },
    validSize: z => ['s', 'm', 'l'].includes(z) ? z : 'm',
    cleanName: n => String(n || '').slice(0, 12),
    longCode: (n, u, k, z) => 'CODE:' + n + ':' + k + ':' + z,
    pkParse: u => u.startsWith('贴纸:') ? [{ l: '贴纸', u: u.slice(3) }] : null,
    pkStr: pk => pk.s.map(x => x.l + ':' + x.u).join('|'),
    pkLbl: l => l, pkSave: () => true,
    btlOK: () => true, cloudSave() {}, buildDress() {}, say() {},
    L3: zh => zh, T: x => x,
    store: { get: (k, d) => storeData[k] ?? d, set: (k, v) => { storeData[k] = v; return true; } },
    room: { _request: async () => ({ ok: true, arts }) },
  });
  vm.runInContext(code, ctx);
  return { ctx, storeData, sync: () => vm.runInContext('mobSyncArts(true)', ctx) };
}

test('手机显示已同步但电脑没有的作品，对账补回来', async () => {
  const { ctx, sync } = make([{ id: 'a1', n: '妆', k: 'u', z: 'm', u: U }]);
  assert.equal(await sync(), 1);
  assert.equal(ctx.ITEMS.length, 1);
  assert.equal(ctx.ITEMS[0].n, '妆');
  assert.equal(ctx.ITEMS[0].mine, true);
  assert.equal(ctx.ITEMS[0].mobAid, 'a1');
  assert.equal(await sync(), 0, '再对账不重复添加');
  assert.equal(ctx.ITEMS.length, 1);
});

test('已有的作品不覆盖电脑上改的名字和大小，只补缺', async () => {
  const items = [{ id: 'old', n: '电脑改的名', k: 'u', z: 's', u: U, mine: true, mobAid: 'a2' }];
  const { ctx, sync } = make([{ id: 'a2', n: '手机旧名', k: 'u', z: 'l', u: U2 }], { items });
  await sync();
  assert.equal(ctx.ITEMS.length, 1, '不多出一份');
  assert.equal(ctx.ITEMS[0].n, '电脑改的名', '名字不被手机盖回去');
  assert.equal(ctx.ITEMS[0].z, 's', '大小不被手机盖回去');
  assert.equal(ctx.ITEMS[0].u, U, '图本身也不被手机旧版盖回去');
});

test('电脑上删掉的手机作品不被对账复活', async () => {
  const { ctx, sync } = make(
    [{ id: 'a1', n: '妆', k: 'u', z: 'm', u: U }, { id: 'a2', n: '另一件', k: 'u', z: 'm', u: U2 }],
    { deleted: ['a1'] });
  assert.equal(await sync(), 1);
  assert.equal(JSON.stringify(ctx.ITEMS.map(i => i.n)), JSON.stringify(['另一件']));
});

test('手机表情包也能对账补回', async () => {
  const { ctx, sync } = make([{ id: 'e1', n: '包', k: 'e', z: 'm', u: '贴纸:' + U }]);
  assert.equal(await sync(), 1);
  assert.equal(ctx.PACKS.length, 1);
  assert.equal(ctx.PACKS[0].mine, true);
  assert.equal(ctx.PACKS[0].mobAid, 'e1');
});

test('电脑上改过的画和表情包，再同步内容不变', async () => {
  const items = [{ id: 'mob1', n: '电脑版', k: 'h', z: 's', u: U, mine: true, mobAid: 'a9' }];
  const packs = [{ id: 'mobp', n: '电脑包', mine: true, mobAid: 'e9', s: [{ l: '贴纸', u: U }] }];
  const { ctx, sync } = make([
    { id: 'a9', n: '手机旧名', k: 'u', z: 'l', u: U2 },
    { id: 'e9', n: '手机旧包', k: 'e', z: 'm', u: '贴纸:' + U2 },
  ], { items, packs });
  await sync();
  assert.equal(ctx.ITEMS.length, 1);
  assert.equal(ctx.ITEMS[0].u, U, 'u 不覆盖');
  assert.equal(ctx.ITEMS[0].k, 'h', 'k 不覆盖');
  assert.equal(ctx.ITEMS[0].n, '电脑版');
  assert.equal(ctx.ITEMS[0].z, 's');
  assert.equal(ctx.PACKS.length, 1);
  assert.equal(ctx.PACKS[0].s[0].u, U, 'pk.s 不覆盖');
  assert.equal(ctx.PACKS[0].n, '电脑包');
});
