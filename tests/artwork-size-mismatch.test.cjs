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

/* 414 乱码：作品实际是大模板(48x40=1920)但 z 被改成中模板(m)后，
   编辑器曾按 z 开 24x20 画布把图压采样成乱码，保存还会覆盖原作。
   z 是显示缩放，画布必须按作品实际像素开。 */
function desktopCtx() {
  const code = [
    slice(page, 'const CUS=', '\n'),
    slice(page, 'const wsKey=', '\n'),
    slice(page, 'function wsTemplateDims(', '\n'),
    slice(page, 'function wsResizeMap(', '\n'),
    slice(page, 'function wsFrameMap(', '\n'),
    slice(page, 'function wsLoad(', '\nfunction wsSaveSizeDraft')
  ].join('\n');
  const ctx = vm.createContext({
    wsPack: false, wsSize: 'm', wsKeepZ: '', wsLoadSize: '', wsCustom: { w: 48, h: 40, mode: 'd' },
    wsFr: [], wsFi: 0, wsAltFr: [new Map()], wsAltFi: 0, wsSleepSeed: null, wsSleepMode: false,
    wsPal: [], wsPix: null, wsHist: [], wsRedoHist: [], wsTxn: null, wsSizeDrafts: {},
    wsZoom: 1, wsPanX: 0, wsPanY: 0, wsFps: 300, wsCrop: {}, wsCropPos: {},
    validSize: z => (['s', 'm', 'l'].includes(z) ? z : 'm'),
    UOK: { test: () => false }, console
  });
  vm.runInContext(code, ctx);
  return ctx;
}

test('desktop: editing a large artwork whose z was adapted to m keeps every pixel', () => {
  const ctx = desktopCtx();
  const cells = Array(1920).fill('.');
  cells[0] = 'R'; cells[47] = 'G'; cells[39 * 48] = 'B'; cells[1919] = 'Y'; cells[20 * 48 + 24] = 'K';
  ctx.wsLoad(cells.join(''), '', 'm');
  assert.equal(ctx.wsSize, 'l'); // 按实际像素开大画布，不按 z
  assert.equal(ctx.wsKeepZ, 'm'); // 显示缩放记着，保存时保留
  assert.equal(ctx.wsLoadSize, 'l');
  assert.equal(ctx.wsFr[0].size, 5);
  assert.equal(ctx.wsFr[0].get('0,0'), 'R');
  assert.equal(ctx.wsFr[0].get('47,0'), 'G');
  assert.equal(ctx.wsFr[0].get('0,39'), 'B');
  assert.equal(ctx.wsFr[0].get('47,39'), 'Y');
  assert.equal(ctx.wsFr[0].get('24,20'), 'K');
});

test('desktop: small artwork adapted to l still opens on the small canvas', () => {
  const ctx = desktopCtx();
  const cells = Array(256).fill('.'); cells[255] = 'R';
  ctx.wsLoad(cells.join(''), '', 'l');
  assert.equal(ctx.wsSize, 's');
  assert.equal(ctx.wsKeepZ, 'l');
  assert.equal(ctx.wsFr[0].get('15,15'), 'R');
});

test('desktop: save preserves display z only when canvas size was not switched', () => {
  assert.match(page, /z=wsKeepZ&&wsSize===wsLoadSize\?wsKeepZ:validSize\(wsSize\)/);
});

test('desktop: editing the worn own artwork targets that item, not a stale one', () => {
  assert.match(page, /if\(mine\)\{wsEditItem=mine;wsProp=null;wsCopySrc=null;wsNoList=false;wsLoad\(u,[^)]*\);wsName=mine\.n;/);
});

test('mobile: thumbnail and editor derive size from actual pixels, code keeps custom header', () => {
  assert.match(mobile, /function crThumb\(art\)\{const hdr=cxHeader\(art\.u\),fl=\(cxFr\(art\.u\)\[0\]\|\|''\)\.length/);
  assert.match(mobile, /fl===256\?'s':fl===1920\?'l':fl===480\?'m':validSize\(art\.z\)/);
  assert.match(mobile, /const head=cxHeader\(art\.u\)\?\.\[0\]\|\|'',sp=art\.u\.slice\(head\.length\)\.split\('~'\)/);
  assert.match(mobile, /u:head\+crRle\(sp\[0\]\)/);
});
