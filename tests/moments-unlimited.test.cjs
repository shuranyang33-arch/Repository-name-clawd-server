const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8');
const mobile = fs.readFileSync(path.join(root, 'mobile.html'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

function load(html, a, b, names) {
  const ctx = vm.createContext({ console });
  vm.runInContext(html.slice(html.indexOf(a), html.indexOf(b)) + '\nglobalThis.api={' + names + '};', ctx);
  return ctx.api;
}

test('identical moments merge into one with count', () => {
  const { groupMoments, pubMoments, peerMoments } = load(page, '/*MOMENTS*/', '/*/MOMENTS*/', 'groupMoments,pubMoments,peerMoments');
  const list = [{ t: '去散步', at: 3 }, { t: '去散步', at: 2, n: 2 }, { t: '睡觉', at: 1 }, { t: '去散步', at: 0 }];
  const g = groupMoments(list);
  assert.equal(g.length, 3); // non-adjacent repeat stays its own entry
  assert.equal(g[0].n, 3);
  assert.equal(g[0].at, 3);
  const pub = pubMoments(list, false);
  assert.equal(pub[0].n, 3);
  assert.equal(peerMoments({ dys: pub })[0].n, 3);
  // storage-side merge on both clients
  assert.match(page, /top\.t===t&&\(top\.k\|\|''\)===\(k\|\|''\)/);
  assert.match(mobile, /top\.t===t&&\(top\.k\|\|''\)===\(k\|\|''\)/);
});

test('moments have no practical cap: local 20000, cloud 5000, timeline paginates', () => {
  assert.match(page, /const LOG_MAX=20000/);
  assert.match(page, /mom:svClone\(\(MOM\|\|\[\]\)\.slice\(0,5000\)\)/);
  assert.match(mobile, /SV\.data\.mom=SV\.data\.mom\.slice\(0,5000\)/);
  assert.match(server, /d\.mom = d\.mom\.filter[\s\S]{0,80}\.slice\(0, 5000\)/);
  assert.doesNotMatch(mobile, /\.sort\(\(a,b\)=>b\.at-a\.at\)\.slice\(0,40\)/); // mobile day no longer truncates at 40
  assert.match(mobile, /dayShown\+=40/); // show-more pagination
  const { timelineItems } = load(page, '/*TIMELINE*/', '/*/TIMELINE*/', 'timelineItems');
  const mom = Array.from({ length: 900 }, (_, i) => ({ t: '动态' + i, at: 1000000 - i * 1000 }));
  mom.splice(1, 0, { t: '动态0', at: 999500, n: 2 }); // identical adjacent merges
  const items = timelineItems({ mom });
  assert.equal(items.length, 900); // >400 kept, duplicate folded into count
  assert.equal(items[0].n, 3);
});

test('mobile trade/game moments record gain and loss', () => {
  assert.match(mobile, /pnlTextM=p=>/);
  assert.match(mobile, /卖出了 '\+qty\+' 股 '\+stockName\(id\)\+'，'\+pnlTextM\(pnl\)/); // sell PnL
  assert.match(mobile, /const pnl=pay-Math\.round\(x\.margin\)/); // lev close PnL
  assert.match(mobile, /轮盘开贝壳炸了，'\+pnlTextM\(-sess\.bet\)/);
  assert.match(mobile, /轮盘开贝壳收手[\s\S]{0,120}pnlTextM\(r\.sess\.pay-sess\.bet\)/);
  assert.match(mobile, /刮刮乐[\s\S]{0,160}pnlTextM\(r\.scratch\.pay-100\)/);
  assert.match(mobile, /买了彩票，花了 🐚100/);
  assert.match(mobile, /function svGameMoment/); // game moments persist + sync via dirty flag
});
