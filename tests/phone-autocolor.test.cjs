const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const phone = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8').replace(/\r\n/g, '\n');
const pick = re => { const m = re.exec(phone); assert.ok(m, String(re)); return m[0]; };
const colorAt = pick(/function crRefColorAt\(x,y,inset=1\)\{[^\n]*\n[^\n]*\n/);
const sample = pick(/function crRefSample[\s\S]*?return\{v:\[mix\(0\),mix\(1\),mix\(2\)\],white:null\}\}/);
const keepWhite = pick(/function refKeepInnerWhite\([^\n]*\n/);
const fringe = pick(/function refFixFringe[\s\S]*?\n  return out\}/);
const convert = pick(/function crRefConvert\(\)\{[\s\S]*?crUi\(\);return n\}/);

// 假的参考图：w×h 像素，pix(x,y) 返回 [r,g,b,a]
function setup(w, h, pix, cw, ch) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(pix(x, y), (y * w + x) * 4);
  const cv = { getContext: () => ({ getImageData: (l, t, r, b) => { const o = new Uint8ClampedArray(r * b * 4); for (let y = 0; y < b; y++) for (let x = 0; x < r; x++) o.set(data.slice(((t + y) * w + l + x) * 4, ((t + y) * w + l + x) * 4 + 4), (y * r + x) * 4); return { data: o }; } }) };
  const log = { snaps: 0, draws: 0 };
  const ctx = vm.createContext({ crW: cw, crH: ch, crGrid: Array(cw * ch).fill('#123456'), crRef: { cv, w, h, show: true }, crRefFit: () => ({ s: 1, dx: 0, dy: 0 }), crCommitSel() {}, crSnapshot() { log.snaps++; }, crDraw() { log.draws++; }, crUi() {}, Math });
  vm.runInContext('var crWhiteBg=true;' + colorAt + sample + keepWhite + fringe + convert + ';globalThis.run=crRefConvert', ctx);
  return { ctx, log };
}

test('auto-colour: fills each cell from the image, near-white stays empty, snapshot taken for undo', () => {
  const RED = [220, 40, 40, 255], BLUE = [40, 60, 200, 255], WHITE = [255, 255, 255, 255];
  const { ctx, log } = setup(4, 2, (x, y) => y === 0 ? (x < 2 ? RED : BLUE) : (x === 0 ? WHITE : [30, 30, 30, 0]), 4, 2);
  const n = ctx.run();
  assert.equal(n, 4);
  assert.deepEqual(Array.from(ctx.crGrid), ['#dc2828', '#dc2828', '#283cc8', '#283cc8', null, null, null, null]);
  assert.equal(log.snaps, 1); assert.ok(log.draws >= 1);
  assert.equal(ctx.crRef.show, false);
});

test('auto-colour: similar colours merge, and nothing is changed when the image has nothing to fill', () => {
  const { ctx } = setup(3, 1, x => [[200, 30, 30, 255], [205, 33, 28, 255], [20, 160, 40, 255]][x], 3, 1);
  ctx.run();
  assert.equal(ctx.crGrid[0], ctx.crGrid[1]); assert.notEqual(ctx.crGrid[1], ctx.crGrid[2]);
  const blank = setup(2, 2, () => [255, 255, 255, 255], 2, 2);
  assert.equal(blank.ctx.run(), 0);
  assert.deepEqual(Array.from(blank.ctx.crGrid), Array(4).fill('#123456'));
  assert.equal(blank.log.snaps, 0);
});

test('auto-colour button is wired up on the phone', () => {
  assert.match(phone, /<button class="btn pri" id="crRefFill">🧩 一键上色<\/button>/);
  assert.match(phone, /\$\('crRefFill'\)\.onclick=\(\)=>\{const n=crRefConvert\(\)/);
});
