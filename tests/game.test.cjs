const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8');
const admin = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');

function setup() {
  const clean = server.slice(server.indexOf('const MKT_NEWS'), server.indexOf('function mktNewsList'));
  const game = server.slice(server.indexOf('/*GAME*/'), server.indexOf('/*/GAME*/'));
  const gifts = [];
  const ctx = vm.createContext({
    console, crypto: require('node:crypto'), gifts,
    BAD: /badword/i,
    okBy: by => /^[a-z0-9]{8,40}$/i.test(by || ''),
    giftPush: (to, x) => gifts.push({ to, ...x }),
    rooms: new Map(), wss: { clients: [] }, send: () => {},
  });
  vm.runInContext(`
    class PMap extends Map { constructor() { super(); } }
    const ADMSTAT = new PMap();
    ${clean}
    ${game}
    globalThis.api = { GAME, GAME_SESS, GAME_MAIL, GAME_DUEL, ADMSTAT, MKT_NEWS, gameSteal, gameTrapBuy,
      gameStart, gameStep, gameCash, gameState, duelInvite, duelRespond, duelPick, duelExpire,
      stackMult, stackProb, ROUL_MULT, mktNewsClean };
  `, ctx);
  const api = ctx.api;
  api.setCoins = (by, coins, t = Date.now()) => api.ADMSTAT.set(by, { coins, t });
  api.gifts = gifts;
  return api;
}
const A = 'alice001', B = 'bob00002', C = 'carol003', D = 'dave0004';

test('steal: amount bounds, payout gift, debit mail, news, limits', () => {
  const g = setup(); g.setCoins(A, 100000); g.setCoins(B, 200000);
  const r = g.gameSteal(A, B, '小钳一号');
  assert.equal(r.ok, true);
  assert.ok(r.amt >= 1000 && r.amt <= 4000, '0.5%-2% of 200000: ' + r.amt);
  if (r.win) {
    assert.ok(g.gifts.some(x => x.to === A && x.c === r.amt && x.game === 1));
    assert.ok((g.GAME_MAIL.get(B) || []).some(x => x.kind === 'stolen' && x.amt === r.amt));
    assert.ok([...g.MKT_NEWS.values()].some(x => x.kind === 'steal' && x.amt === r.amt));
  } else {
    assert.equal(r.fine, r.amt * 2);
    assert.ok(g.gifts.some(x => x.to === B && x.c === r.fine));
    assert.ok((g.GAME_MAIL.get(A) || []).some(x => x.kind === 'fine' && x.amt === r.fine));
    assert.ok([...g.MKT_NEWS.values()].some(x => x.kind === 'caught' && x.amt === r.fine));
  }
  assert.equal(g.gameSteal(A, B, 'x').err, 'same'); // 同一人一天一次
  g.setCoins(C, 200000); g.setCoins(D, 200000); g.setCoins('erin0005', 200000);
  assert.equal(g.gameSteal(A, C, 'x').ok, true);
  assert.equal(g.gameSteal(A, D, 'x').ok, true);
  assert.equal(g.gameSteal(A, 'erin0005', 'x').err, 'limit'); // 每天最多 3 次
});

test('steal: poor/unknown/broke protection and stolen cap', () => {
  const g = setup(); g.setCoins(A, 100000); g.setCoins(B, 500);
  assert.equal(g.gameSteal(A, B, 'x').err, 'poor');
  assert.equal(g.gameSteal(A, C, 'x').err, 'unknown'); // 没上报余额不能偷
  g.setCoins(B, 1000000); g.setCoins(A, 100);
  assert.equal(g.gameSteal(A, B, 'x').err, 'broke'); // 赔不起双倍
  // 被偷者每天最多被偷 3 次
  const h = setup(); h.setCoins(B, 500000);
  for (const u of [A, C, D]) { h.setCoins(u, 100000); assert.equal(h.gameSteal(u, B, 'x').ok, true); }
  h.setCoins('erin0005', 100000);
  assert.equal(h.gameSteal('erin0005', B, 'x').err, 'protected');
});

test('steal success rate about 60%, trap drops it', () => {
  const run = trap => {
    const g = setup(); let wins = 0; const n = 300;
    for (let i = 0; i < n; i++) {
      const thief = 'thief' + String(i).padStart(4, '0'), victim = 'victim' + String(i).padStart(4, '0');
      g.setCoins(thief, 100000); g.setCoins(victim, 100000);
      if (trap) { const t = g.gameTrapBuy(victim); assert.equal(t.ok, true); }
      if (g.gameSteal(thief, victim, 'x').win) wins++;
    }
    return wins / n;
  };
  const plain = run(false), trapped = run(true);
  assert.ok(plain > .5 && plain < .7, 'plain ' + plain);
  assert.ok(trapped > .25 && trapped < .45, 'trapped ' + trapped);
});

test('trap: cost deducted from shadow balance, extends 7 days', () => {
  const g = setup(); g.setCoins(A, 10000);
  const now = Date.now(), r = g.gameTrapBuy(A, now);
  assert.equal(r.ok, true); assert.equal(r.cost, 2000);
  assert.ok(Math.abs(r.trapUntil - (now + 7 * 864e5)) < 1000);
  assert.equal(g.ADMSTAT.get(A).coins, 8000);
  g.setCoins(B, 100);
  assert.equal(g.gameTrapBuy(B).err, 'broke');
});

test('roulette: server layout hidden, cash out pays once, bust loses', () => {
  const g = setup(); g.setCoins(A, 100000);
  assert.equal(g.gameStart(A, 'roulette', 5).err, 'bet');
  assert.equal(g.gameStart(A, 'roulette', 100001).err, 'bet');
  const r = g.gameStart(A, 'roulette', 1000);
  assert.equal(r.ok, true);
  assert.equal(r.sess.bombs, undefined); // 炸弹位置不下发
  assert.equal(g.gameStart(A, 'stack', 100).err, 'active'); // 同时只能一局
  const sess = g.GAME_SESS.get(r.sess.sid);
  assert.equal(sess.bombs.length, 2);
  const safe = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(i => !sess.bombs.includes(i));
  let step = g.gameStep(A, r.sess.sid, safe[0]);
  assert.equal(step.sess.mult, 1.2);
  step = g.gameStep(A, r.sess.sid, safe[1]);
  assert.equal(step.sess.mult, 1.6);
  const cash = g.gameCash(A, r.sess.sid, '小钳一号');
  assert.equal(cash.sess.pay, 1600);
  assert.equal(g.gifts.filter(x => x.to === A && x.c === 1600).length, 1);
  const again = g.gameCash(A, r.sess.sid, '小钳一号'); // 重复收手不重复发钱
  assert.equal(again.sess.pay, 1600);
  assert.equal(g.gifts.filter(x => x.to === A && x.c === 1600).length, 1);
  // 炸弹
  g.setCoins(B, 100000);
  const r2 = g.gameStart(B, 'roulette', 500);
  const s2 = g.GAME_SESS.get(r2.sess.sid);
  const boom = g.gameStep(B, r2.sess.sid, s2.bombs[0]);
  assert.equal(boom.sess.bust, 1); assert.equal(boom.sess.pay, 0);
  assert.deepEqual([...boom.sess.bombs].sort(), [...s2.bombs].sort()); // 结束后才揭晓
});

test('stack: collapse layer hidden, multiplier grows, cash/bust settle', () => {
  const g = setup();
  assert.ok(g.stackProb(1) < g.stackProb(6) && g.stackProb(6) < g.stackProb(12));
  assert.ok(g.stackMult(1) > 1 && g.stackMult(5) > g.stackMult(3));
  g.setCoins(A, 100000);
  const r = g.gameStart(A, 'stack', 1000);
  assert.equal(r.sess.collapse, undefined);
  const sess = g.GAME_SESS.get(r.sess.sid);
  if (sess.collapse > 1) {
    const step = g.gameStep(A, r.sess.sid);
    assert.equal(step.sess.level, 1);
    const cash = g.gameCash(A, r.sess.sid, 'x');
    assert.equal(cash.sess.pay, Math.floor(1000 * g.stackMult(1)));
  } else {
    const step = g.gameStep(A, r.sess.sid);
    assert.equal(step.sess.bust, 1); assert.equal(step.sess.pay, 0);
  }
  // 强制塌层验证
  g.setCoins(B, 100000);
  const r2 = g.gameStart(B, 'stack', 2000);
  g.GAME_SESS.get(r2.sess.sid).collapse = 2;
  assert.equal(g.gameStep(B, r2.sess.sid).sess.level, 1);
  const bust = g.gameStep(B, r2.sess.sid);
  assert.equal(bust.sess.bust, 1); assert.equal(bust.sess.pay, 0);
});

test('expired session auto-cashes or refunds, big win hits gazette', () => {
  const g = setup(); g.setCoins(A, 1000000);
  const t0 = Date.now();
  const r = g.gameStart(A, 'roulette', 100000, t0);
  const sess = g.GAME_SESS.get(r.sess.sid);
  const safe = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(i => !sess.bombs.includes(i));
  g.gameStep(A, r.sess.sid, safe[0], 'x', t0);
  g.gameStep(A, r.sess.sid, safe[1], 'x', t0);
  g.gameStep(A, r.sess.sid, safe[2], 'x', t0);
  const st = g.gameState(A, t0 + 31 * 60000); // 过期自动按 ×2.2 结算
  assert.equal(st.sess, null);
  assert.ok(g.gifts.some(x => x.to === A && x.c === 220000));
  assert.ok([...g.MKT_NEWS.values()].some(x => x.kind === 'roulette' && x.amt === 120000));
  // 没动过过期退押注
  g.setCoins(B, 50000);
  const r2 = g.gameStart(B, 'stack', 5000, t0);
  g.gameState(B, t0 + 31 * 60000);
  assert.ok(g.gifts.some(x => x.to === B && x.c === 5000));
});

test('duel: invite/decline refunds, accept deducts both, picks hidden', () => {
  const g = setup(); g.setCoins(A, 100000); g.setCoins(B, 100000);
  const inv = g.duelInvite(A, B, 1000, '甲', '乙');
  assert.equal(inv.ok, true);
  assert.equal(g.ADMSTAT.get(A).coins, 99000);
  assert.ok((g.GAME_MAIL.get(B) || []).some(x => x.kind === 'duelInvite'));
  assert.equal(g.duelInvite(A, C, 100, '甲', '丙').err, 'active');
  const dec = g.duelRespond(B, inv.duel.did, false, '乙');
  assert.equal(dec.ok, true);
  assert.ok(g.gifts.some(x => x.to === A && x.c === 1000)); // 拒绝全额退
  const inv2 = g.duelInvite(A, B, 2000, '甲', '乙');
  const acc = g.duelRespond(B, inv2.duel.did, true, '乙');
  assert.equal(acc.ok, true);
  assert.equal(g.ADMSTAT.get(B).coins, 98000);
  const pick = g.duelPick(A, inv2.duel.did, 1, '甲'); // 石头
  assert.equal(pick.duel.iPicked, true);
  assert.equal(g.duelPick(A, inv2.duel.did, 2, '甲').err, 'picked'); // 不能改拳
  const viewB = g.gameState(B).duel;
  assert.equal(viewB.opPicked, true);
  assert.equal(viewB.last, null); // 对方出什么看不到
});

test('duel: best of 3, winner takes pot minus 5%, big duel hits gazette', () => {
  const g = setup(); g.setCoins(A, 1000000); g.setCoins(B, 1000000);
  const inv = g.duelInvite(A, B, 50000, '甲', '乙');
  g.duelRespond(B, inv.duel.did, true, '乙');
  // 甲石头赢乙剪刀，两局结束
  g.duelPick(A, inv.duel.did, 1, '甲'); let r = g.duelPick(B, inv.duel.did, 2, '乙');
  assert.deepEqual([...r.duel.score], [0, 1]); // 乙视角
  g.duelPick(A, inv.duel.did, 3, '甲'); r = g.duelPick(B, inv.duel.did, 3, '乙'); // 平局
  assert.equal(r.duel.status, 'play');
  g.duelPick(A, inv.duel.did, 1, '甲'); r = g.duelPick(B, inv.duel.did, 2, '乙');
  assert.equal(r.duel.status, 'done'); assert.equal(r.duel.winner, 'op');
  assert.equal(r.duel.pay, 95000); // 100000 总池扣 5%
  assert.ok(g.gifts.some(x => x.to === A && x.c === 95000));
  assert.ok([...g.MKT_NEWS.values()].some(x => x.kind === 'duel' && x.amt === 45000));
  assert.ok((g.GAME_MAIL.get(B) || []).some(x => x.kind === 'duelLost'));
});

test('duel: invite timeout refunds, round timeout picker wins', () => {
  const g = setup(); g.setCoins(A, 100000); g.setCoins(B, 100000);
  const t0 = Date.now();
  const inv = g.duelInvite(A, B, 3000, '甲', '乙', t0);
  g.duelExpire(t0 + 11 * 60000);
  assert.ok(g.gifts.some(x => x.to === A && x.c === 3000));
  const inv2 = g.duelInvite(A, B, 4000, '甲', '乙', t0);
  g.duelRespond(B, inv2.duel.did, true, '乙', t0);
  g.duelPick(A, inv2.duel.did, 1, '甲', t0);
  g.duelExpire(t0 + 4 * 60000); // 乙超时不出，甲赢
  assert.ok(g.gifts.some(x => x.to === A && x.c === 7600));
});

test('client: four trilingual fold blocks, handlers, danger counts', () => {
  for (const t of ['🥷 偷贝壳', '🐚 轮盘开贝壳', '🦀 叠叠乐', '✊ 朋友对赌',
    'Steal shells', 'Shell roulette', 'Crab stack', 'Friend duel',
    'Muscheln klauen', 'Muschel-Roulette', 'Krabbenstapel', 'Freundesduell'])
    assert.ok(page.includes(t), t);
  for (const t of ["t:'gameSteal'", "t:'gameTrap'", "t:'gameStart'", "t:'gameStep'", "t:'gameCash'",
    "t:'duelInvite'", "t:'duelRespond'", "t:'duelPick'", "t:'gameMail'", 'gameView(body)'])
    assert.ok(page.includes(t), t);
  for (const t of ['gameSteal', 'gameTrap', 'gameStart', 'gameStep', 'gameCash', 'duelInvite', 'duelRespond', 'duelPick'])
    assert.ok(server.includes("'" + t + "'"), t);
  assert.ok(server.includes('MKT_GAME_KINDS.includes(m.kind)')); // 小游戏通告防伪造
  assert.ok(admin.includes('duel') && admin.includes('偷贝壳被抓'));
  const seg = page.slice(page.indexOf('/* ---------- 小游戏'), page.indexOf('function lifeMarketSetEnabled'));
  assert.doesNotMatch(seg, /clawd/i);
  for (const [p, n] of [['fit(', 40], ['setBounds', 2], ['through', 19], ['poll(', 5],
    ['setInterval', 50], ['resize', 9], ['unhandledrejection', 0]])
    assert.equal(page.split(p).length - 1, n, p);
});
