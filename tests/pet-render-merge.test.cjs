const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const rectSrc = /const rect=\(\[x,y,f,h,w,d\]\)=>[^\n]*/.exec(source);
const rectsSrc = /const rects=list=>\{[\s\S]*?flush\(\);return o\};/.exec(source);
assert.ok(rectSrc && rectsSrc);
const ctx = vm.createContext({});
vm.runInContext(rectSrc[0] + rectsSrc[0] + ';globalThis.rect=rect;globalThis.rects=rects', ctx);

// 把 <rect> 画到格子上（后画的盖前面），用来比较合并前后画面是否一样
function raster(svg) {
  const cells = new Map();
  for (const m of svg.matchAll(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" fill="([^"]+)"\/>/g)) {
    const [x, y, w, h] = [m[1], m[2], m[3], m[4]].map(Number);
    for (let i = Math.floor(x * 4); i < Math.round((x + w) * 4 - 0.01); i++) for (let j = Math.floor(y * 4); j < Math.round((y + h) * 4 - 0.01); j++) cells.set(i + ',' + j, m[5]);
  }
  return cells;
}
const same = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

test('rects: same picture as one rect per cell, far fewer elements', () => {
  const list = [];
  for (let j = 0; j < 40; j++) for (let i = 0; i < 48; i++) { const c = (i < 10 || j % 7 === 0) ? '#c33' : (i > 30 ? null : '#39c'); if (c) list.push([i, j, c, 1, 1]); }
  list.push([2, 2, '#fff'], [3, 2, '#fff'], [4, 2, '#000']);                  // 默认宽度（1.02）的格子
  list.push([NaN, NaN, '#f00', 0, 0, 'M0 0 L1 1']);                           // 曲线不合并
  list.push([5, 5, '#0f0', .55, 1.5]);
  const plain = list.map(ctx.rect).join(''), merged = ctx.rects(list);
  assert.ok(same(raster(plain), raster(merged)));
  const n = s => (s.match(/<rect /g) || []).length;
  assert.ok(n(merged) < n(plain) / 4, n(merged) + ' vs ' + n(plain));
  assert.ok(merged.includes('<path d="M0 0 L1 1"'));
});

test('rects: only neighbours merge, so painting order is kept', () => {
  const list = [[0, 0, '#a', 1, 1], [1, 0, '#b', 1, 1], [2, 0, '#a', 1, 1], [0, 0, '#c', 1, 1]];
  assert.equal((ctx.rects(list).match(/<rect /g) || []).length, 4);
  assert.equal(ctx.rects([]), '');
});

test('the pet is repainted only when the picture changed', () => {
  assert.match(source, /function paintPet\(\)\{[^}]*if\(s!==petSvgLast\)\{petSvgLast=s;g\.innerHTML=s\}\}/);
  assert.match(source, /function draw\(\)\{paintPet\(\)/);
});
