const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const a = source.indexOf('// ===参考图==='), b = source.indexOf('// ===/参考图===');
assert.ok(a > 0 && b > a);
function setup(pixels, w, h) {
  const ctx = vm.createContext({ Math, say() {} });
  vm.runInContext(`
    const CUS='ACDEFHIJ';let wsPal=[],wsColor='R',wsTool='brush',snaps=0,commits=0;const wsPix=new Map();
    const wsSnap=()=>{snaps++},wsCommit=()=>{commits++},wsRec=()=>{};
    const wsAddColor=c=>{wsPal.push(c);wsColor=CUS[wsPal.length-1];return true};
    const wsSetPixel=(m,x,y,v)=>{if(v==='.')m.delete(x+','+y);else m.set(x+','+y,v)};
    ${source.slice(a, b)}
    globalThis.run=(fw,fh)=>wsRefConvert(fw,fh);globalThis.pal=()=>wsPal;globalThis.pix=()=>[...wsPix.entries()];
    globalThis.useImg=(img)=>{wsRefImg=img};globalThis.setT=t=>{wsRefT=t};globalThis.at=(x,y,fw,fh)=>wsRefColorAt(x,y,fw,fh,.6);
  `, ctx);
  ctx.useImg({ w, h, cv: { getContext: () => ({ getImageData: (l, t, ww, hh) => { const d = new Uint8ClampedArray(ww * hh * 4); for (let y = 0; y < hh; y++) for (let x = 0; x < ww; x++) { const p = pixels(l + x, t + y); d.set(p, (y * ww + x) * 4) } return { data: d } } }) } });
  return ctx;
}
// 40x20 image = 4x2 beads of 10x10 px: red, blue, white (empty), near-red
const beads = [[[220, 30, 30], [30, 30, 220], [255, 255, 255], [225, 35, 28]], [[30, 200, 30], [30, 200, 30], [255, 255, 255], [30, 30, 220]]];
const px = (x, y) => { const c = beads[y / 10 | 0][x / 10 | 0]; const gridLine = x % 10 === 0 || y % 10 === 0; return gridLine ? [40, 40, 40, 255] : [...c, 255] };
test('bead image: cells are sampled by the canvas grid, white is empty, similar colours merge, grid lines are ignored', () => {
  const c = setup(px, 40, 20);
  c.setT({ k: 1, ox: 0, oy: 0, stretch: true });
  const n = c.run(4, 2);
  assert.equal(n, 6);
  assert.equal(c.pal().length, 3);                       // red + near-red merged, blue, green
  const m = new Map(c.pix().map(([k, v]) => [k, v]));
  assert.equal(m.has('2,0'), false);                     // white -> empty
  assert.equal(m.get('0,0'), m.get('3,0'));              // red and near-red share one colour
  assert.notEqual(m.get('0,0'), m.get('1,0'));
});
test('bead image: stretch covers the canvas exactly and offset/scale move the picture', () => {
  const c = setup(px, 40, 20);
  c.setT({ k: 1, ox: 0, oy: 0, stretch: true });
  assert.ok(c.at(0, 0, 4, 2) && c.at(3, 1, 4, 2));
  c.setT({ k: 1, ox: 1, oy: 0, stretch: true });          // pushed a whole canvas to the right: nothing under the left cells
  assert.equal(c.at(0, 0, 4, 2), null);
});

test('the import row is inserted after the zoom row is created (never reads a const before it exists)', () => {
  const i = source.indexOf('let wsImp=null;'), z = source.indexOf("const zr=el('div','wsb ws-zoom')"), use = source.indexOf('if(wsImp)zr.after(wsImp)');
  assert.ok(i > 0 && z > i && use > z, 'wsImp is prepared first and placed only after zr exists');
  assert.equal(/typeof zr/.test(source), false);
});
