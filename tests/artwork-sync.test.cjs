const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const owned = html.slice(html.indexOf('function ensureShopOwned(x)'), html.indexOf('const HAUL='));
const event = html.slice(html.indexOf("  room.on('shopEdit',"), html.indexOf("  room.on('itemFit',"));
const sync = html.slice(html.indexOf('async function shopSync()'), html.indexOf('setInterval(()=>{shopSync()'));

function setup(editing) {
  const item = { shopId: 'art1', k: 'h', u: 'old', n: '我的画', mine: true };
  const listeners = {};
  const context = {
    ITEMS: [item], PACKS: [], pkStr: pk => pk.s.map(x => x.l + ':' + x.u).join('|'), SHOP: [{ id: 'art1', k: 'h', u: 'old', m: true }], OWN: new Set(), LOOK: { cx: {} },
    tab: 'dress', mode: 'chat', wsLook: editing ? {} : null, redraws: 0,
    room: { on: (name, callback) => { listeners[name] = callback; },
      _request: async () => ({ ok: true, l: [{ id: 'art1', k: 'h', u: 'old', n: '我的画' }], o: ['art1'] }) },
    validSize: x => x || 'm', UOK: { test: () => true }, T: x => x,
    store: { set() {} }, wear() {}, btlOK: () => true, okShop: () => true, cleanName: x => x,
    buildDress() { context.redraws++; context.wsLook = null; }
  };
  vm.createContext(context);
  vm.runInContext(owned + event + sync, context);
  return { context, item, listeners };
}

test('shop updates preserve an open editor and author ownership', () => {
  const { context, item, listeners } = setup(true);
  const draft = context.wsLook;
  listeners.shopEdit({ data: { id: 'art1', k: 'h', u: 'new', oldU: 'old', n: '我的画' } });
  assert.equal(context.wsLook, draft);
  assert.equal(context.redraws, 0);
  assert.equal(item.u, 'new');
  assert.equal(item.mine, true);
  context.ensureShopOwned({ id: 'art1', k: 'h', u: 'newer', oldU: 'new', n: '我的画' });
  assert.equal(context.wsLook, draft);
  assert.equal(context.redraws, 0);
});

test('approval-time shop sync does not close an editor', async () => {
  const { context, item } = setup(true);
  const draft = context.wsLook;
  await context.shopSync();
  assert.equal(context.wsLook, draft);
  assert.equal(context.redraws, 0);
  assert.equal(item.mine, true);
});

test('shop updates still refresh the outfit view outside the editor', () => {
  const { context, listeners } = setup(false);
  listeners.shopEdit({ data: { id: 'art1', k: 'h', u: 'new', oldU: 'old' } });
  assert.ok(context.redraws > 0);
});

test('author edit broadcast does not give the item to non-buyers', () => {
  const listeners = {};
  const context = {
    ITEMS: [{ k: 'h', u: 'gift-old', got: true }], PACKS: [], pkStr: pk => pk.s.map(x => x.l + ':' + x.u).join('|'), SHOP: [{ id: 'art1', k: 'h', u: 'old', n: '别人的画' }], OWN: new Set(), LOOK: { cx: {} },
    tab: 'dress', mode: 'chat', wsLook: null,
    room: { on: (name, callback) => { listeners[name] = callback; } },
    validSize: x => x || 'm', UOK: { test: () => true }, T: x => x,
    store: { set() {} }, wear() {}, buildDress() {}
  };
  vm.createContext(context);
  vm.runInContext(owned + event, context);
  listeners.shopEdit({ data: { id: 'art1', k: 'h', u: 'new', oldU: 'old', n: '别人的画' } });
  assert.equal(context.ITEMS.length, 1, '没买的不进衣柜（本地只有朋友送的那件）');
  assert.equal(context.ITEMS[0].u, 'gift-old');
  assert.equal(context.SHOP[0].u, 'new', '商店卡片照常更新');
  assert.match(html, /const shopHave=x=>!!x\.m\|\|OWN\.has\(x\.id\)\|\|shopLocalHave\(x\)/);
  // 本地同图（兑换码换的/朋友送的同 k+oldU）不算买过：不更新、不写 shopId，免得被清理误删
  context.ITEMS[0].u = 'old';
  listeners.shopEdit({ data: { id: 'art1', k: 'h', u: 'new2', oldK: 'h', oldU: 'old', n: '别人的画' } });
  assert.equal(context.ITEMS.length, 1);
  assert.equal(context.ITEMS[0].u, 'old', '本地同图不跟着作者改版');
  assert.equal(context.ITEMS[0].shopId, undefined, '不被写上 shopId');
  assert.equal(context.SHOP[0].u, 'new2', '商店卡片照常更新');
});

test('false-owned items from the old broadcast are pruned on shop sync', () => {
  const prune = html.slice(html.indexOf('function shopPruneFalseOwned()'), html.indexOf('async function shopSync()'));
  const context = {
    ITEMS: [
      { shopId: 'art1', k: 'h', u: 'new', got: true, mine: false },
      { shopId: 'art2', k: 'h', u: 'bought', got: true, mine: false },
      { shopId: 'art3', k: 'h', u: 'mine', mine: true },
      { k: 'h', u: 'code-copy', got: true },
      { k: 'h', u: 'friend-gift', got: true },
      { k: 'h', u: 'bottle-find', got: true, sk: 'sea1' }
    ],
    PACKS: [{ shopId: 'pk1', n: '误塞包', got: true }, { shopId: 'pk2', n: '买的包', got: true }],
    SHOP: [{ id: 'art1' }, { id: 'art2' }, { id: 'art3', m: true }, { id: 'pk1' }, { id: 'pk2' }],
    OWN: new Set(['art2', 'pk2']), LOOK: { cx: { h: 'new' } },
    store: { data: {}, get(k, d) { return this.data[k] ?? d; }, set(k, v) { this.data[k] = v; return true; } }, draw() {}, pkSave() {}, dropCustomInventory() {}
  };
  vm.createContext(context);
  vm.runInContext(prune + ';shopPruneFalseOwned()', context);
  assert.deepEqual(context.ITEMS.map(i => i.u), ['bought', 'mine', 'code-copy', 'friend-gift', 'bottle-find'], '自己画的/朋友送的/漂流瓶捡的不清');
  const bak = context.store.data['clawd-shop-prune-backup'];
  assert.equal(bak.length, 1, '删之前先备份');
  assert.equal(bak[0].items[0].u, 'new');
  assert.equal(bak[0].packs[0].n, '误塞包');
  assert.deepEqual(context.PACKS.map(p => p.n), ['买的包']);
  assert.equal(context.LOOK.cx.h, undefined, '误塞的正穿着也脱掉');
});
