const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

function setup() {
  const clean = server.slice(server.indexOf('const MKT_NEWS'), server.indexOf('function mktNewsList'));
  const body = server.slice(server.indexOf('/*SAVE*/'), server.indexOf('/*/GAME*/'));
  const gifts = [], sent = [];
  const ctx = vm.createContext({
    console, crypto: require('node:crypto'), gifts, sent,
    BAD: /badword/i,
    giftPush: (to, x) => gifts.push({ to, ...x }),
    rooms: new Map(), wss: { clients: [] }, PERSIST: true,
    persistRecord: () => Promise.resolve(),
    send: (ws, m) => sent.push(m),
  });
  vm.runInContext(`
    class PMap extends Map { constructor() { super(); } }
    const ADMSTAT = new PMap();
    ${clean}
    ${body}
    globalThis.api = { SAVE, GAME_MAIL, ADMSTAT, saveCommit, savePublic, saveRecord, saveCleanData,
      gameStart, gameCash, scratchBuy, scratchClaim, lottoBuy, gameState, GAME_SESS };
  `, ctx);
  ctx.api.gifts = gifts; ctx.api.sent = sent;
  return ctx.api;
}
const A = 'alice001';
const data = coins => ({ v: 1, home: { coins, pocket: 50, pocketLog: [] }, life: { on: true, market: { pos: {}, lev: [] } },
  profile: { pname: '小钳', pers: 'friendly' }, hist: [{ role: 'user', content: 'hi' }], mom: [], friends: {}, plaza: [], fond: {} });

test('cloud save CAS: stale writer is rejected with current version, backups kept', () => {
  const g = setup();
  assert.equal(g.savePublic(A).exists, false);
  const r1 = g.saveCommit(A, data(1000), 'desktop', 0);
  assert.equal(r1.ok, true); assert.equal(r1.rev, 1);
  // 手机拿旧 rev 写：拒绝并回当前版，不覆盖
  const stale = g.saveCommit(A, data(5), 'mobile', 0);
  assert.equal(stale.ok, false); assert.equal(stale.err, 'conflict');
  assert.equal(stale.rev, 1); assert.equal(stale.data.home.coins, 1000);
  const r2 = g.saveCommit(A, data(900), 'mobile', 1);
  assert.equal(r2.ok, true); assert.equal(r2.rev, 2);
  const rec = g.saveRecord(A);
  assert.equal(rec.backups.length, 1);
  assert.equal(rec.backups[0].data.home.coins, 1000); // 上一版可找回
  assert.equal(g.ADMSTAT.get(A).coins, 900); // 影子余额跟云端一致
});

test('cloud save cleans and caps data', () => {
  const g = setup();
  assert.equal(g.saveCleanData(null), null);
  assert.equal(g.saveCleanData({ home: { coins: -5 } }).home.coins, 0);
  const big = data(1); big.hist = Array.from({ length: 500 }, (_, i) => ({ role: 'user', content: 'x' + i }));
  assert.equal(g.saveCleanData(big).hist.length, 100);
  const huge = data(1); huge.life.blob = 'x'.repeat(800000);
  assert.equal(g.saveCleanData(huge), null);
});

test('games settle directly in cloud save: no gift, no deduct mail, rev bumps', () => {
  const g = setup();
  g.saveCommit(A, data(100000), 'desktop', 0);
  const r = g.gameStart(A, 'roulette', 1000, Date.now(), true); // 手机下注，电脑关着
  assert.equal(r.ok, true);
  assert.equal(g.savePublic(A).data.home.coins, 99000);
  assert.equal((g.GAME_MAIL.get(A) || []).filter(x => x.kind === 'deduct').length, 0);
  const sess = g.GAME_SESS.get(r.sess.sid);
  const safe = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(i => !sess.bombs.includes(i));
  assert.equal(g.gameState(A).coins, 99000);
  const sc = g.scratchBuy(A, '小钳', Date.now(), true);
  assert.equal(sc.ok, true);
  assert.equal(g.savePublic(A).data.home.coins, 98900);
  const claim = g.scratchClaim(A, sc.scratch.sid, '小钳');
  assert.equal(claim.ok, true);
  assert.equal(g.savePublic(A).data.home.coins, 98900 + claim.scratch.pay); // 派彩直接进云端
  assert.equal(g.gifts.length, 0); // 不走礼物通道，不会和桌面重复到账
  const lo = g.lottoBuy(A, [1, 2, 3, 4, 5, 6], '小钳', Date.now(), true);
  assert.equal(lo.ok, true);
  assert.equal(g.savePublic(A).data.home.coins, 98900 + claim.scratch.pay - 100);
  assert.ok(g.savePublic(A).rev >= 4);
});

test('legacy account without cloud save still uses deduct mail', () => {
  const g = setup();
  g.ADMSTAT.set(A, { coins: 10000, t: Date.now() });
  assert.equal(g.scratchBuy(A, '小钳', Date.now(), true).ok, true);
  assert.equal((g.GAME_MAIL.get(A) || []).filter(x => x.kind === 'deduct' && x.amt === 100).length, 1);
});

test('phone-first empty skeleton does not hide reported shells', () => {
  const g = setup();
  g.ADMSTAT.set(A, { coins: 700000, t: Date.now() }); // 电脑上报过真实贝壳
  // 手机先打开、电脑还没同步：云端被写了个 0 贝壳骨架
  const skel = data(0); skel.home.pocket = 0;
  assert.equal(g.saveCommit(A, skel, 'mobile', 0).ok, true);
  const pub = g.savePublic(A);
  assert.equal(pub.pendingDesktop, true); // 还没电脑同步过
  assert.equal(pub.reportedCoins, 700000); // 上报值没被骨架冲掉，手机显示这个
  assert.equal(g.gameState(A).coins, 700000); // 小游戏也不说没贝壳
  assert.equal(g.scratchBuy(A, '小钳', Date.now(), true).ok, true);
  assert.equal((g.GAME_MAIL.get(A) || []).filter(x => x.kind === 'deduct').length, 1); // 走扣款信，电脑回来扣
  // 电脑首次同步（合并后上传）后恢复云端结算
  const merged = data(700000); merged.fromDesktop = 1;
  assert.equal(g.saveCommit(A, merged, 'desktop', pub.rev).ok, true);
  assert.equal(g.savePublic(A).pendingDesktop, false);
  assert.equal(g.gameState(A).coins, 700000);
});

test('desktop re-uploads when cloud is unseeded skeleton or rolled back', () => {
  const desk = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8');
  const mob = fs.readFileSync(path.join(root, 'mobile.html'), 'utf8');
  assert.match(desk, /const staleBase=srvBase&&r\.rev<srvBase\.rev/);
  assert.match(desk, /const unseeded=!r\.data\?\.fromDesktop/);
  assert.match(desk, /srvInitTries<8/); // 启动连接未就绪时几秒内重试，不等 60 秒节拍
  assert.match(desk, /k==='fsync'.*srvSaveTick/); // 手机打开时催桌面同步
  assert.match(mob, /askSync\(\);giveTok\(\);svPull/); // 桌面上线手机重新拉存档
});

test('appearance sync: desktop look change uploads, mobile override does not shadow cloud look', () => {
  const g = setup();
  const d = data(1000); d.profile.look = { c: '#112233', h: 'crown', cx: { b: '....' } };
  assert.equal(g.saveCommit(A, d, 'desktop', 0).ok, true);
  assert.equal(JSON.stringify(g.savePublic(A).data.profile.look), JSON.stringify(d.profile.look)); // 云存档含外观，服务器不清洗掉
  const desk = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8');
  const mob = fs.readFileSync(path.join(root, 'mobile.html'), 'utf8');
  assert.match(desk, /function srvProfileDirty\(\)/);
  assert.match(desk, /pushMe=\(\)=>\{try\{if\(srvProfileDirty\(\)\)srvSaveSoon\(\)\}/); // 换装/改名触发云上传
  assert.match(desk, /!unseeded&&!srvProfileDirty\(\)\)\{srvReady=true;return\}/); // 本地外观变了不许当已同步跳过
  assert.match(mob, /function adoptLook\(look\)/);
  assert.match(mob, /adoptLook\(pr\.look\)/); // 云存档外观清掉旧 lookOverride
  assert.match(mob, /adoptLook\(look\);/); // 电脑 presence 外观也清覆盖
  assert.match(mob, /svMutate\(d=>\{d\.profile\.look=nl\}\)/); // 手机穿戴写云存档，不再只存本机覆盖
  assert.doesNotMatch(mob, /MOBILE_LOOK=cleanLook\(l,ME\.c\)/);
});
