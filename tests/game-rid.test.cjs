const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8');
const mobile = fs.readFileSync(path.join(root, 'mobile.html'), 'utf8');

/* 服务器：同一 rid 重发只扣一次、结果一样、betN 只加一次；换 rid 才是新单 */
function setup() {
  const clean = server.slice(server.indexOf('const MKT_NEWS'), server.indexOf('function mktNewsList'));
  const game = server.slice(server.indexOf('/*SAVE*/'), server.indexOf('/*/GAME*/'));
  const gifts = [];
  const ctx = vm.createContext({
    console, crypto: require('node:crypto'), gifts,
    BAD: /badword/i,
    okBy: by => /^[a-z0-9]{8,40}$/i.test(by || ''),
    giftPush: (to, x) => gifts.push({ to, ...x }),
    rooms: new Map(), wss: { clients: [] }, send: () => {}, PERSIST: true, persistRecord: () => Promise.resolve(),
  });
  vm.runInContext(`
    class PMap extends Map { constructor() { super(); } }
    const ADMSTAT = new PMap();
    ${clean}
    ${game}
    globalThis.api = { GAME, ADMSTAT, gameOnce, scratchBuyMany };
  `, ctx);
  const api = ctx.api;
  api.setCoins = (by, coins, t = Date.now()) => api.ADMSTAT.set(by, { coins, t });
  return api;
}

test('rid 去重：同一 rid 连发两次 scratchBuyMany 只扣一次', () => {
  const g = setup(); const A = 'alice001'; g.setCoins(A, 100000);
  const buy = rid => g.gameOnce(A, 'scratchBuyMany', rid, () => g.scratchBuyMany(A, 5, '甲'));
  const r1 = buy('rid-test-0001');
  assert.equal(r1.ok, true);
  const coinsAfter = g.ADMSTAT.get(A).coins, betAfter = g.GAME.get(A).betN;
  const r2 = buy('rid-test-0001'); // 回包丢了，用同一 rid 重发
  assert.deepEqual(JSON.parse(JSON.stringify(r2.results)), JSON.parse(JSON.stringify(r1.results)));
  assert.equal(r2.totalCost, r1.totalCost); assert.equal(r2.totalPay, r1.totalPay);
  assert.equal(g.ADMSTAT.get(A).coins, coinsAfter); // 没再扣
  assert.equal(g.GAME.get(A).betN, betAfter); // 次数没再记
  const r3 = buy('rid-test-0002'); // 换新 rid 才是新单
  assert.equal(r3.ok, true);
  assert.equal(g.GAME.get(A).betN, betAfter + 5);
  // 没带 rid / rid 不合规：照常执行，不去重（老版本客户端）
  const r4 = g.gameOnce(A, 'scratchBuyMany', undefined, () => g.scratchBuyMany(A, 5, '甲'));
  assert.equal(r4.ok, true);
  assert.equal(g.GAME.get(A).betN, betAfter + 10);
});

/* 桌面客户端：超时用同一 rid 重发；gameAct 分网络错/代码错 */
function clientCtx() {
  const start = page.indexOf("const GAME_ORDER_T=");
  const end = page.indexOf('function gameRefresh()');
  assert.ok(start > 0 && end > start);
  const actStart = page.indexOf('async function gameAct(fn)');
  const actEnd = page.indexOf('function gameDeduct');
  const calls = [];
  const ctx = vm.createContext({
    console, GAMEUI: { busy: false, msg: '' }, calls,
    L3: (zh) => zh, gameRefresh: () => {}, gameStateFetch: () => { ctx.fetched = true; },
    room: { _request: async (o) => { calls.push({ ...o }); if (calls.length === 1) throw new Error('timeout'); return { ok: true, totalCost: 250 }; } },
  });
  vm.runInContext(page.slice(start, end) + page.slice(actStart, actEnd) +
    '\nglobalThis.api={gameReq,gameAct};', ctx);
  return ctx;
}

test('桌面 gameReq：超时同 rid 重发一次拿到结果', async () => {
  const ctx = clientCtx();
  const r = await ctx.api.gameReq({ t: 'scratchBuyMany', count: 5 });
  assert.equal(r.ok, true);
  assert.equal(ctx.calls.length, 2);
  assert.ok(ctx.calls[0].rid && ctx.calls[0].rid.length >= 8);
  assert.equal(ctx.calls[1].rid, ctx.calls[0].rid); // 同一单，不重复扣
});

test('桌面 gameAct：代码错不报连不上，网络错才报连不上', async () => {
  const ctx = clientCtx();
  let deducted = false;
  await ctx.api.gameAct(async () => { deducted = true; throw new Error('render boom'); });
  assert.equal(deducted, true); // 服务器已扣款后的渲染错
  assert.match(ctx.GAMEUI.msg, /出错了，已刷新状态/);
  assert.doesNotMatch(ctx.GAMEUI.msg, /连不上/);
  await ctx.api.gameAct(async () => { throw new Error('offline'); });
  assert.match(ctx.GAMEUI.msg, /连不上服务器/);
});

test('三处接线：服务器分发、桌面、手机都带 rid', () => {
  for (const t of ['gameStart', 'lottoBuy', 'lottoBuyMany', 'scratchBuy', 'scratchBuyMany'])
    assert.ok(server.includes(`gameOnce(by, '${t}', m.rid`), t);
  for (const src of [page, mobile]) {
    assert.ok(src.includes("GAME_ORDER_T=['gameStart','lottoBuy','lottoBuyMany','scratchBuy','scratchBuyMany']"));
    assert.ok(src.includes('网络慢，正在确认结果…'));
    assert.ok(src.includes('Slow network, confirming your order…'));
    assert.ok(src.includes('Netz langsam, Ergebnis wird bestätigt…'));
    assert.ok(src.includes("console.warn('gameAct',e)"));
    assert.ok(src.includes('出错了，已刷新状态'));
  }
  assert.equal((mobile.match(/await gameReqM\(\{t:/g) || []).length, 6);
  // scratchBuyManyAct 成功后单独包 try/catch
  const seg = page.slice(page.indexOf('function scratchBuyManyAct'), page.indexOf('function gameScratchView'));
  assert.ok(seg.includes('try{gameDeduct(r.totalCost);'));
  assert.ok(seg.includes("catch(e){console.warn('gameAct',e);"));
});
