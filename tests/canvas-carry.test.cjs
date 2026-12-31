const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const page = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const mobile = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');

function slice(src, from, to) {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  assert.ok(a >= 0 && b > a, from);
  return src.slice(a, b);
}

/* ---------- 桌面 ---------- */
function desktopCtx() {
  const code = [
    slice(page, 'const wsKey=', '\n'),
    slice(page, 'function wsTemplateDims(', '\n'),
    slice(page, 'function wsCarryMap(', 'function wsFrameMap('),
    slice(page, 'function wsLoadSizeDraft(', '\nObject.assign'),
    slice(page, 'function wsState()', '\n'),
    slice(page, 'function wsApply(', '\n'),
    slice(page, 'function wsRestore(', '\n'),
    slice(page, 'function wsUndo()', '\n')
  ].join('\n');
  const ctx = vm.createContext({
    wsPack: false, wsSize: 'm', wsCustom: { w: 48, h: 40, mode: 'd' },
    wsFr: [new Map()], wsFi: 0, wsAltFr:[new Map()],wsAltFi:0,wsSleepSeed:null, wsSleepMode: false,
    wsPal: [], wsColor: 'R', wsPix: null, wsHist: [], wsRedoHist: [], wsTxn: null,
    wsSizeDrafts: {}, validSize: z => (['s', 'm', 'l'].includes(z) ? z : 'm'),
    wsCommit() {}, say() {}, openWS() {}, console
  });
  vm.runInContext(code, ctx);
  return ctx;
}

test('desktop: enlarging canvas carries drawing 1:1 centered, pixel-identical', () => {
  const ctx = desktopCtx();
  const art = new Map([['0,0', 'R'], ['23,19', 'G'], ['5,7', 'B'], ['12,3', 'R']]);
  ctx.wsFr = [new Map(art)]; ctx.wsPix = ctx.wsFr[0];
  ctx.wsLoadSizeDraft('l'); // 24x20 -> 48x40, offset (+12,+10)
  assert.equal(ctx.wsSize, 'l');
  assert.equal(ctx.wsFr[0].size, art.size); // 一格不多一格不少，没拉伸
  for (const [k, c] of art) {
    const [x, y] = k.split(',').map(Number);
    assert.equal(ctx.wsFr[0].get((x + 12) + ',' + (y + 10)), c, k);
  }
});

test('desktop: shrinking canvas crops edges only, kept pixels identical', () => {
  const ctx = desktopCtx();
  ctx.wsSize = 'l'; // 48x40 -> 16x16, offset (-16,-12)
  const art = new Map([['0,0', 'R'], ['47,39', 'G'], ['16,12', 'B'], ['31,27', 'Y'], ['20,20', 'R']]);
  ctx.wsFr = [new Map(art)]; ctx.wsPix = ctx.wsFr[0];
  ctx.wsLoadSizeDraft('s');
  assert.equal(ctx.wsSize, 's');
  assert.equal(JSON.stringify([...ctx.wsFr[0].entries()].sort()), JSON.stringify([['0,0', 'B'], ['15,15', 'Y'], ['4,8', 'R']]));
});

test('desktop: undo after size change restores old size and drawing', () => {
  const ctx = desktopCtx();
  const art = new Map([['1,2', 'R'], ['23,19', 'G']]);
  ctx.wsFr = [new Map(art)]; ctx.wsPix = ctx.wsFr[0];
  ctx.wsLoadSizeDraft('l');
  assert.equal(ctx.wsHist.length, 1);
  ctx.wsUndo();
  assert.equal(ctx.wsSize, 'm');
  assert.equal(JSON.stringify([...ctx.wsFr[0].entries()].sort()), JSON.stringify([...art.entries()].sort()));
  assert.equal(ctx.wsRedoHist.length, 1);
});

test('desktop: empty canvas still loads the other size draft', () => {
  const ctx = desktopCtx();
  ctx.wsSizeDrafts = { l: { fr: [new Map([['2,2', 'R']])], fi: 0, sleepPix: new Map(), sleepMode: false, pal: [], color: 'R' } };
  ctx.wsLoadSizeDraft('l');
  assert.equal(ctx.wsFr[0].get('2,2'), 'R');
});

/* ---------- 手机 ---------- */
function mobileCtx() {
  const code = [
    slice(mobile, 'function crCarryGrid(', 'const crRefFit='),
    slice(mobile, 'function crSnapshot()', '\n'),
    slice(mobile, 'function crRestoreSnap(', '\n')
  ].join('\n');
  const ctx = vm.createContext({
    CR_SIZES: { s: [16, 16, 24], m: [24, 20, 16], l: [48, 40, 10] },
    crW: 24, crH: 20, CRS: 16, crSize: 'm', crDrafts: {},
    crGrid: Array(24 * 20).fill(null), crUndoStack: [], crRedoStack: [],
    crSel: null, crLasso: null,
    $: () => ({ style: {} }),
    crCommitSel() {}, crZoomTo() {}, crSetSize() {}, crRenderTypes() {}, crUi() {}, crDraw() {}, console
  });
  vm.runInContext(code, ctx);
  return ctx;
}

test('mobile: enlarging canvas carries drawing 1:1 centered, pixel-identical', () => {
  const ctx = mobileCtx();
  ctx.crGrid[0] = '#ff0000'; ctx.crGrid[19 * 24 + 23] = '#00ff00'; ctx.crGrid[7 * 24 + 5] = '#0000ff';
  const before = ctx.crGrid.slice();
  ctx.crPickSize('l'); // 24x20 -> 48x40, offset (+12,+10)
  assert.equal(ctx.crW, 48); assert.equal(ctx.crH, 40);
  assert.equal(ctx.crGrid.filter(Boolean).length, 3);
  before.forEach((c, i) => {
    if (!c) return;
    const x = i % 24, y = i / 24 | 0;
    assert.equal(ctx.crGrid[(y + 10) * 48 + (x + 12)], c);
  });
});

test('mobile: shrinking canvas crops edges only; undo restores size and drawing', () => {
  const ctx = mobileCtx();
  ctx.crGrid[0] = '#ff0000';           // (0,0) 会被裁掉
  ctx.crGrid[10 * 24 + 12] = '#00ff00'; // (12,10) -> s 偏移 (-4,-2) -> (8,8)
  const before = ctx.crGrid.slice();
  ctx.crPickSize('s');
  assert.equal(ctx.crW, 16); assert.equal(ctx.crH, 16);
  assert.equal(ctx.crGrid.filter(Boolean).length, 1);
  assert.equal(ctx.crGrid[8 * 16 + 8], '#00ff00');
  // 撤销：回到中模板和原画
  const last = ctx.crUndoStack.pop();
  ctx.crRedoStack.push({ g: ctx.crGrid.slice(), w: ctx.crW, h: ctx.crH, z: ctx.crSize });
  ctx.crRestoreSnap(last);
  assert.equal(ctx.crSize, 'm'); assert.equal(ctx.crW, 24); assert.equal(ctx.crH, 20);
  assert.equal(JSON.stringify(ctx.crGrid), JSON.stringify(before));
});
