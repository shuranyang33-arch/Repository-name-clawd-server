const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const a = html.indexOf('/* 撤销与重做按像素差异记历史');
const b = html.indexOf('function wsUndo(');
assert.ok(a > 0 && b > a, 'undo history block must exist');

const get = (ctx, e) => vm.runInContext(e, ctx);
function setup() {
  const ctx = vm.createContext({
    wsFr: [], wsFi: 0, wsPal: [], wsColor: 'R', wsAltFr:[new Map()],wsAltFi:0,wsSleepSeed:null, wsSleepMode: false,
    wsKey: (x, y) => x + ',' + y,
    wsTemplateDims: () => ({ w: 8, h: 6 }),
  });
  vm.runInContext(html.slice(a, b), ctx);
  ctx.wsPix = new Map(); ctx.wsFr = [ctx.wsPix];
  return ctx;
}
// 拎起 (1,1)(2,1) 两格，放到右移 3 格、下移 2 格
function lift(ctx) {
  vm.runInContext(`wsSnap();wsSetPixel(wsPix,1,1,'.');wsSetPixel(wsPix,2,1,'.');wsSel={px:new Map([['0,0','R'],['1,0','B']]),ox:1,oy:1,w:2,h:1,map:wsPix}`, ctx);
}

test('dropping a lifted selection writes it at the new place as ONE undo step', () => {
  const ctx = setup();
  vm.runInContext(`wsSnap();wsSetPixel(wsPix,1,1,'R');wsSetPixel(wsPix,2,1,'B');wsCommit()`, ctx);
  assert.equal(get(ctx, 'wsHist.length'), 1);
  lift(ctx);
  vm.runInContext('wsSel.ox+=3;wsSel.oy+=2;wsSelCommit()', ctx);
  assert.equal(get(ctx, 'wsSel'), null);
  assert.deepEqual([...ctx.wsPix.entries()].sort(), [['4,3', 'R'], ['5,3', 'B']]);
  assert.equal(get(ctx, 'wsHist.length'), 2, 'lift+move+drop is a single history entry');
  vm.runInContext('wsApply(wsHist[1],"before")', ctx);
  assert.deepEqual([...ctx.wsPix.entries()].sort(), [['1,1', 'R'], ['2,1', 'B']]);
});

test('parts moved outside the canvas are dropped, the rest is kept', () => {
  const ctx = setup();
  vm.runInContext(`wsSnap();wsSetPixel(wsPix,1,1,'R');wsSetPixel(wsPix,2,1,'B');wsCommit()`, ctx);
  lift(ctx);
  vm.runInContext('wsSel.ox=7;wsSel.oy=1;wsSelCommit()', ctx);
  assert.deepEqual([...ctx.wsPix.entries()], [['7,1', 'R']]);
});

test('any other edit or commit while a selection floats drops it first', () => {
  const ctx = setup();
  vm.runInContext(`wsSnap();wsSetPixel(wsPix,1,1,'R');wsSetPixel(wsPix,2,1,'B');wsCommit()`, ctx);
  lift(ctx);
  vm.runInContext('wsSel.ox=4;wsSnap()', ctx);
  assert.equal(get(ctx, 'wsSel'), null);
  assert.equal(ctx.wsPix.get('4,1'), 'R');
  assert.equal(ctx.wsPix.get('5,1'), 'B');
});
