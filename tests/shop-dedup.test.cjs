const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

function ctxWith(items, packs = [], own = []) {
  const a = src.indexOf('const shopLocalHave=');
  const b = src.indexOf('const shopCanUse=', a);
  assert.ok(a > 0 && b > a);
  const ctx = vm.createContext({
    console, ITEMS: items, PACKS: packs, OWN: new Set(own),
    pkStr: pk => pk.s.map(x => x.l + ':' + x.u).join('|'),
  });
  vm.runInContext(src.slice(a, b), ctx);
  return ctx;
}
const kama = { id: 'kama1', n: '卡妈', k: 'b', u: 'KAMA', oldU: 'KAMA-OLD', m: false, p: 809 };

test('衣柜已有同一件（海里捡的）：商店算已有，不重复买', () => {
  const ctx = ctxWith([{ id: 'sea1', n: '卡妈', k: 'b', u: 'KAMA', got: true, sk: 'sea-key' }]);
  assert.equal(vm.runInContext('shopHave', ctx)(kama), true);
  // 作者改版前捡到的旧图（oldU）也算已有
  const ctx2 = ctxWith([{ id: 'sea2', n: '卡妈', k: 'b', u: 'KAMA-OLD', got: true, sk: 'k2' }]);
  assert.equal(vm.runInContext('shopHave', ctx2)(kama), true);
});

test('旧广播误塞的没买作品不算已有（防没买显示已买）', () => {
  const ctx = ctxWith([{ id: 'false1', n: '卡妈', k: 'b', u: 'KAMA', got: true, shopId: 'kama1' }]);
  assert.equal(vm.runInContext('shopHave', ctx)(kama), false);
  // 朋友送的/兑换码换的即使被误写 shopId 也算已有
  const ctx2 = ctxWith([{ id: 'gift1', n: '卡妈', k: 'b', u: 'KAMA', got: true, shopId: 'kama1' }]);
  assert.equal(vm.runInContext('shopHave', ctx2)(kama), true);
  const ctx3 = ctxWith([{ id: 'code1', n: '卡妈', k: 'b', u: 'KAMA', got: true, shopId: 'kama1', code: 'CLAWD-x' }]);
  assert.equal(vm.runInContext('shopHave', ctx3)(kama), true);
  // 没有同图就是没买
  assert.equal(vm.runInContext('shopHave', ctxWith([]))(kama), false);
});

test('商店列表去重：同 id / 同类别同图只留一张', () => {
  const ctx = ctxWith([]);
  const dedup = vm.runInContext('shopDedup', ctx);
  const l = dedup([
    { id: 'a', k: 'b', u: 'U1' }, { id: 'a', k: 'b', u: 'U1' },
    { id: 'b', k: 'b', u: 'U1' }, { id: 'c', k: 'u', u: 'U1' },
    { id: 'd', k: 'b', u: 'U2' },
  ]);
  assert.deepEqual(l.map(x => x.id), ['a', 'c', 'd']);
  assert.match(src, /SHOP= shopDedup\(r\.l\.filter\(okShop\)/, 'shopSync 入口去重');
  assert.match(src, /const eligible=shopDedup\(SHOP\.filter/, '旧缓存显示时也去重');
});

test('清理不删海里捡的/兑换码换的，只去掉误写的 shopId', () => {
  const a = src.indexOf('function shopPruneFalseOwned()');
  const b = src.indexOf('async function shopSync()', a);
  const storeData = {};
  const ctx = vm.createContext({
    console, LOOK: { cx: {} }, draw() {}, dropCustomInventory() {}, pkSave: () => true,
    SHOP: [{ id: 'kama1', m: false }], OWN: new Set(),
    ITEMS: [
      { id: 'sea1', n: '卡妈', k: 'b', u: 'KAMA', got: true, sk: 'sea-key', shopId: 'kama1' },
      { id: 'code1', n: '码换的', k: 'b', u: 'U2', got: true, code: 'CLAWD-x', shopId: 'kama1' },
      { id: 'false1', n: '白得的', k: 'b', u: 'U3', got: true, shopId: 'kama1' },
    ],
    PACKS: [],
    store: { get: (k, d) => storeData[k] ?? d, set: (k, v) => { storeData[k] = v; return true; } },
  });
  vm.runInContext(src.slice(a, b), ctx);
  vm.runInContext('shopPruneFalseOwned()', ctx);
  assert.deepEqual(ctx.ITEMS.map(i => i.id).sort(), ['code1', 'sea1']);
  assert.ok(ctx.ITEMS.every(i => i.shopId === undefined), '只去掉 shopId');
});

test('衣柜去重认 oldU/shopId，商店标签分已有/已买', () => {
  assert.match(src, /i\.u===x\.u\|\|\(x\.oldU&&i\.u===x\.oldU\)\|\|i\.shopId===x\.id/);
  assert.match(src, /OWN\.has\(x\.id\)\?T\('已买'\):T\('已有'\)/);
});
