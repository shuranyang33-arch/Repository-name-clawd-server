const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const mobile = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
const slice = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));

test('shop preview uses a consistent square frame so sparse effects are not blown up', () => {
  const code = slice(html, 'function miniSvg(l)', 'function buildAcc(d)');
  const ctx = {
    // 小画布（范围更大 24×20）：内容只占 x 1..13、y -5..5
    pixels: () => [[1, -5, '#111111', .5, .5], [12.5, 4.5, '#222222', .5, .5]],
    rects: list => list.map(e => `<rect fill="${e[2]}"/>`).join('')
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  const svg = ctx.miniSvg({});
  const vb = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  assert.ok(vb[2] <= 17 && vb[3] <= 17, `frame should stay avatar-sized, got ${vb}`);
  assert.equal(vb[2], vb[3], `frame should be square so every card scales the same, got ${vb}`);
  assert.ok(!svg.includes('25 21'));
});

test('sparse effect near the body gets the same scale as a plain card', () => {
  const code = slice(html, 'function miniSvg(l)', 'function buildAcc(d)');
  const mk = pts => {
    const ctx = { pixels: () => pts, rects: list => list.map(e => `<rect fill="${e[2]}"/>`).join('') };
    vm.createContext(ctx); vm.runInContext(code, ctx);
    return ctx.miniSvg({}).match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  };
  // 没买的特效：只有身子附近几颗星，以前框只框身子、放大倍数最高，图标特别大
  const sparse = mk([[2, 2, '#111111', .5, .5], [11, 3, '#222222', .5, .5]]);
  const plain = mk([[0, 0, '#111111', 1, 1], [13, 9, '#222222', 1, 1]]);
  assert.equal(sparse[2], plain[2]);
  assert.equal(sparse[3], plain[3]);
  // 画得更开的作品仍然扩框，不裁掉
  const wide = mk([[-5, -10, '#111111', 1, 1], [18, 9, '#222222', 1, 1]]);
  assert.ok(wide[2] >= 24 && wide[2] === wide[3]);
  // 特效卡图标本身再收小一档，不比官方特效的 emoji 图标大出一截
  assert.match(html, /button\.card\.fx svg\{width:42px;height:42px\}/);
  assert.match(html, /cls:k==='v'\?'fx':undefined/);
});

test('creator size/category edits sync to the shop listing', async () => {
  const code = slice(html, 'function shopEntryFor(it)', 'function fitPreviewLook');
  const calls = [];
  const ctx = {
    SHOP: [{ id: 'art1', k: 'b', u: 'old-u', n: '白昼圣女', z: 'm' }],
    btlOK: () => true,
    room: { _request: async m => { calls.push(m); return { ok: true }; } },
    validSize: z => ['s', 'm', 'l'].includes(z) ? z : 'm',
    store: { set() {} }, shopSync() {}, say() {}, T: x => x,
    LOOK: { cx: {} }, CXK: ['f', 'g', 's', 'x', 'h', 'u', 'v', 'b'],
    ITEMS: [], longCode: () => 'code', cloudSave() {}, wear() {}, buildDress() {}
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  const it = { n: '白昼圣女', k: 'b', u: '@24x20e:new', z: 'l', sleep: '' };
  assert.equal(await ctx.shopEditSync(it, 'b', 'old-u'), true);
  assert.equal(calls[0].t, 'shopEdit');
  assert.equal(calls[0].u, '@24x20e:new');
  assert.equal(calls[0].z, 'l');
  assert.equal(ctx.SHOP[0].u, '@24x20e:new');
  assert.equal(ctx.SHOP[0].z, 'l');
  // 模板大小按钮也走同步
  assert.match(html, /function adaptItemSize[\s\S]{0,400}shopEditSync\(it,it\.k,it\.u\)/);
  // 类别切换也走同步
  assert.match(html, /shopEditSync\(it,old,it\.u\)/);
});

function layerContext(src, mobileMode) {
  const code = slice(src, 'function pixels(', mobileMode ? '/* 画布默认' : 'const rect=');
  const art = { U: '#aa0001', F: '#aa0002', G: '#aa0003', S: '#aa0004', X: '#aa0005', H: '#aa0006', V: '#aa0007' };
  const table = c => ({ none: mobileMode ? null : [null, null], on: mobileMode ? () => [[0, 0, c]] : [null, () => [[0, 0, c]]] });
  const ctx = {
    BODY: ['E'], LA: ['X', 'X'], LB: ['X', 'X'], happy: 0, blink: false, E: '#000000', EYE: '#000000',
    bodyC: () => '#body00', PAL: { shoe: '#aa0010' },
    SHOES: { none: mobileMode ? null : [null, null], on: mobileMode ? 'shoe' : [null, 'shoe'] },
    GLASSES: table('#aa0011'), SCARF: table('#aa0012'), GLOVES: table('#aa0013'), HATS: table('#aa0014'),
    cxDim: () => ({ w: 1, x0: 0, y0: 0, s: 1 }),
    cxCol: u => () => art[u],
    cxFr: u => [u],
    cxTop: () => '.',
    cxPx: () => '.',
    fitPoint: (l, k, x, y, w = 1, h = 1) => [x, y, w, h],
    animIx: () => 0, frame: 0, LOOK: {}, nbOn: () => false
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  return ctx;
}

for (const [name, src, mobileMode] of [['desktop', html, false], ['mobile', mobile, true]]) {
  test(`${name} layer order: makeup < shoes < gloves < scarf < glasses < hat < effects`, () => {
    const ctx = layerContext(src, mobileMode);
    const look = { c: '#d97757', h: 'on', x: 'on', s: 'on', g: 'on', f: 'on',
      cx: { u: 'U', f: 'F', g: 'G', s: 'S', x: 'X', h: 'H', v: 'V' } };
    const out = mobileMode ? ctx.pixels(look, false, 0) : ctx.pixels(false, false, look, 0);
    const colors = out.map(e => e[2]);
    const order = ['#aa0001', '#aa0002', '#aa0003', '#aa0004', '#aa0005', '#aa0006', '#aa0007']
      .map(c => colors.indexOf(c));
    assert.ok(order.every(i => i >= 0), `all custom layers drawn: ${colors}`);
    assert.deepEqual(order, [...order].sort((a, b) => a - b), `custom layer order ${order}`);
    // 官方帽子被自绘帽替代，不盖到特效上面
    assert.ok(!colors.includes('#aa0014'));
    // 同层官方在自绘下面
    assert.ok(colors.indexOf('#aa0011') < colors.indexOf('#aa0005'));
  });
}
