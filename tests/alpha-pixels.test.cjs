const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'clawd2', 'index.html'), 'utf8');
const mobile = fs.readFileSync(path.join(root, 'mobile.html'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

function slice(src, from, to) { const a = src.indexOf(from), b = src.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return src.slice(a, b); }
// cxCol is the last item of the const chain on that line
function load(src) {
  const line = src.split('\n').find(l => l.startsWith('const CUS='));
  const end = line.indexOf('const p=cxPal(u)');
  const full = line.slice(0, end) + 'const p=cxPal(u);return ch=>PAL[ch]||p[ch]};globalThis.cxPal=cxPal;globalThis.colAlpha=colAlpha;globalThis.cxCol=cxCol;globalThis.ASENT=ASENT;';
  const palLine = src.split('\n').find(l => /^const PAL=\{W:/.test(l));
  const ctx = vm.createContext({});
  // mobile cxFr/cxPal use parse caches declared on the line above const CUS=
  vm.runInContext(palLine + '\nconst CXFR_C=new Map(),CXPAL_C=new Map();\n' + full, ctx);
  return ctx;
}
const SENT = 'a1fa00fa1a5e';
for (const [name, src] of [['desktop', page], ['mobile', mobile]]) {
  test(name + ': old palettes decode exactly as before', () => {
    const c = load(src);
    const pal = c.cxPal('..A.C~ff0000112233');
    assert.equal(pal.A, '#ff0000'); assert.equal(pal.C, '#112233');
    assert.equal(c.cxPal('xx').A, undefined);
  });
  test(name + ': an alpha tail yields #rrggbbaa for semi-transparent entries only', () => {
    const c = load(src);
    // entries: ff0000 (opaque), 112233 (70%), tail padded to a multiple of 6 hex
    const tail = 'ff' + 'b3' + 'ff';
    const pal = c.cxPal('AC~ff0000112233' + SENT + tail);
    assert.equal(pal.A, '#ff0000'); assert.equal(pal.C, '#112233b3');
    assert.equal(Object.keys(pal).length, 2, 'sentinel and tail are not colours');
  });
  test(name + ': colAlpha snaps to 100/70/40', () => {
    const c = load(src);
    assert.equal(c.colAlpha('#aabbcc'), 100); assert.equal(c.colAlpha('#aabbccb3'), 70); assert.equal(c.colAlpha('#aabbcc66'), 40); assert.equal(c.colAlpha('#aabbccff'), 100); assert.equal(c.colAlpha('#aabbcc33'), 20); assert.equal(c.colAlpha('#aabbcc4c'), 20);
  });
}
test('desktop encoder: tail round-trips and avoids the sentinel', () => {
  const c = load(page);
  vm.runInContext(slice(page, 'function alphaPalTail', '\nfunction ', ).replace(/\n$/, ''), c);
  const tail = c.alphaPalTail(['ff0000', '112233', '00ff00'], ['ff', 'b3', '66']);
  const pal = c.cxPal('ACD~' + tail);
  assert.equal(pal.A, '#ff0000'); assert.equal(pal.C, '#112233b3'); assert.equal(pal.D, '#00ff0066');
  assert.match(tail, /^(?:[0-9a-f]{6})+$/);
  // a real colour pair equal to the sentinel is nudged so that it can't be misread
  const clash = c.alphaPalTail([SENT.slice(0, 6), SENT.slice(6)], ['b3', 'ff']);
  const p2 = c.cxPal('AC~' + clash);
  assert.equal(Object.keys(p2).length, 2);
  assert.equal(p2.A.slice(0, 7) === '#' + SENT.slice(0, 6), false);
});
test('mobile encoder: crArtwork writes an alpha tail only when needed and decodes back', () => {
  const c = load(mobile);
  const fn = slice(mobile, 'function crArtwork(u){', '\nfunction crThumb');
  vm.runInContext('var crGrid=[];' + fn, c);
  vm.runInContext("crGrid=['#ff0000',null,'#ff0000b3','#00ff0066']", c);
  const u = vm.runInContext('crArtwork()', c);
  const pal = c.cxPal(u);
  assert.equal(pal.A, '#ff0000'); assert.equal(pal.C, '#ff0000b3'); assert.equal(pal.D, '#00ff0066');
  vm.runInContext("crGrid=['#ff0000',null,'#00ff00',null]", c);
  assert.equal(vm.runInContext('crArtwork()', c), 'A.C.~ff000000ff00');
});
test('server accepts the new palette tail (old format, new format) without changes', () => {
  const m = /const SEA_U = (\{test\(u\)\{[\s\S]*?\}\});/.exec(server);
  assert.ok(m);
  const SEA_U = vm.runInContext('(' + m[1] + ')', vm.createContext({}));
  const tail = 'ff0000112233' + SENT + 'ffb3ff';
  const old24 = 'A'.repeat(480).replace(/A/g, '.').slice(0, 478) + 'AC';
  assert.equal(SEA_U.test(old24 + '~' + tail), true, '24x20 art with tail');
  assert.equal(SEA_U.test(old24 + '~ff0000112233'), true, 'old art unchanged');
  const px = '@2x2d:' + 'AC.A';
  assert.equal(SEA_U.test(px + '~' + tail), true, 'new-format art with tail');
});

test('whole-character opacity: stored, validated and offered in the play menu', () => {
  assert.match(page, /var POPA=\(v=>\[100,80,60,40,20\]\.includes\(v\)\?v:100\)\(\+store\.get\('clawd-popa',100\)\);pet\.style\.opacity=POPA\/100;/);
  assert.match(page, /submenu:\[100,80,60,40,20\]\.map\(v=>\(\{label:v\+'%'/);
  assert.match(page, /function setPetOpa\(v\)\{POPA=v;pet\.style\.opacity=v\/100;store\.set\('clawd-popa',v\)/);
});
test('the opacity button says what it is and the board shows transparency on a checkerboard', () => {
  assert.match(page, /T\('◐ 透明度'\)\+' '\+wsAlphaLevel\(\)\+'%'/);
  assert.match(page, /ctx\.fillStyle='#cfcfcf'/);
  assert.match(mobile, /g\.fillStyle='#cfcfcf'/);
  assert.match(mobile, /◐ 透明度 100%/);
});

test('desktop opacity also applies to friends and dolls, and can be limited to the own character', () => {
  assert.match(page, /\.fr>svg,\.pdoll>canvas[^{]*\{opacity:var\(--crewo,1\)\}/);
  assert.match(page, /POPAF=store\.get\('clawd-popa-fr',true\)!==false/);
  assert.match(page, /setProperty\('--crewo',POPAF\?POPA\/100:1\)/);
});
