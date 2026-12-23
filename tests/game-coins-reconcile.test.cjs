const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

/* 桌面 coins 对账：服务器已扣但回包丢了，本地补齐；本地未同步增量保留；先备份 */
function setup({ coins = 1000, base = 1000, seeded = true, busy = false, srvBusy = false, backupOk = true } = {}) {
  const start = page.indexOf('function gameCoinsReconcile(');
  const end = page.indexOf('async function gameStateFetch()');
  assert.ok(start > 0 && end > start);
  const stored = {};
  const ctx = vm.createContext({
    console, stored,
    GAMEUI: { busy },
    HM: { coins },
    srvBusy,
    srvBase: base == null ? null : { rev: 7, data: { fromDesktop: seeded ? 1 : undefined, home: { coins: base } } },
    store: {
      get: (k, d) => (k in stored ? stored[k] : d),
      set: (k, v) => { if (k === 'clawd-coins-backup' && !backupOk) return false; stored[k] = v; return true; },
    },
    saveHome: () => { ctx.saved = true; },
    homeRefresh: () => {},
  });
  vm.runInContext(page.slice(start, end) + '\nglobalThis.api={gameCoinsReconcile};', ctx);
  return ctx;
}

test('回包丢了：服务器扣了 250，本地从 1000 对齐到 750 并备份', () => {
  const ctx = setup();
  assert.equal(ctx.api.gameCoinsReconcile(750, true), true);
  assert.equal(ctx.HM.coins, 750);
  assert.equal(ctx.srvBase.data.home.coins, 750); // base 对齐，合并不会再扣一次
  assert.equal(ctx.saved, true);
  const bak = ctx.stored['clawd-coins-backup'];
  assert.equal(bak.length, 1);
  assert.deepEqual(
    { before: bak[0].before, base: bak[0].base, server: bak[0].server, after: bak[0].after },
    { before: 1000, base: 1000, server: 750, after: 750 });
  // 再对一次账：已对齐，不重复扣、不再写备份
  assert.equal(ctx.api.gameCoinsReconcile(750, true), false);
  assert.equal(ctx.HM.coins, 750);
  assert.equal(ctx.stored['clawd-coins-backup'].length, 1);
});

test('本地未同步增量保留：本地赚了 100 没上传，服务器扣了 250，净 850', () => {
  const ctx = setup({ coins: 1100, base: 1000 });
  assert.equal(ctx.api.gameCoinsReconcile(750, true), true);
  assert.equal(ctx.HM.coins, 850);
  assert.equal(ctx.srvBase.data.home.coins, 750);
});

test('正常成功路径不重复扣：gameDeduct 已改本地和 base，服务器值等于 base 时不动', () => {
  const ctx = setup({ coins: 750, base: 750 });
  assert.equal(ctx.api.gameCoinsReconcile(750, true), false);
  assert.equal(ctx.HM.coins, 750);
  assert.equal(ctx.stored['clawd-coins-backup'], undefined);
});

test('不安全的情况一律不动：未种子化、忙碌、同步中、坏值、无 base', () => {
  for (const [opts, args] of [
    [{}, [750, false]],            // 影子余额不覆盖本地
    [{ busy: true }, [750, true]],  // 下单进行中，防和 gameDeduct 双扣
    [{ srvBusy: true }, [750, true]],
    [{}, [null, true]],
    [{}, [-5, true]],
    [{}, [1.5, true]],
    [{ base: null }, [750, true]],
    [{ seeded: false }, [750, true]],
  ]) {
    const ctx = setup(opts);
    assert.equal(ctx.api.gameCoinsReconcile(...args), false, JSON.stringify(opts));
    assert.equal(ctx.HM.coins, 1000);
  }
});

test('srvBusy 为 true 时对账返回 false，且不改 HM.coins、不写备份、不保存', () => {
  const ctx = setup({ srvBusy: true });
  assert.equal(ctx.api.gameCoinsReconcile(750, true), false);
  assert.equal(ctx.HM.coins, 1000);
  assert.equal(ctx.srvBase.data.home.coins, 1000);
  assert.equal(ctx.stored['clawd-coins-backup'], undefined);
  assert.equal(ctx.saved, undefined);
});

test('备份存不上就不改余额', () => {
  const ctx = setup({ backupOk: false });
  assert.equal(ctx.api.gameCoinsReconcile(750, true), false);
  assert.equal(ctx.HM.coins, 1000);
  assert.equal(ctx.srvBase.data.home.coins, 1000);
});

test('服务器发钱也对齐：中奖已进云端、本地没收到时补上', () => {
  const ctx = setup({ coins: 1000, base: 1000 });
  assert.equal(ctx.api.gameCoinsReconcile(2500, true), true);
  assert.equal(ctx.HM.coins, 2500);
});

test('接线：gameState 带 coinsSeeded，桌面 fetch 后对账', () => {
  assert.ok(server.includes('coins: gameCoins(by), coinsSeeded: saveSeeded(by)'));
  assert.ok(page.includes('gameCoinsReconcile(r.coins,r.coinsSeeded)'));
});
