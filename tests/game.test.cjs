const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8').replace(/\r\n/g, '\n'); // Windows 检出可能是 CRLF，下面的断言按 LF 写
const admin = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');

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
    globalThis.api = { GAME, GAME_SESS, GAME_MAIL, GAME_DUEL, LOTTO, ADMSTAT, MKT_NEWS,
      gameStart, gameStep, gameCash, gameState, gameRetire,
      lottoBuy, lottoEnsure, lottoSettle, lottoPublic, lottoPeriod, lottoNumsOK, scratchBuy, scratchClaim, scratchRoll, SCRATCH_COST, SCRATCH_SYMBOLS, SCRATCH_NEWS_MIN,
      LOTTO_MS, LOTTO_COST, LOTTO_SEED, LOTTO_PRIZES, ROUL_MULT, mktNewsClean };
  `, ctx);
  const api = ctx.api;
  api.setCoins = (by, coins, t = Date.now()) => api.ADMSTAT.set(by, { coins, t });
  api.gifts = gifts;
  return api;
}
const A = 'alice001', B = 'bob00002', C = 'carol003', D = 'dave0004';

test('roulette kept: server layout hidden, cash out pays once, bust loses', () => {
  const g = setup(); g.setCoins(A, 100000);
  assert.equal(g.gameStart(A, 'roulette', 5).err, 'bet');
  assert.equal(g.gameStart(A, 'roulette', 100001).err, 'bet');
  const r = g.gameStart(A, 'roulette', 1000);
  assert.equal(r.ok, true);
  assert.equal(r.sess.bombs, undefined); // 炸弹位置不下发
  assert.equal(g.gameStart(A, 'roulette', 100).err, 'active'); // 同时只能一局
  const sess = g.GAME_SESS.get(r.sess.sid);
  assert.equal(sess.bombs.length, 2);
  const safe = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(i => !sess.bombs.includes(i));
  let step = g.gameStep(A, r.sess.sid, safe[0]);
  assert.equal(step.sess.mult, 1.25);
  step = g.gameStep(A, r.sess.sid, safe[1]);
  assert.equal(step.sess.mult, 1.65);
  const cash = g.gameCash(A, r.sess.sid, '小钳一号');
  assert.equal(cash.sess.pay, 1650);
  assert.equal(g.gifts.filter(x => x.to === A && x.c === 1650).length, 1);
  const again = g.gameCash(A, r.sess.sid, '小钳一号'); // 重复收手不重复发钱
  assert.equal(again.sess.pay, 1650);
  assert.equal(g.gifts.filter(x => x.to === A && x.c === 1650).length, 1);
  g.setCoins(B, 100000);
  const r2 = g.gameStart(B, 'roulette', 500);
  const s2 = g.GAME_SESS.get(r2.sess.sid);
  const boom = g.gameStep(B, r2.sess.sid, s2.bombs[0]);
  assert.equal(boom.sess.bust, 1); assert.equal(boom.sess.pay, 0);
  assert.deepEqual([...boom.sess.bombs].sort(), [...s2.bombs].sort()); // 结束后才揭晓
});

test('roulette expired session auto-cashes or refunds, big win hits gazette', () => {
  const g = setup(); g.setCoins(A, 1000000);
  const t0 = Date.now();
  const r = g.gameStart(A, 'roulette', 100000, t0);
  const sess = g.GAME_SESS.get(r.sess.sid);
  const safe = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(i => !sess.bombs.includes(i));
  g.gameStep(A, r.sess.sid, safe[0], 'x', t0);
  g.gameStep(A, r.sess.sid, safe[1], 'x', t0);
  g.gameStep(A, r.sess.sid, safe[2], 'x', t0);
  const st = g.gameState(A, t0 + 31 * 60000); // 过期自动按 ×2.3 结算
  assert.equal(st.sess, null);
  assert.ok(g.gifts.some(x => x.to === A && x.c === 229999));
  assert.ok([...g.MKT_NEWS.values()].some(x => x.kind === 'roulette' && x.amt === 129999));
  g.setCoins(B, 50000);
  g.gameStart(B, 'roulette', 5000, t0);
  g.gameState(B, t0 + 31 * 60000); // 没动过过期退押注
  assert.ok(g.gifts.some(x => x.to === B && x.c === 5000));
});

test('retired games: new stack/duel/steal rejected, in-progress refunded once', () => {
  const g = setup(); g.setCoins(A, 100000); g.setCoins(B, 100000);
  assert.equal(g.gameStart(A, 'stack', 1000).err, 'retired'); // 叠叠乐拒绝新局
  // 进行中的叠叠乐：全额退押注 + 信箱通知，重复清理不重复退
  g.GAME_SESS.set('stacksess1', { sid: 'stacksess1', by: A, kind: 'stack', bet: 7000, level: 3, done: 0, at: Date.now(), exp: Date.now() + 60000 });
  // 进行中的对赌（双方都押了）：双方全额退
  g.GAME_DUEL.set('duel00001', { did: 'duel00001', a: A, b: B, bet: 4000, status: 'play', accepted: 1, at: Date.now(), exp: Date.now() + 60000 });
  // 没被接受的对赌邀请：只退邀请方
  g.GAME_DUEL.set('duel00002', { did: 'duel00002', a: C, b: D, bet: 2500, status: 'invite', accepted: 0, at: Date.now(), exp: Date.now() + 60000 });
  // 未用完的陷阱：退购买价
  g.GAME.set(B, { day: '2026-12-17', betN: 0, trapUntil: Date.now() + 864e5 });
  g.gameRetire();
  assert.ok(g.gifts.some(x => x.to === A && x.c === 7000));
  assert.ok(g.gifts.some(x => x.to === A && x.c === 4000));
  assert.ok(g.gifts.some(x => x.to === B && x.c === 4000));
  assert.ok(g.gifts.some(x => x.to === C && x.c === 2500));
  assert.ok(!g.gifts.some(x => x.to === D));
  assert.ok(g.gifts.some(x => x.to === B && x.c === 2000)); // 陷阱退款
  assert.ok((g.GAME_MAIL.get(A) || []).filter(x => x.kind === 'refund').length >= 2);
  const n = g.gifts.length;
  g.gameRetire(); g.gameState(A); // 幂等
  assert.equal(g.gifts.length, n);
  // 服务器已无偷/对赌/叠叠乐入口函数，旧消息在 handler 里统一 retired
  assert.ok(!server.includes('function gameSteal') && !server.includes('function duelInvite') && !server.includes('function stackMult'));
  assert.match(server, /\['gameSteal', 'gameTrap', 'duelInvite', 'duelRespond', 'duelPick'\][^\n]*retired/);
});

test('lotto: buy validation, auto pick, pool grows, per-user cap, balance', () => {
  const g = setup(); g.setCoins(A, 100000);
  assert.equal(g.LOTTO_MS, 2 * 3600e3); // 每 2 小时开奖
  assert.equal(g.lottoNumsOK([1, 2, 3, 4, 5, 6]), true);
  assert.equal(g.lottoNumsOK([1, 1, 2, 3, 4, 5]), false);
  assert.equal(g.lottoNumsOK([0, 2, 3, 4, 5, 31]), false);
  assert.equal(g.lottoBuy(A, [1, 2, 3], '甲').err, 'nums');
  assert.equal(g.lottoBuy(A, [1, 1, 2, 3, 4, 5], '甲').err, 'nums');
  const before = g.lottoPublic(A);
  assert.equal(before.pool, g.LOTTO_SEED);
  assert.equal(before.drawAt, (before.period + 1) * g.LOTTO_MS);
  const r = g.lottoBuy(A, [30, 5, 12, 1, 22, 9], '甲');
  assert.equal(r.ok, true);
  assert.deepEqual([...r.nums], [1, 5, 9, 12, 22, 30]); // 排序存
  assert.equal(r.lotto.pool, g.LOTTO_SEED + 50); // 票钱进奖池
  assert.equal(g.ADMSTAT.get(A).coins, 100000 - 50); // 影子余额扣票价
  const auto = g.lottoBuy(A, null, '甲'); // 机选
  assert.equal(auto.ok, true); assert.equal(g.lottoNumsOK(auto.nums), true);
  assert.equal(auto.lotto.myTickets.length, 2);
  assert.equal(auto.lotto.ticketN, 2);
  g.setCoins(B, 49);
  assert.equal(g.lottoBuy(B, [1, 2, 3, 4, 5, 6], '乙').err, 'broke');
  assert.equal(g.lottoBuy(C, [1, 2, 3, 4, 5, 6], '丙').err, 'unknown'); // 没上报余额不能买
  for (let i = 0; i < 48; i++) assert.equal(g.lottoBuy(A, null, '甲').ok, true);
  assert.equal(g.lottoPublic(A).myCount, 50); // 每人每期张数不限，买过旧上限 20 照常能买
  assert.equal(g.lottoBuy(A, null, '甲').ok, true);
});

test('lotto settle: match 3/4/5 fixed prizes, mailbox, rollover with seed top-up', () => {
  const g = setup();
  const st = { period: 100, pool: 25000, last: null, tickets: [
    { by: A, name: '甲', nums: [1, 2, 3, 10, 11, 12] },   // 中 3
    { by: B, name: '乙', nums: [1, 2, 3, 4, 11, 12] },    // 中 4
    { by: C, name: '丙', nums: [1, 2, 3, 4, 5, 12] },     // 中 5
    { by: D, name: '丁', nums: [7, 8, 9, 10, 11, 12] },   // 中 0
  ] };
  g.lottoSettle(st, [1, 2, 3, 4, 5, 6]);
  assert.ok(g.gifts.some(x => x.to === A && x.c === 150));
  assert.ok(g.gifts.some(x => x.to === B && x.c === 1500));
  assert.ok(g.gifts.some(x => x.to === C && x.c === 15000));
  assert.ok(!g.gifts.some(x => x.to === D));
  assert.ok((g.GAME_MAIL.get(C) || []).some(x => x.kind === 'lottoWin' && x.match === 5 && x.amt === 15000)); // 离线中奖进信箱
  assert.ok([...g.MKT_NEWS.values()].some(x => x.kind === 'lotto' && x.amt === 15000)); // 大奖上小报
  assert.deepEqual([...st.last.nums], [1, 2, 3, 4, 5, 6]);
  assert.equal(st.tickets.length, 0);
  assert.equal(st.pool, g.LOTTO_SEED); // 25000-16650=8350，系统补种子到 25000
});

test('lotto settle: jackpot split, cap, excess rolls over', () => {
  const g = setup();
  const st = { period: 101, pool: 3000000, last: null, tickets: [
    { by: A, name: '甲', nums: [1, 2, 3, 4, 5, 6] },
    { by: B, name: '乙', nums: [6, 5, 4, 3, 2, 1] },
    { by: C, name: '丙', nums: [1, 2, 3, 10, 11, 12] }, // 中 3，固定奖先扣
  ] };
  g.lottoSettle(st, [1, 2, 3, 4, 5, 6]);
  assert.ok(g.gifts.some(x => x.to === C && x.c === 150));
  // 大奖封顶 100 万，两人平分各 50 万
  assert.ok(g.gifts.some(x => x.to === A && x.c === 500000));
  assert.ok(g.gifts.some(x => x.to === B && x.c === 500000));
  assert.ok((g.GAME_MAIL.get(A) || []).some(x => x.kind === 'lottoWin' && x.match === 6));
  assert.equal(st.pool, 3000000 - 150 - 1000000); // 超出封顶的滚入下期
  // 没人中大奖：奖池扣固定奖后滚存
  const h = setup();
  const st2 = { period: 102, pool: 200000, last: null, tickets: [{ by: A, name: '甲', nums: [1, 2, 3, 10, 11, 12] }] };
  h.lottoSettle(st2, [1, 2, 3, 4, 5, 6]);
  assert.equal(st2.pool, 200000 - 150);
});

test('lotto ensure: draws at period boundary, tickets cleared, last shown', () => {
  const g = setup(); g.setCoins(A, 100000);
  const t0 = g.LOTTO_MS * 5000 + 1000; // 某一期刚开始
  const r = g.lottoBuy(A, [1, 2, 3, 4, 5, 6], '甲', t0);
  assert.equal(r.ok, true);
  assert.equal(r.lotto.period, 5000);
  const after = g.lottoPublic(A, t0 + g.LOTTO_MS); // 下一期：已开奖
  assert.equal(after.period, 5001);
  assert.equal(after.myTickets.length, 0);
  assert.equal(after.last.period, 5000);
  assert.equal(after.last.nums.length, 6);
  assert.equal(g.lottoNumsOK(after.last.nums), true);
  assert.ok(after.pool >= g.LOTTO_SEED);
  const again = g.lottoPublic(A, t0 + g.LOTTO_MS + 1000); // 不重复开奖
  assert.deepEqual([...again.last.nums], [...after.last.nums]);
});

test('client: Shell Street folds (stocks/news/roulette/lotto), trilingual, not on plaza', () => {
  for (const t of ['🎟️ 彩票', '🐚 轮盘开贝壳', 'Lottery', 'Shell roulette', 'Lotterie', 'Muschel-Roulette',
    '每 2 小时开一次奖', 'Draws every 2 hours', 'Ziehung alle 2 Stunden', '机选', 'Quick pick', 'Zufall'])
    assert.ok(page.includes(t), t);
  for (const t of ["t:'lottoBuy'", "t:'gameStart'", "t:'gameStep'", "t:'gameCash'", "t:'gameMail'", 'gameView(body)'])
    assert.ok(page.includes(t), t);
  const marketSeg = page.slice(page.indexOf('function lifeMarketView'), page.indexOf('function buildHome'));
  assert.ok(marketSeg.includes('gameView(body)')); // 轮盘+彩票收在贝壳街里
  assert.ok(!page.includes('gameView(castle)')); // 不去沙滩页
  for (const t of ['🐚 贝壳街', '🐚 Shell Street', '🐚 Muschelstraße', "gameFold('stocks'", "gameFold('news'", "gameFold('roulette'", "gameFold('lotto'"])
    assert.ok(page.includes(t), t);
  const order = ["gameFold('stocks'", "gameFold('news'", 'gameView(body)'].map(t => marketSeg.indexOf(t));
  assert.ok(order[0] >= 0 && order[0] < order[1] && order[1] < order[2]); // 股票→小报→轮盘/彩票
  assert.ok(!page.includes("gameFold('steal'") && !page.includes("gameFold('stack'") && !page.includes("gameFold('duel'"));
  assert.ok(!page.includes("t:'gameSteal'") && !page.includes("t:'duelInvite'"));
  for (const t of ['gameStart', 'gameStep', 'gameCash', 'lottoBuy'])
    assert.ok(server.includes("'" + t + "'"), t);
  assert.ok(server.includes('MKT_GAME_KINDS.includes(m.kind)')); // 小游戏通告防伪造
  assert.ok(admin.includes('lotto') && admin.includes('彩票中') && admin.includes('刮刮乐刮出三个'));
  assert.ok(!admin.includes('偷贝壳被抓'));
  const seg = page.slice(page.indexOf('/* ---------- 小游戏'), page.indexOf('function lifeMarketSetEnabled'));
  assert.doesNotMatch(seg.replaceAll('clawd-fold', ''), /clawd/i); // clawd-fold 只是内部存档键，不可见
  // 五块默认折叠、状态持久化、进行中自动展开
  assert.ok(!page.includes("key==='stocks'||key==='news'"));
  assert.ok(page.includes("saved['mkt-'+key]===true"));
  assert.ok(page.includes("o['mkt-'+key]=d.open;store.set('clawd-fold',o)"));
  assert.ok(page.includes("GAMEUI.open[key]??(active||"));
  for (const [p, n] of [['fit(', 48], ['setBounds', 2], ['through', 20], ['poll(', 6],
    ['setInterval', 52], ['resize', 12], ['unhandledrejection', 1]])
    assert.equal(page.split(p).length - 1, n, p);
});

test('lotto announce: draw numbers + all winners match>=3 to gazette, aggregated', () => {
  const g = setup();
  const st = { period: 200, pool: 25000, last: null, tickets: [
    { by: A, name: '甲', nums: [1, 2, 3, 10, 11, 12] },
    { by: A, name: '甲', nums: [1, 2, 3, 4, 11, 12] },
    { by: B, name: '乙', nums: [7, 8, 9, 10, 11, 12] },
  ] };
  g.lottoSettle(st, [1, 2, 3, 4, 5, 6], 1700000000000);
  const news = [...g.MKT_NEWS.values()];
  const draw = news.find(x => x.kind === 'lottoDraw');
  assert.ok(draw); assert.deepEqual([...draw.nums], [1, 2, 3, 4, 5, 6]); assert.equal(draw.amt, 25000);
  const wins = news.filter(x => x.kind === 'lotto');
  assert.equal(wins.length, 1); // 甲两张合并一条，乙没中不报
  assert.equal(wins[0].name, '甲'); assert.equal(wins[0].amt, 1650); assert.equal(wins[0].match, 4);
  assert.deepEqual([...wins[0].nums], [1, 2, 3, 4, 5, 6]);
  assert.equal(st.last.winners.length, 2); // 离线上期名单含中 3
  assert.ok(st.last.winners.some(w => w.match === 3 && w.amt === 150));
  // 清洗：没号码的开奖通告不收；小额中奖通告收
  assert.equal(g.mktNewsClean({ kind: 'lottoDraw', stock: 'game', amt: 25000 }), null);
  assert.ok(g.mktNewsClean({ kind: 'lotto', stock: 'game', amt: 150, match: 3, nums: [1,2,3,4,5,6] }));
  assert.ok(page.includes("kind==='lottoDraw'") && page.includes('彩票开奖') && page.includes('上期中奖'));
  assert.ok(!page.includes('filter(x=>x.match>=5)')); // 上期名单不再只显中5+
});

test('scratch classic: 50 a card, 9 cells, three of a kind pays on the spot, EV ~37.7, win rate ~40%', () => {
  const g = setup(); g.setCoins(A, 100000);
  assert.equal(g.SCRATCH_COST, 50); assert.equal(g.LOTTO_COST, 50);
  const ev = g.SCRATCH_SYMBOLS.reduce((s, [, amt, p]) => s + amt * p / 10000, 0);
  assert.ok(ev > 37 && ev < 38.5, 'EV ' + ev); // 期望约 37.725，票价 50
  const wr = g.SCRATCH_SYMBOLS.reduce((s, [, , p]) => s + p, 0) / 10000;
  assert.ok(wr > 0.39 && wr < 0.41, 'win rate ' + wr); // 中奖率约 40%
  assert.deepEqual([...g.SCRATCH_SYMBOLS.slice(0, 2).map(x => x[2])], [5, 20]); // 大奖概率没动
  const prizeOf = Object.fromEntries(g.SCRATCH_SYMBOLS.map(([sym, amt]) => [sym, amt]));
  let wins = 0, paid = 0;
  for (let i = 0; i < 3000; i++) { const r = g.scratchRoll();
    assert.equal(r.cells.length, 9);
    const cnt = {}; r.cells.forEach(c => cnt[c] = (cnt[c] || 0) + 1);
    const triples = Object.keys(cnt).filter(sy => cnt[sy] >= 3);
    if (r.win) { wins++; paid += r.pay;
      assert.deepEqual(triples, [r.win]); // 正好一个三连
      assert.equal(cnt[r.win], 3); assert.equal(r.pay, prizeOf[r.win]);
    } else { assert.deepEqual(triples, []); assert.equal(r.pay, 0); } }
  assert.ok(wins / 3000 > 0.33 && wins / 3000 < 0.47, 'win rate ' + wins / 3000);
  const r = g.scratchBuy(A, '甲');
  assert.equal(r.ok, true); assert.equal(r.scratch.cells.length, 9); assert.equal(r.scratch.scratchColl, undefined);
  assert.equal(g.scratchBuy(A, '甲').err, 'active'); // 一次一张
  const sess = g.GAME_SESS.get(r.scratch.sid);
  const c1 = g.scratchClaim(A, r.scratch.sid, '甲');
  assert.equal(c1.scratch.done, 1); assert.equal(c1.scratch.pay, sess.pay); // 当场派彩
  assert.equal(g.gifts.filter(x => x.to === A && x.c === sess.pay).length, sess.pay > 0 ? 1 : 0);
  const giftN = g.gifts.filter(x => x.to === A).length;
  g.scratchClaim(A, r.scratch.sid, '甲'); // 重复领不重复派
  assert.equal(g.gifts.filter(x => x.to === A).length, giftN);
  // 大奖上小报：造一张 ⭐ 中奖卡结算
  g.setCoins(B, 100000);
  const rb = g.scratchBuy(B, '乙'); const sb = g.GAME_SESS.get(rb.scratch.sid);
  sb.cells = ['⭐','⭐','⭐','🦀','🐚','🦐','🐙','🐟','🦀']; sb.win = '⭐'; sb.pay = 1500;
  g.scratchClaim(B, rb.scratch.sid, '乙');
  const news = [...g.MKT_NEWS.values()].filter(x => x.kind === 'scratch');
  assert.equal(news.length, 1); assert.equal(news[0].amt, 1500); assert.equal(news[0].sym, '⭐'); assert.equal(news[0].name, '乙');
  assert.ok(g.gifts.some(x => x.to === B && x.c === 1500));
  // 小奖不上小报
  g.setCoins(C, 100000);
  const rc = g.scratchBuy(C, '丙'); const sc2 = g.GAME_SESS.get(rc.scratch.sid);
  sc2.cells = ['🐟','🐟','🐟','🦀','🐚','🦐','🐙','⭐','🦀']; sc2.win = '🐟'; sc2.pay = 40;
  g.scratchClaim(C, rc.scratch.sid, '丙');
  assert.equal([...g.MKT_NEWS.values()].filter(x => x.kind === 'scratch').length, 1);
  // 彩票开奖不再碰刮刮乐（无收集册结算）
  const st = { period: 300, pool: 25000, last: null, tickets: [] };
  g.lottoSettle(st, [1, 2, 3, 4, 5, 6], 1700000000000);
  assert.equal(st.last.winners.length, 0);
  assert.ok([...g.MKT_NEWS.values()].some(x => x.kind === 'lottoDraw')); // 开奖通告保留
  assert.ok(page.includes('🎫 刮刮乐') && page.includes('三个一样的图案') && page.includes('scratch-coat') && page.includes("t:'scratchBuy'"));
  assert.ok(!page.includes('收集册') && !server.includes('收集册') && !admin.includes('收集册'));
  assert.ok(server.includes("'scratchBuy'") && server.includes("'scratchClaim'"));
});

test('mobile bets write a deduct mail for the desktop, desktop bets do not', () => {
  const g = setup(); g.setCoins(A, 100000);
  const r = g.gameStart(A, 'roulette', 1000, Date.now(), true);
  assert.equal(r.ok, true);
  let mail = g.GAME_MAIL.get(A) || [];
  assert.equal(mail.filter(x => x.kind === 'deduct' && x.amt === 1000 && x.what === 'roulette').length, 1);
  assert.equal(g.gameState(A).coins, 99000); // 影子余额已扣，手机连刷会被拦
  const sc = g.scratchBuy(A, '小钳', Date.now(), true);
  assert.equal(sc.ok, true);
  const lo = g.lottoBuy(A, [1, 2, 3, 4, 5, 6], '小钳', Date.now(), true);
  assert.equal(lo.ok, true);
  mail = g.GAME_MAIL.get(A) || [];
  assert.deepEqual([...mail.filter(x => x.kind === 'deduct').map(x => x.amt)], [1000, 50, 50]);
  // 桌面下注不发扣款信（本地已扣）
  g.setCoins(B, 100000);
  assert.equal(g.scratchBuy(B, '小钳').ok, true);
  assert.equal((g.GAME_MAIL.get(B) || []).filter(x => x.kind === 'deduct').length, 0);
  // 服务器放行手机游戏、但信箱只给电脑
  assert.match(server, /c\.mob && \['gameMail', 'gameMailAck'\]/);
  assert.doesNotMatch(server, /if \(c\.mob \|\| !by\) return no\('bad'\);\n      const name = gameName/);
  // 桌面拉信箱应用 deduct
  assert.match(page, /x\.kind==='deduct'/);
});

test('client: roulette desync resyncs instead of sticking', () => {
  // 开始/开壳/收手失败或断线后拉最新状态；过期局打开界面自动同步
  assert.ok(page.includes("t:'gameStart',kind:'roulette',bet});if(!r?.ok){GAMEUI.msg=gameErr(r?.err);gameStateFetch();return}"));
  assert.ok(page.includes("t:'gameStep',sid:s.sid,cell:i});\n   if(!r?.ok){GAMEUI.msg=gameErr(r?.err);gameStateFetch();return}"));
  assert.ok(page.includes("t:'gameCash',sid:s.sid});\n  if(!r?.ok){GAMEUI.msg=gameErr(r?.err);gameStateFetch();return}"));
  assert.ok(page.includes('GAMEUI.sess.exp&&Date.now()>GAMEUI.sess.exp'));
});
