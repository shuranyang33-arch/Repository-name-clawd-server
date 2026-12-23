const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

function pruneCtx() {
  const a = src.indexOf('function shopPruneFalseOwned()');
  const b = src.indexOf('async function shopSync()', a);
  assert.ok(a > 0 && b > a);
  const storeData = {};
  const ctx = vm.createContext({
    console, LOOK: { cx: {} }, draw() {}, dropCustomInventory() {}, pkSave: () => true,
    SHOP: [{ id: 's1', m: false }, { id: 's2', m: false }],
    OWN: new Set(),
    ITEMS: [
      { id: 'giftabc', n: '朋友送的', k: 'h', u: 'U1', got: true, shopId: 's1' },
      { id: 'false1', n: '白得的', k: 'h', u: 'U2', got: true, shopId: 's1' },
      { id: 'mine1', n: '自己画的', k: 'h', u: 'U3', mine: true, shopId: 's2' },
    ],
    PACKS: [{ id: 'giftpk', n: '送的表情包', got: true, shopId: 's1', s: [{ l: 'a', u: 'x' }] }],
    store: { get: (k, d) => storeData[k] ?? d, set: (k, v) => { storeData[k] = v; return true; } },
  });
  vm.runInContext(src.slice(a, b), ctx);
  return { ctx, storeData };
}

test('清理不误删 gift 开头的礼物，只去掉 shopId；其他的删前备份且能恢复', () => {
  const { ctx, storeData } = pruneCtx();
  vm.runInContext('shopPruneFalseOwned()', ctx);
  const ids = ctx.ITEMS.map(i => i.id);
  assert.ok(ids.includes('giftabc'), '朋友送的还在');
  assert.equal(ctx.ITEMS.find(i => i.id === 'giftabc').shopId, undefined, '只去掉 shopId');
  assert.ok(!ids.includes('false1'), '白得的清掉');
  assert.ok(ids.includes('mine1'), '自己画的不动');
  assert.equal(ctx.PACKS.length, 1, '送的表情包还在');
  assert.equal(ctx.PACKS[0].shopId, undefined);
  const bak = storeData['clawd-shop-prune-backup'];
  assert.equal(bak.length, 1);
  assert.equal(bak[0].items[0].id, 'false1', '删之前先备份');
  const n = vm.runInContext('shopPruneRestore()', ctx);
  assert.equal(n, 1, '能恢复');
  assert.ok(ctx.ITEMS.some(i => i.id === 'false1'));
  assert.equal(vm.runInContext('shopPruneRestore()', ctx), 0, '备份用完不重复恢复');
});

test('改现在穿的：商店买的转二创，送的/捡的保存后不能上架', () => {
  assert.match(src, /function wsEditCurrent\(\)/);
  assert.match(src, /if\(sx\)\{wsNoList=false;startPropEdit\(sx\);return\}/);
  assert.match(src, /wsNoList=true;wsLoad\(u/);
  assert.match(src, /cur\.onclick=wsEditCurrent/);
  assert.match(src, /current\.onclick=wsEditCurrent/);
  assert.match(src, /if\(wsNoList\)it\.noList=true/);
  assert.match(src, /async function shopSubmit\(it\)\{if\(it\.noList\)/);
  assert.match(src, /noList:1/); // 草稿也记着，接着画不丢
});

test('网页版画板角色也能拖开：fit 网页分支直接 transform，拖动不依赖 P', () => {
  assert.match(src, /网页版没有外壳窗口可扩：角色直接 transform 拖开/);
  assert.match(src, /if\(d\.moved&&\(d\.p\|\|d\.wsPet\)&&!raf\)/);
  assert.match(src, /if\(!desktop\?\.\window\)\{const ww=wrap\.clientWidth/);
});
