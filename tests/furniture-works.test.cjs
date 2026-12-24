const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

// Regression (2026-12-24): drawing furniture made ALL of Jiangyue's works
// vanish from "My work". artSvg() referenced an undefined `w`, so rendering
// the furniture (k='d', not in CXK) preview threw, buildMine died mid-loop
// and the whole list never got appended. The works themselves were intact.
test('artSvg renders furniture/food art instead of throwing', () => {
  const m = html.match(/function artSvg\(u\)\{[^\n]*/);
  assert.ok(m, 'artSvg not found');
  const sandbox = {
    cxDim: () => ({ w: 16, x0: -1, y0: -6, s: 1 }),
    cxCol: () => ch => (ch === '.' ? null : '#d63a3a'),
    cxPx: u => u,
    rects: list => list.map(([x, y, c]) => `<rect x="${x}" y="${y}" fill="${c}"/>`).join(''),
  };
  vm.createContext(sandbox);
  vm.runInContext(m[0], sandbox);
  const u = 'R'.repeat(256); // non-empty 16x16 artwork, like a drawn furniture piece
  const svg = sandbox.artSvg(u);
  assert.match(svg, /^<svg /);
  assert.match(svg, /<rect /);
  assert.doesNotMatch(m[0], /'\+w\+'/, 'artSvg must not reference undefined w');
});

test('one bad preview cannot blank the whole My work list', () => {
  // list container is attached before rendering rows, and each preview is guarded
  assert.match(html, /const box=el\('div','mine'\);d\.appendChild\(box\);mine\.forEach/);
  assert.match(html, /const summary=el\('summary','mi'\);try\{if\(CXK\.includes\(it\.k\)\)/);
  assert.match(html, /catch\(e\)\{summary\.appendChild\(el\('div','av','🎨'\)\)\}/);
});
