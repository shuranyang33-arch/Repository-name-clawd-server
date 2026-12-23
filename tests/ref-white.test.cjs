const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const page = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const mobile = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
const slice = (src, from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a + 1); assert.ok(a >= 0 && b > a, from); return src.slice(a, b); };

// 5x5 picture: red ring, white pixel in the middle (an "eye"), white background outside, one transparent corner
const R = '#d63a3a', W = '#ffffff', T = null;
const picture = [
  [W, W, W, W, T],
  [W, R, R, R, W],
  [W, R, W, R, W],
  [W, R, R, R, W],
  [W, W, W, W, W],
];
const hexRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const sampleAt = (x, y) => { const c = picture[y][x]; if (!c) return { v: null, cov: 0, white: null, wcov: 0 };
  return c === W ? { v: null, cov: 0, white: hexRgb(c), wcov: 1 } : { v: hexRgb(c), cov: 1, white: null, wcov: 0 }; };

test('mobile: a white eye inside the picture stays white, the white background stays empty', () => {
  const code = slice(mobile, 'function refCellPick', 'function crSetRef');
  const grid = [];
  const ctx = vm.createContext({ crRef: {}, crCommitSel() {}, crRefSample: sampleAt, crSnapshot() {}, crDraw() {}, crUi() {}, Uint8Array, Math, crW: 5, crH: 5, crGrid: grid });
  vm.runInContext(code, ctx);
  const n = vm.runInContext('crRefConvert()', ctx);
  const g = vm.runInContext('crGrid', ctx);
  const at = (x, y) => g[y * 5 + x];
  assert.equal(at(0, 0), null, 'background corner');
  assert.equal(at(4, 4), null, 'background');
  assert.equal(at(4, 0), null, 'transparent corner');
  assert.equal(at(1, 1), R);
  assert.equal(String(at(2, 2)).toLowerCase(), '#ffffff', 'the eye is white, not see-through');
  assert.equal(n, 9);
});

test('desktop: the same picture keeps the inner white', () => {
  const code = slice(page, 'function refCellPick', '// ===/参考图===');
  const pix = new Map(), pal = [];
  const ctx = vm.createContext({
    wsRefImg: {}, wsRefSample: sampleAt, wsSnap() {}, wsCommit() {}, Uint8Array, Math, String, pal,
    CUS: 'ACDEFHIJ', wsPix: pix,
    wsAddColor: c => { pal.push(c); return true; },
    wsSetPixel: (m, x, y, ch) => { if (ch === '.') m.delete(x + ',' + y); else m.set(x + ',' + y, ch); },
  });
  vm.runInContext('let wsPal=pal;' + code, ctx);
  const n = vm.runInContext('wsRefConvert(5,5)', ctx);
  assert.equal(pix.has('0,0'), false, 'background corner empty');
  assert.equal(pix.has('4,0'), false, 'transparent corner empty');
  assert.equal(pix.has('2,2'), true, 'inner white is painted');
  assert.notEqual(pix.get('2,2'), pix.get('1,1'), 'and it is a different colour from the ring');
  assert.equal(n, 9);
});

test('mobile: switch off = every white cell is filled (white character on a white background)', () => {
  const code = slice(mobile, 'function refCellPick', 'function crSetRef');
  const ctx = vm.createContext({ crRef: {}, crCommitSel() {}, crRefSample: sampleAt, crSnapshot() {}, crDraw() {}, crUi() {}, Uint8Array, Math, crW: 5, crH: 5, crGrid: [] });
  vm.runInContext(code + ';crWhiteBg=false', ctx);
  const n = vm.runInContext('crRefConvert()', ctx), g = vm.runInContext('crGrid', ctx);
  assert.equal(String(g[0]).toLowerCase(), '#ffffff', 'background white is kept as a colour');
  assert.equal(g[4], null, 'transparent pixels stay empty');
  assert.equal(n, 24);
});
test('both pages have the switch, on by default', () => {
  assert.match(page, /var wsWhiteBg=true;/);assert.match(page, /wsWhiteBg=store\.get\('clawd-whitebg',true\)!==false;/);assert.match(page, /store\.set\('clawd-whitebg',wsWhiteBg\)/);
  assert.match(page, /wbC\.checked=wsWhiteBg/);
  assert.match(mobile, /var crWhiteBg=\(\(\)=>\{try\{return localStorage\.getItem\('clawd-whitebg'\)!=='0'/);assert.match(mobile, /localStorage\.setItem\('clawd-whitebg'/);
  assert.match(mobile, /id="crWhiteBg" checked/);
});
