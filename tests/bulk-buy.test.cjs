const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8');
const mobile = fs.readFileSync(path.join(root, 'mobile.html'), 'utf8');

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
    globalThis.api = { GAME, GAME_SESS, GAME_MAIL, LOTTO, ADMSTAT, MKT_NEWS, SAVE,
      lottoBuy, lottoBuyMany, lottoPublic, lottoNumsOK, scratchBuy, scratchBuyMany,
      LOTTO_SEED, GAME_BULK_MAX };
  `, ctx);
  const api = ctx.api;
  api.setCoins = (by, coins, t = Date.now()) => api.ADMSTAT.set(by, { coins, t });
  api.gifts = gifts;
  return api;
}
const A = 'alice001', B = 'bob00002', C = 'carol003';

test('lotto bulk: slider 1-100, unlimited repeats, one deduction, pool, all-or-nothing', () => {
  const g = setup(); g.setCoins(A, 1000000);
  assert.equal(g.GAME_BULK_MAX, 100);
  for (const bad of [0, 101, 2.5, '20', null]) assert.equal(g.lottoBuyMany(A, bad, '甲').err, 'bad', String(bad));
  const r1 = g.lottoBuyMany(A, 1, '甲');
  assert.equal(r1.ok, true); assert.equal(r1.count, 1); assert.equal(r1.totalCost, 50);
  const r100 = g.lottoBuyMany(A, 100, '甲');
  assert.equal(r100.ok, true); assert.equal(r100.count, 100); assert.equal(r100.totalCost, 5000);
  assert.equal(r100.numsList.length, 100);
  r100.numsList.forEach(nums => assert.equal(g.lottoNumsOK([...nums]), true));
  assert.equal(r100.lotto.myCount, 101);
  assert.equal(r100.lotto.myTickets.length, 50); // 只回最近 50 张号码，页面不爆炸
  assert.equal(r100.lotto.pool, g.LOTTO_SEED + 5050);
  assert.equal(g.ADMSTAT.get(A).coins, 1000000 - 5050);
  // 总张数不限：再买 100 张照常（旧上限每期 20 张已取消）
  const again = g.lottoBuyMany(A, 100, '甲');
  assert.equal(again.ok, true); assert.equal(again.lotto.myCount, 201);
  assert.equal(g.lottoBuy(A, null, '甲').ok, true); // 单张也照常
  assert.equal(g.lottoPublic(A).myCount, 202);
  // 余额不够整批：拒绝且不扣、不买
  g.setCoins(B, 999);
  const brk = g.lottoBuyMany(B, 20, '乙');
  assert.equal(brk.err, 'broke');
  assert.deepEqual([brk.count, brk.cost, brk.coins], [20, 1000, 999]);
  assert.equal(g.lottoPublic(B).myCount, 0);
  assert.equal(g.ADMSTAT.get(B).coins, 999);
  assert.equal(g.lottoBuyMany(C, 5, '丙').err, 'unknown');
  // 手机批量只写一封总扣款信
  g.setCoins(B, 100000);
  assert.equal(g.lottoBuyMany(B, 37, '乙', Date.now(), true).ok, true);
  const mail = (g.GAME_MAIL.get(B) || []).filter(x => x.kind === 'deduct');
  assert.equal(mail.length, 1); assert.equal(mail[0].amt, 1850); assert.equal(mail[0].what, 'lotto');
});

test('scratch bulk: slider 1-100, unlimited repeats, settles at once, one payout', () => {
  const g = setup(); g.setCoins(A, 1000000);
  for (const bad of [0, 101, 2.5, '20', null]) assert.equal(g.scratchBuyMany(A, bad, '甲').err, 'bad', String(bad));
  const r = g.scratchBuyMany(A, 100, '甲');
  assert.equal(r.ok, true); assert.equal(r.count, 100); assert.equal(r.totalCost, 5000);
  assert.equal(r.results.length, 100);
  let sum = 0;
  r.results.forEach(x => { assert.equal(x.cells.length, 9); sum += x.pay;
    const cnt = {}; x.cells.forEach(c => cnt[c] = (cnt[c] || 0) + 1);
    const triples = Object.keys(cnt).filter(sy => cnt[sy] >= 3);
    if (x.pay > 0) assert.deepEqual(triples, [x.win]); else assert.deepEqual(triples, []); });
  assert.equal(r.totalPay, sum);
  // 一次扣款（影子余额）+ 总奖金只发一次
  assert.equal(g.ADMSTAT.get(A).coins, 1000000 - 5000 + sum);
  const pays = g.gifts.filter(x => x.to === A);
  assert.equal(pays.length, sum > 0 ? 1 : 0);
  if (sum > 0) assert.equal(pays[0].c, sum);
  // 次数不限：不记每日 betN，再连刮 100 张照常（旧上限每天 50 张已取消）
  assert.equal(g.GAME.get(A), undefined);
  assert.equal(g.scratchBuyMany(A, 100, '甲').ok, true);
  assert.equal(g.scratchBuyMany(A, 1, '甲').ok, true);
  // 整批当场结算不建已完成会话，免得 100 条无用记录刷盘拖慢
  assert.equal(g.GAME_SESS.size, 0);
  // 有没刮完的单张时整批拒绝
  g.setCoins(B, 100000);
  assert.equal(g.scratchBuy(B, '乙').ok, true);
  assert.equal(g.scratchBuyMany(B, 5, '乙').err, 'active');
  assert.equal(g.ADMSTAT.get(B).coins, 100000 - 50);
  // 余额不够整批：拒绝且不扣
  g.setCoins(C, 499);
  const brk = g.scratchBuyMany(C, 10, '丙');
  assert.equal(brk.err, 'broke');
  assert.deepEqual([brk.count, brk.cost, brk.coins], [10, 500, 499]);
  assert.equal(g.ADMSTAT.get(C).coins, 499);
  // 手机批量只写一封总扣款信
  g.setCoins(C, 100000);
  const rm = g.scratchBuyMany(C, 37, '丙', Date.now(), true);
  assert.equal(rm.ok, true);
  const mail = (g.GAME_MAIL.get(C) || []).filter(x => x.kind === 'deduct');
  assert.equal(mail.length, 1); assert.equal(mail[0].amt, 1850); assert.equal(mail[0].what, 'scratch');
  // 种子化云存档只按净额结算一次（rev 只升 1），不走礼物派彩
  const D = 'dave0004';
  g.SAVE.set(D, { rev: 7, updatedAt: 0, device: 'desktop', backups: [],
    data: { fromDesktop: 1, home: { coins: 100000 }, life: {}, profile: {} } });
  g.setCoins(D, 100000);
  const rs = g.scratchBuyMany(D, 100, '丁');
  assert.equal(rs.ok, true);
  assert.equal(g.SAVE.get(D).rev, rs.totalPay === rs.totalCost ? 7 : 8);
  assert.equal(g.SAVE.get(D).data.home.coins, 100000 - rs.totalCost + rs.totalPay);
  assert.equal(g.gifts.filter(x => x.to === D).length, 0);
});

test('bulk UI: desktop + mobile slider 1-100, realtime total, trilingual, danger zone untouched', () => {
  for (const src of [page, mobile]) {
    for (const t of ["t:'lottoBuyMany'", "t:'scratchBuyMany'", '一键机选买（次数不限）', '一键连刮（次数不限）', '连刮汇总',
      'Quick-pick bulk (unlimited)', 'Bulk scratch (unlimited)', 'Bulk summary',
      'Zufall im Paket (unbegrenzt)', 'Paket rubbeln (unbegrenzt)', 'Paket-Ergebnis',
      '总价', 'total', 'gesamt', 'lottoQty', 'scratchQty'])
      assert.ok(src.includes(t), t);
    assert.ok(!src.includes('[5,10,20]'), 'old 5/10/20 buttons gone');
    assert.ok(!src.includes('lottoLimit') && !src.includes('maxTickets'), 'old per-person cap gone');
  }
  assert.ok(page.includes('gameBulkRow') && page.includes('range.min=1;range.max=100') && page.includes('range.oninput=sync'));
  assert.ok(mobile.includes('bulkRowM') && mobile.includes("qrange.min='1';qrange.max='100'") && mobile.includes('qrange.oninput'));
  assert.ok(server.includes("'lottoBuyMany'") && server.includes("'scratchBuyMany'"));
  assert.ok(!server.includes('LOTTO_MAX_TICKETS') && server.includes('GAME_BULK_MAX = 100'));
  assert.ok(page.includes('scratchBuyManyAct') && page.includes('GAMEUI.scratchBatch'));
  assert.ok(mobile.includes('scratchBuyManyM') && mobile.includes('GS.scratchBatch'));
  // 桌面危险区调用数与既有基线一致（game.test 同款钉子）
  for (const [p, n] of [['fit(', 48], ['setBounds', 2], ['through', 20], ['poll(', 6],
    ['setInterval', 52], ['resize', 12], ['unhandledrejection', 1]])
    assert.equal(page.split(p).length - 1, n, p);
});
