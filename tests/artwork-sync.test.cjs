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
    ITEMS: [item], SHOP: [{ id: 'art1', k: 'h', u: 'old' }], OWN: new Set(), LOOK: { cx: {} },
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
