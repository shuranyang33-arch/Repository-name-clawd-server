const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const admin = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
const page = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8');

test('server stock price replica matches client LIFE_PRICE exactly', () => {
  const clientBlock = page.slice(page.indexOf('const LIFE_NAMES='), page.indexOf('/*/LIFE_PRICE*/'));
  const stocksLine = page.match(/const LIFE_STOCKS=(\[.*?\]);/)[1];
  const client = new Function(stocksLine.replace(/^/, 'const LIFE_STOCKS=') + ';' +
    clientBlock.replace('/*LIFE_PRICE*/', '') +
    ';return {LIFE_STOCKS, lifeStockPrice};')();
  const srvBlock = server.slice(server.indexOf('const BK_T0'), server.indexOf('function mktNewsList')) + server.slice(server.indexOf('const ADM_STOCKS'), server.indexOf('// 上帝视角补充数据'));
  const srv = new Function(srvBlock + ';return {ADM_STOCKS, admStockPrice, admStocks};')();
  assert.deepEqual(srv.ADM_STOCKS.map(x => [x[0], x[3], x[4]]),
    client.LIFE_STOCKS.map(x => [x[0], x[2], x[3]]));
  const nowSlot = Math.floor(Date.now() / 120000);
  for (const [id] of client.LIFE_STOCKS)
    for (const s of [0, 1, 12345, nowSlot - 720, nowSlot, nowSlot + 5000])
      assert.equal(srv.admStockPrice(id, s), client.lifeStockPrice(id, s), `${id}@${s}`);
  const rows = srv.admStocks();
  assert.equal(rows.length, 5);
  for (const r of rows) {
    assert.equal(r.hist.length, 73);
    assert.equal(r.hist[72], r.price); assert.equal(r.fut.length, 73); assert.equal(r.fut[0], r.price); assert.ok(r.futHi >= r.futLo && r.futHiAt >= r.futLoAt - 86400000);
    assert.ok(r.hi >= r.price && r.lo <= r.price);
    assert.ok(Number.isFinite(r.pct24) && Number.isFinite(r.pct2h));
  }
});

test('admin api returns dash, stocks and gazette; auth unchanged', () => {
  assert.ok(server.includes('dash, stocks: admStocks(), mktNews: news'));
  for (const k of ['onlinePeople', 'todayActive', 'newToday', 'coinsTotal', 'coinsN',
    'gcIssued', 'shopUnclaimed', 'newsToday', 'uptime'])
    assert.ok(server.includes(k), k);
  assert.ok(server.includes("crypto.timingSafeEqual(a, b)")); // 鉴权没动
  assert.ok(server.includes("new PMap('lastseen')") && server.includes("new PMap('admstat')"));
  assert.ok(server.includes('LASTSEEN.set(by, Date.now())'));
});

test('admStat: coins/ver only to server, cleaned and throttled, never broadcast', () => {
  assert.ok(server.includes("m.t === 'admStat'"));
  assert.ok(server.includes('coins <= 1000000000'));
  const handler = server.slice(server.indexOf("m.t === 'admStat'"), server.indexOf("m.t === 'fb'"));
  assert.doesNotMatch(handler, /toRoom|wss\.clients/);
  // desktop: exactly one admStat send, inside pushMe, dangerous zones unchanged
  assert.equal((page.match(/admStat/g) || []).length, 1);
  for (const [pat, n] of [['fit(', 48], ['setBounds', 2], ['through', 20],
    ['poll(', 6], ['setInterval', 52], ['resize', 12], ['unhandledrejection', 1]])
    assert.equal(page.split(pat).length - 1, n, pat);
});

test('admin page: dashboard, canvas charts, gazette feed, live auto-refresh', () => {
  for (const id of ['dash', 'stk', 'news', 'live', 'liveT', 'auto'])
    assert.equal((admin.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, id);
  assert.ok(admin.includes("el('canvas')") && admin.includes('getContext'));
  assert.ok(admin.includes('--up:') && admin.includes('--down:')); // 红涨绿跌变量
  assert.ok(admin.includes('AUTO_S=30') && admin.includes('后刷新'));
  assert.ok(admin.includes('document.hidden')); // 后台标签页不刷
  assert.ok(admin.includes('已上报贝壳总量')); // 不编造：写清口径
  assert.ok(admin.includes('最后在线'));
  assert.doesNotMatch(admin.slice(0, admin.indexOf('<script>')), /clawd/i);
});
