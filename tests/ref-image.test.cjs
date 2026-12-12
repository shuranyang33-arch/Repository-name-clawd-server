const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const a = html.indexOf('// ===参考图===');
const b = html.indexOf('// ===/参考图===');
assert.ok(a > 0 && b > a, 'reference image helpers must exist');

// 一张 w×h 的假图，像素由 fn(x,y) 给出 [r,g,b,a]
function fakeImage(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(fn(x, y), (y * w + x) * 4);
  return {
    w, h,
    cv: { getContext: () => ({ getImageData: (l, t, rw, rh) => {
      const out = new Uint8ClampedArray(rw * rh * 4);
      for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
        const src = ((t + y) * w + (l + x)) * 4;
        out.set(data.subarray(src, src + 4), (y * rw + x) * 4);
      }
      return { data: out };
    } }) }
  };
}
function setup(img) {
  const ctx = vm.createContext({ document: {}, URL: {}, Image: function () {} });
  vm.runInContext(html.slice(a, b).replace('let wsRefImg=null', 'var wsRefImg=null').replace(/\bconst wsRefFit\b/, 'var wsRefFit') , ctx);
  ctx.wsRefImg = img;
  return ctx;
}

test('image is fitted inside the canvas, centered, keeping its aspect ratio', () => {
  const c = setup(fakeImage(2, 2, () => [0, 0, 0, 255]));
  const f = vm.runInContext('wsRefFit(4,2)', c);
  assert.equal(f.s, 1);
  assert.equal(f.dx, 1);
  assert.equal(f.dy, 0);
  assert.equal(vm.runInContext('(wsRefImg=null,wsRefFit(4,2))', c), null);
});

test('picking a cell over the image returns its color; cells outside the image return null', () => {
  const img = fakeImage(2, 2, (x) => (x === 0 ? [255, 0, 0, 255] : [0, 0, 255, 255]));
  const c = setup(img);
  assert.equal(vm.runInContext('wsRefColorAt(1,0,4,2)', c), '#ff0000');
  assert.equal(vm.runInContext('wsRefColorAt(2,1,4,2)', c), '#0000ff');
  assert.equal(vm.runInContext('wsRefColorAt(0,0,4,2)', c), null);
  assert.equal(vm.runInContext('wsRefColorAt(3,0,4,2)', c), null);
});

test('a cell covering several image pixels gets their average, ignoring transparent pixels', () => {
  const img = fakeImage(4, 2, (x) => (x < 2 ? [200, 100, 0, 255] : [0, 0, 0, 0]));
  const c = setup(img);
  assert.equal(vm.runInContext('wsRefColorAt(0,0,2,1)', c), '#c86400');
  assert.equal(vm.runInContext('wsRefColorAt(1,0,2,1)', c), null);
  const mix = setup(fakeImage(2, 1, (x) => (x === 0 ? [100, 0, 0, 255] : [200, 0, 0, 255])));
  assert.equal(vm.runInContext('wsRefColorAt(0,0,1,1)', mix), '#960000');
});
