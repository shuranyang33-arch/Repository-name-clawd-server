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
      LOTTO_SEED, LOTTO_MAX_TICKETS };
  `, ctx);
  const api = ctx.api;
  api.setCoins = (by, coins, t = Date.now()) => api.ADMSTAT.set(by, { coins, t });
  api.gifts = gifts;
  return api;
}
const A = 'alice001', B = 'bob00002', C = 'carol003';

test('lotto bulk: 5/10/20 machine picks, one deduction, pool, all-or-nothing caps', () => {
  const g = setup(); g.setCoins(A, 100000);
  assert.equal(g.lottoBuyMany(A, 3, '甲').err, 'bad');
  assert.equal(g.lottoBuyMany(A, 21, '甲').err, 'bad');
  const r5 = g.lottoBuyMany(A, 5, '甲');
  assert.equal(r5.ok, true); assert.equal(r5.count, 5); assert.equal(r5.totalCost, 250);
  assert.equal(r5.numsList.length, 5);
  r5.numsList.forEach(nums => assert.equal(g.lottoNumsOK([...nums]), true));
  assert.equal(r5.lotto.myTickets.length, 5);
  assert.equal(r5.lotto.pool, g.LOTTO_SEED + 250);
  assert.equal(g.ADMSTAT.get(A).coins, 100000 - 250);
  const r10 = g.lottoBuyMany(A, 10, '甲');
  assert.equal(r10.ok, true); assert.equal(r10.lotto.myTickets.length, 15);
  // 还剩 5 张额度，买 10 张整批拒绝：一张不买、不扣钱、奖池不变
  const poolBefore = g.lottoPublic(A).pool, coinsBefore = g.ADMSTAT.get(A).coins;
  const lim = g.lottoBuyMany(A, 10, '甲');
  assert.equal(lim.err, 'lottoLimit');
  // 失败明细说清原因：已买 15/20、还能买 5、一键 10 张超上限（不是钱不够）
  assert.deepEqual([lim.mine, lim.maxTickets, lim.remaining, lim.count, lim.cost], [15, 20, 5, 10, 500]);
  assert.equal(g.lottoPublic(A).myTickets.length, 15);
  assert.equal(g.lottoPublic(A).pool, poolBefore);
  assert.equal(g.ADMSTAT.get(A).coins, coinsBefore);
  assert.equal(g.lottoBuyMany(A, 5, '甲').ok, true); // 刚好买满 20
  assert.equal(g.lottoPublic(A).myTickets.length, 20);
  // 余额不够整批：拒绝且不扣
  g.setCoins(B, 999);
  const brk = g.lottoBuyMany(B, 20, '乙');
  assert.equal(brk.err, 'broke');
  assert.deepEqual([brk.count, brk.cost, brk.coins, brk.remaining], [20, 1000, 999, 20]);
  assert.equal(g.lottoPublic(B).myTickets.length, 0);
  assert.equal(g.ADMSTAT.get(B).coins, 999);
  assert.equal(g.lottoBuyMany(C, 5, '丙').err, 'unknown');
  // 手机批量只写一封总扣款信
  g.setCoins(B, 100000);
  assert.equal(g.lottoBuyMany(B, 5, '乙', Date.now(), true).ok, true);
  const mail = (g.GAME_MAIL.get(B) || []).filter(x => x.kind === 'deduct');
  assert.equal(mail.length, 1); assert.equal(mail[0].amt, 250); assert.equal(mail[0].what, 'lotto');
});

test('scratch bulk: settles all at once, summary totals, one payout, all-or-nothing', () => {
  const g = setup(); g.setCoins(A, 100000);
  assert.equal(g.scratchBuyMany(A, 7, '甲').err, 'bad');
  const r = g.scratchBuyMany(A, 20, '甲');
  assert.equal(r.ok, true); assert.equal(r.count, 20); assert.equal(r.totalCost, 1000);
  assert.equal(r.results.length, 20);
  let sum = 0;
  r.results.forEach(x => { assert.equal(x.cells.length, 9); sum += x.pay;
    const cnt = {}; x.cells.forEach(c => cnt[c] = (cnt[c] || 0) + 1);
    const triples = Object.keys(cnt).filter(sy => cnt[sy] >= 3);
    if (x.pay > 0) assert.deepEqual(triples, [x.win]); else assert.deepEqual(triples, []); });
  assert.equal(r.totalPay, sum);
  // 一次扣款（影子余额）+ 总奖金只发一次
  assert.equal(g.ADMSTAT.get(A).coins, 100000 - 1000 + sum);
  const pays = g.gifts.filter(x => x.to === A);
  assert.equal(pays.length, sum > 0 ? 1 : 0);
  if (sum > 0) assert.equal(pays[0].c, sum);
  // 每日次数按张数记
  assert.equal(g.GAME.get(A).betN, 20);
  // 整批当场结算不建已完成会话，免得 20 条无用记录刷盘拖慢
  assert.equal(g.GAME_SESS.size, 0);
  // 有没刮完的单张时整批拒绝
  g.setCoins(B, 100000);
  assert.equal(g.scratchBuy(B, '乙').ok, true);
  assert.equal(g.scratchBuyMany(B, 5, '乙').err, 'active');
  assert.equal(g.ADMSTAT.get(B).coins, 100000 - 50);
  // 余额不够整批：拒绝且不扣、不记次数
  g.setCoins(C, 499);
  assert.equal(g.scratchBuyMany(C, 10, '丙').err, 'broke');
  assert.equal(g.ADMSTAT.get(C).coins, 499);
  assert.equal(g.GAME.get(C).betN, 0);
  // 手机批量只写一封总扣款信
  g.setCoins(C, 100000);
  const rm = g.scratchBuyMany(C, 5, '丙', Date.now(), true);
  assert.equal(rm.ok, true);
  const mail = (g.GAME_MAIL.get(C) || []).filter(x => x.kind === 'deduct');
  assert.equal(mail.length, 1); assert.equal(mail[0].amt, 250); assert.equal(mail[0].what, 'scratch');
  // 种子化云存档只按净额结算一次（rev 只升 1），不走礼物派彩
  const D = 'dave0004';
  g.SAVE.set(D, { rev: 7, updatedAt: 0, device: 'desktop', backups: [],
    data: { fromDesktop: 1, home: { coins: 100000 }, life: {}, profile: {} } });
  g.setCoins(D, 100000);
  const rs = g.scratchBuyMany(D, 20, '丁');
  assert.equal(rs.ok, true);
  assert.equal(g.SAVE.get(D).rev, rs.totalPay === rs.totalCost ? 7 : 8);
  assert.equal(g.SAVE.get(D).data.home.coins, 100000 - rs.totalCost + rs.totalPay);
  assert.equal(g.gifts.filter(x => x.to === D).length, 0);
});

test('bulk UI: desktop + mobile buttons, trilingual, summary, danger zone untouched', () => {
  for (const src of [page, mobile]) {
    for (const t of ["t:'lottoBuyMany'", "t:'scratchBuyMany'", '一键机选买', '一键连刮', '连刮汇总',
      'Quick-pick bulk', 'Bulk scratch', 'Bulk summary', 'Zufall im Paket', 'Paket rubbeln', 'Paket-Ergebnis',
      '[5,10,20]'])
      assert.ok(src.includes(t), t);
  }
  assert.ok(server.includes("'lottoBuyMany'") && server.includes("'scratchBuyMany'"));
  assert.ok(page.includes('scratchBuyManyAct') && page.includes('GAMEUI.scratchBatch'));
  // 超上限按钮不再静默灰掉：可点、提示说清已买/还能买（桌面+手机三语）
  for (const src of [page, mobile])
    for (const t of ['还能买', '会超上限，所以没买', '不是钱不够', 'left', 'noch '])
      assert.ok(src.includes(t), t);
  assert.ok(!page.includes('mine+n>L.maxTickets;') && !mobile.includes('mine+n>maxT;'));
  assert.ok(mobile.includes('scratchBuyManyM') && mobile.includes('GS.scratchBatch'));
  // 桌面危险区调用数与既有基线一致（game.test 同款钉子）
  for (const [p, n] of [['fit(', 48], ['setBounds', 2], ['through', 20], ['poll(', 6],
    ['setInterval', 52], ['resize', 12], ['unhandledrejection', 1]])
    assert.equal(page.split(p).length - 1, n, p);
});
