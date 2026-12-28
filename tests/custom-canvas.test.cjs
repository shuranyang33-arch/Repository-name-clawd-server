const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const page = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

function localStorageMock() {
  const data = new Map();
  return {
    data,
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); }
  };
}

function createStore(storage) {
  const code = page.slice(page.indexOf('const CUSTOM_ITEMS_KEY='), page.indexOf("const C='#d97757'"));
  const context = vm.createContext({ localStorage: storage, console, UOK: { test: u => typeof u === 'string' && (/^@3x2[de]:[.R]{6}$/.test(u) || /^R{480}(\^R{480}){0,23}$/.test(u)) }, ARTK: ['h', 'b'], okE: u => typeof u === 'string' && /^R{480}(\^R{480}){0,23}$/.test(u) });
  vm.runInContext(code + '\nglobalThis.store=store;', context);
  return context.store;
}

test('custom artwork survives an older client rewriting its own item list', () => {
  const storage = localStorageMock(), store = createStore(storage);
  const normal = { id: 'old', u: 'R'.repeat(480), k: 'h' };
  const custom = { id: 'new', u: '@3x2d:R.....', k: 'h' };
  assert.equal(store.set('clawd-items', [normal, custom]), true);
  assert.deepEqual(JSON.parse(storage.getItem('clawd-items')), [normal]);
  assert.deepEqual(JSON.parse(storage.getItem('clawd-items-custom-v1')), [custom]);
  storage.setItem('clawd-items', JSON.stringify([{ ...normal, n: 'edited by old client' }]));
  const restored = Array.from(store.get('clawd-items', []));
  assert.equal(restored.length, 2);
  assert.equal(restored.find(x => x.id === 'new').u, custom.u);
  assert.equal(restored.find(x => x.id === 'old').n, 'edited by old client');
});

test('a failed item write restores the previous custom artwork', () => {
  const storage = localStorageMock(), store = createStore(storage);
  const custom = { id: 'new', u: '@3x2d:R.....', k: 'h' };
  assert.equal(store.set('clawd-items', [custom]), true);
  const set = storage.setItem;
  let fail = true;
  storage.setItem = function(key, value) {
    if (key === 'clawd-items' && fail) { fail = false; throw new Error('quota'); }
    return set.call(this, key, value);
  };
  assert.equal(store.set('clawd-items', [{ ...custom, u: '@3x2d:.....R' }]), false);
  assert.equal(store.get('clawd-items', [])[0].u, custom.u);
});

test('a custom sleep picture is isolated even when the awake picture uses the old format', () => {
  const storage = localStorageMock(), store = createStore(storage);
  const item = { id: 'sleep', k: 'b', u: 'R'.repeat(480), sleep: '@3x2d:R.....' };
  assert.equal(store.set('clawd-items', [item]), true);
  assert.deepEqual(JSON.parse(storage.getItem('clawd-items')), []);
  assert.deepEqual(JSON.parse(storage.getItem('clawd-items-custom-v1')), [item]);
  storage.setItem('clawd-items', '[]');
  assert.equal(store.get('clawd-items', [])[0].sleep, item.sleep);
});

test('more than eight frames stay separate from legacy artwork and sticker packs', () => {
  const storage = localStorageMock(), store = createStore(storage);
  const animated = Array(24).fill('R'.repeat(480)).join('^');
  const item = { id: 'frames', k: 'h', u: animated };
  const pack = { id: 'pack', s: [{ l: 'hi', u: animated }] };
  assert.equal(store.set('clawd-items', [item]), true);
  assert.equal(store.set('clawd-epk', [pack]), true);
  assert.deepEqual(JSON.parse(storage.getItem('clawd-items')), []);
  assert.deepEqual(JSON.parse(storage.getItem('clawd-epk')), []);
  storage.setItem('clawd-items', '[]');
  storage.setItem('clawd-epk', '[]');
  assert.equal(store.get('clawd-items', [])[0].u, animated);
  assert.equal(store.get('clawd-epk', [])[0].s[0].u, animated);
});

test('a failed sticker pack save restores the previous animated pack', () => {
  const storage = localStorageMock(), store = createStore(storage);
  const animated = Array(9).fill('R'.repeat(480)).join('^');
  const pack = { id: 'pack', s: [{ l: 'hi', u: animated }] };
  assert.equal(store.set('clawd-epk', [pack]), true);
  const original = storage.setItem.bind(storage);
  let failed = false;
  storage.setItem = (key, value) => {
    if (key === 'clawd-epk' && !failed) { failed = true; throw new Error('quota'); }
    original(key, value);
  };
  assert.equal(store.set('clawd-epk', []), false);
  assert.equal(store.get('clawd-epk', [])[0].s[0].u, animated);
});

test('corrupt custom storage is not overwritten by an item save', () => {
  const storage = localStorageMock(), store = createStore(storage);
  storage.setItem('clawd-items-custom-v1', '{broken');
  assert.equal(store.set('clawd-items', []), false);
  assert.equal(storage.getItem('clawd-items-custom-v1'), '{broken');
  const invalid = JSON.stringify([{ id: 'damaged', k: 'h', u: '@3x2d:bad' }]);
  storage.setItem('clawd-items-custom-v1', invalid);
  assert.equal(store.set('clawd-items', []), false);
  assert.equal(storage.getItem('clawd-items-custom-v1'), invalid);
});

test('adding a custom-size work does not evict an existing item at the old limit', () => {
  const start = page.indexOf('function addItem('), end = page.indexOf('function wear(', start);
  assert.ok(start >= 0 && end > start);
  const items = Array.from({ length: 60 }, (_, i) => ({ id: String(i), u: 'R'.repeat(479) + i, k: 'h' }));
  const context = vm.createContext({
    ITEMS: items, ARTK: ['h'], cleanName: x => x, T: x => x, validSize: x => x,
    isCustomItem: x => x.u.startsWith('@'), UOK: { test: () => false },
    store: { set: () => true }, cloudSave() {}
  });
  vm.runInContext(page.slice(start, end), context);
  context.addItem('new', '@3x2d:R.....', 'h', '', 'm', '', false);
  assert.equal(context.ITEMS.length, 61);
  assert.ok(context.ITEMS.some(x => x.id === '59'));
});

test('a failed artwork save leaves the old work and the editor intact', async () => {
  const start = page.indexOf('async function saveWS(');
  const end = page.indexOf('/* ---------- 我的表情包', start);
  assert.ok(start >= 0 && end > start);
  const original = { id: 'existing', n: 'old', u: '@3x2d:R.....', k: 'h', fit: { value: 1 } };
  const messages = [];
  const context = vm.createContext({
    ITEMS: [original], wsEditItem: original, wsProp: null, wsCopySrc: null, wsPal: [], wsName: 'new', wsSlot: 'h',
    wsSize: 'custom', wsKeepZ: '', wsLoadSize: 'custom', wsAltFr:[new Map()],wsAltFi:0,wsSleepSeed:null, wsLook: { editing: true },
    wsRecMany() {}, wsSelCommit() {}, wsU: () => '@3x2d:.....R', cxFr: u => [u.split(':')[1]],
    cleanName: x => x, T: x => x, CXN: { h: '帽子' }, validSize: () => 'm',
    longCode: () => 'code', store: { set: () => false }, say: text => messages.push(text)
  });
  vm.runInContext(page.slice(start, end), context);
  await context.saveWS();
  assert.equal(original.u, '@3x2d:R.....');
  assert.equal(original.n, 'old');
  assert.equal(original.fit.value, 1);
  assert.equal(context.wsLook.editing, true);
  assert.match(messages[0], /保存失败/);
});

test('custom cloud data is read before writes and kept outside the legacy document', async () => {
  const start = page.indexOf('let cdb=null,cref=null,customRef=null');
  const end = page.indexOf('/* ---------- 好友：数字 ID', start);
  assert.ok(start >= 0 && end > start);
  const custom = { id: 'new', n: 'art', k: 'h', u: '@3x2d:R.....' };
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  const writes = [];
  const docs = {
    chat: { get: async () => ({ exists: true, data: () => ({ t: 0, items: [] }) }), set: async value => writes.push(['chat', value]) },
    'custom-items-v1': { get: async () => { await wait; return { exists: true, data: () => ({ items: [custom] }) }; }, set: async value => writes.push(['custom', value]) }
  };
  const context = vm.createContext({
    ITEMS: [], hist: [], glog: [], MOM: [], mode: 'pet', tab: '', ARTK: ['h'],
    claude: { use: async () => ({ doc: key => docs[key.split('/').pop()] }) },
    store: { get: () => 0, set: () => true }, UOK: { test: () => true },
    isCustomItem: x => typeof x?.u === 'string' && x.u.startsWith('@'),
    customItemOK: x => typeof x?.u === 'string' && x.u.startsWith('@'),
    validSize: () => 'm', cleanItemFit: () => null, cleanName: x => x, T: x => x,
    say() {}, render() {}, buildDress() {}, console, setTimeout: () => 1, clearTimeout() {}
  });
  vm.runInContext(page.slice(start, end), context);
  const loading = context.cloudInit('test');
  await new Promise(resolve => setImmediate(resolve));
  context.cloudSave();
  await context.cloudFlush();
  assert.equal(writes.length, 0);
  release();
  await loading;
  assert.equal(context.ITEMS[0].u, custom.u);
  await context.cloudFlush();
  const legacy = writes.find(x => x[0] === 'chat')[1];
  const modern = writes.find(x => x[0] === 'custom')[1];
  assert.equal(legacy.items.length, 0);
  assert.equal(modern.items[0].u, custom.u);
});

test('one tap switches to the largest canvas, keeps the drawing centered and can be undone', () => {
  const a = page.indexOf('async function wsMaxCanvas()'), f = page.slice(a, page.indexOf('\nfunction wsCarryMap', a));
  assert.match(page, /WS_MAXW=96,WS_MAXH=80/); assert.match(f, /wsCarryMap\(m,o\.w,o\.h,WS_MAXW,WS_MAXH\)/); assert.match(f, /wsHist\.push\(\{before,after:wsState\(\)/);
  assert.match(page, /⤢ 最大画布/);
});
