const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const code = src.slice(src.indexOf('/*XSTOCK*/'), src.indexOf('/*/XSTOCK*/'));

function make({ phase = {}, home = {} } = {}) {
  const st = {}, ids = ['kelp', 'pearl', 'coral', 'mail', 'xq'], pos = {}, p = {};
  ids.forEach((id, i) => { pos[id] = { n: 0, c: 0, g: 0 }; p[id] = 10 + i; });
  const ctx = vm.createContext({ HM: { coins: 5, ...home }, LIFE: { market: { pos, p } }, LIFE_SLOT: 120000, LIFE_STOCKS: ids.map(id => [id]),
    store: { get: (k, d) => k in st ? st[k] : d, set: (k, v) => { st[k] = v; } },
    lifeStockState: id => ({ phase: phase[id] || 'ok', gen: 2 }), lifeMarketEnsure() {}, lifeMarketTick() {}, saveHome() {}, saveLife() {},
    homeRefresh() {}, lifeRefreshMarketUI() {}, marketToPhones() {}, moment() {}, L3: z => z, setTimeout() {}, clearTimeout() {}, Date, Math });
  vm.runInContext(code, ctx);
  return ctx;
}
const run = (c, s) => vm.runInContext(s, c);

test('随机分配：总数永远正好 100，每只至少 1 股', () => {
  const c = make();
  for (let i = 0; i < 500; i++) {
    const v = Object.values(run(c, "xsgSplit(['a','b','c','d','e'],100)"));
    assert.equal(v.reduce((a, b) => a + b, 0), 100);
    assert.ok(v.every(n => n >= 1));
  }
});
test('领取：入账 100 股，成本按市价，贝壳不变，第二次领不到', () => {
  const c = make(); assert.ok(run(c, 'xsgGrant()'));
  const { pos, p } = c.LIFE.market;
  assert.equal(Object.values(pos).reduce((a, x) => a + x.n, 0), 100);
  Object.keys(pos).forEach(id => { assert.equal(pos[id].c, pos[id].n * p[id]); assert.equal(pos[id].g, 2); });
  assert.equal(c.HM.coins, 5); assert.equal(run(c, 'xsgGrant()'), null);
});
test('快破产和已退市的不送；别的设备领过就不再发', () => {
  const c = make({ phase: { mail: 'distress', kelp: 'gone' } }); run(c, 'xsgGrant()');
  assert.equal(c.LIFE.market.pos.mail.n + c.LIFE.market.pos.kelp.n, 0);
  assert.equal(run(make({ home: { giftStock2026: 1 } }), 'xsgGrant()'), null);
});
test('等云存档同步完才弹；礼物弹窗会撑大桌面窗口', () => {
  assert.match(code, /if\(!srvReady\|\|/);
  assert.match(src, /PHOTO\|\|document\.querySelector\('\.br-photo\.gift,\.br-photo\.xsg'\)/);
});

test('桌面版：弹窗在屏幕正中也点得到（可点区域要把弹窗算进去）', () => {
  const s = src.indexOf('function hotRect()'), e = src.indexOf('async function poll(', s);
  const mk = el => vm.runInNewContext(src.slice(s, e) + ';hotRect()', { want: { x: 1500, y: 700, width: 400, height: 300 },
    desktop: { window: { virtual: true } }, WA: () => ({ x: 0, y: 0 }), mode: 'pet', $: () => null,
    pet: { getBoundingClientRect: () => ({ left: 1500, top: 700, right: 1900, bottom: 1000, width: 400, height: 300 }) },
    HIT_SEL: '.br-photo', document: { querySelectorAll: () => (el ? [el] : []) }, Math });
  const b = mk({ getBoundingClientRect: () => ({ left: 770, top: 300, right: 1150, bottom: 740 }) });
  assert.ok(b.x <= 770 && b.y <= 300 && b.x + b.width >= 1900 && b.y + b.height >= 1000);
  assert.equal(mk(null).x, 1500);
  assert.equal(src.split('rect:hotRect()').length - 1, 2, '页面和外壳看门狗用同一块区域');
});
