const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const desktop = fs.readFileSync(path.join(root, 'clawd2', 'index.html'), 'utf8');
const mobile = fs.readFileSync(path.join(root, 'mobile.html'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const colors = 'ACDEFHIJ' + Array.from({ length: 17273 }, (_, i) => String.fromCharCode(0x4000 + i)).join('');

function validator(source, name, end) {
  const start = source.indexOf(`const ${name}`);
  assert.notEqual(start, -1);
  const stop = source.indexOf(end, start);
  assert.notEqual(stop, -1);
  return vm.runInNewContext(`${source.slice(start, stop)}; ${name}`);
}

test('desktop, phone and server agree on old and multi-color artwork', () => {
  const checks = [
    validator(desktop, 'UOK', ',CXK='),
    validator(mobile, 'UOK', ',cxDim='),
    validator(server, 'SEA_U', '; const SEA_K'),
  ];
  const palette = Array.from({ length: 12 }, (_, i) => (0x102030 + i).toString(16)).join('');
  const samples = [
    ['R'.repeat(480), true],
    [Array(24).fill('R'.repeat(480)).join('^'), true],
    [Array(25).fill('R'.repeat(480)).join('^'), false],
    ['@96x80d:' + 'R'.repeat(7680), true],
    ['@96x80e:' + Array(8).fill('R'.repeat(7680)).join('^'), true],
    ['@96x80e:' + Array(24).fill('R'.repeat(7680)).join('^'), true],
    ['@96x80e:' + Array(25).fill('R'.repeat(7680)).join('^'), false],
    ['@3x2e:R.....^.....R', true],
    ['@3x2d:R....', false],
    ['@97x80d:' + 'R'.repeat(7760), false],
    ['@3x2d:R.....^R....', false],
    [colors.slice(0, 8) + '.'.repeat(472) + '~' + palette.slice(0, 48), true],
    [colors.slice(0, 12) + '.'.repeat(468) + '~' + palette, true],
    [colors.slice(0, 12) + '.'.repeat(467) + '~' + palette, false],
    ['Z'.repeat(480), false],
  ];
  for (const [art, valid] of samples) {
    for (const check of checks) assert.equal(check.test(art), valid);
  }
});

test('sticker packs allow up to 24 frames per sticker but no more than eight stickers', () => {
  const start = desktop.indexOf('const EPI=');
  const end = desktop.indexOf('const okE=', start);
  assert.ok(start >= 0 && end > start);
  const desktopPack = vm.runInNewContext(`${desktop.slice(start, end)}; EPK`);
  const serverPack = validator(server, 'EPK', ';');
  const sticker = frames => '笑:' + Array(frames).fill('R'.repeat(480)).join('^');
  for (const check of [desktopPack, serverPack]) {
    assert.equal(check.test(sticker(24)), true);
    assert.equal(check.test(sticker(25)), false);
    assert.equal(check.test(Array(8).fill(sticker(1)).join('|')), true);
    assert.equal(check.test(Array(9).fill(sticker(1)).join('|')), false);
  }
});

test('long codes preserve maximum-size multi-frame artwork and its colors', () => {
  const start = desktop.indexOf('function rle(');
  const end = desktop.indexOf('function longCode(', start);
  assert.ok(start >= 0 && end > start);
  const context = vm.createContext({ WS_MAX_FRAMES: 24 });
  vm.runInContext(`const cxHeader=u=>/^@([1-9]\\d?)x([1-9]\\d?)([de]):/.exec(u);
    ${desktop.slice(start, end)} globalThis.roundTrip=u=>unrle(rle(u));`, context);
  const frame = ('R.'.repeat(3839)) + colors[8] + 'R';
  const art = '@96x80e:' + Array(24).fill(frame).join('^') + '~' + '123456'.repeat(9);
  assert.equal(context.roundTrip(art), art);
  assert.throws(() => context.roundTrip('@96x80e:' + Array(25).fill(frame).join('^')), /超过大小限制/);
});

test('custom-size accessories use the same fit on desktop and phone', () => {
  function renderer(source, isMobile) {
    const fitStart = source.indexOf('const FIT_DEFAULT=');
    const fitEnd = source.indexOf(isMobile ? 'function cleanLook(' : 'const ANIM=', fitStart);
    const dimStart = source.indexOf(isMobile ? ',cxDim=u=>' : 'const cxDim=u=>');
    const dimEnd = source.indexOf(isMobile ? ',CXK=' : 'const cxTop=', dimStart);
    assert.ok(fitStart >= 0 && fitEnd > fitStart && dimStart >= 0 && dimEnd > dimStart);
    const dim = isMobile ? 'const ' + source.slice(dimStart + 1, dimEnd) : source.slice(dimStart, dimEnd);
    const context = vm.createContext({});
    vm.runInContext(`
      const SIZE_FACTOR={s:.8,m:1,l:1.25}, validSize=z=>Object.hasOwn(SIZE_FACTOR,z)?z:'m';
      const CXDIM_O=new Map();
      const cxHeader=u=>/^@([1-9]\\d?)x([1-9]\\d?)([de]):/.exec(u);
      const cxPx=u=>u.replace(/^@[1-9]\\d?x[1-9]\\d?[de]:/,'').split('~')[0].split('^')[0];
      ${source.slice(fitStart, fitEnd)}
      ${dim};
      globalThis.paint=(u,look)=>{const d=cxDim(u);return fitPoint(look,'h',d.x0,d.y0,d.s,d.s)};
    `, context);
    return context.paint;
  }
  const desktopPaint = renderer(desktop, false), mobilePaint = renderer(mobile, true);
  const fit = { crab: { scale: 1.2, dx: .5, dy: -1 }, person: { scale: .8, dx: -1, dy: 1.5 } };
  for (const mode of ['d', 'e']) for (const person of [false, true]) {
    const u = `@96x80${mode}:R` + '.'.repeat(7679);
    const look = { cx: { h: u, ...(person ? { b: 'R'.repeat(480) } : {}) }, cxFit: { h: fit }, cxZ: { h: 'm', b: 'l' } };
    assert.deepEqual(Array.from(desktopPaint(u, look)), Array.from(mobilePaint(u, look)));
  }
  assert.notDeepEqual(
    Array.from(desktopPaint('@96x80d:R', { cx: { h: 'R' }, cxFit: { h: fit } })),
    Array.from(desktopPaint('@96x80e:R', { cx: { h: 'R' }, cxFit: { h: fit } }))
  );
});

test('reopening a character keeps separate awake and sleep colors', () => {
  const start = desktop.indexOf('function wsLoad(');
  const end = desktop.indexOf('function wsSaveSizeDraft(', start);
  assert.ok(start >= 0 && end > start);
  const context = vm.createContext({ CUS: colors });
  vm.runInContext(`
    let wsCrop, wsCropPos, wsSizeDrafts, wsSize, wsCustom, wsFr, wsFi, wsPix, wsAltFr, wsAltFi, wsSleepSeed,
      wsSleepMode, wsPal, wsHist, wsRedoHist, wsTxn;
    const validSize = x => x, UOK = {test: () => true};
    const cxHeader = () => null;
    const cxFr = u => u.split('~')[0].split('^');
    const cxPal = u => {const h = u.split('~')[1] || '', p = {};
      for (let i = 0; i * 6 < h.length; i++) p[CUS[i]] = '#' + h.slice(i * 6, i * 6 + 6);
      return p};
    const wsFrameMap = frame => new Map([...frame].map((c, i) => [i, c]).filter(([, c]) => c !== '.'));
    const wsMap = u => wsFrameMap(cxFr(u)[0]);
    ${desktop.slice(start, end)}
    globalThis.load = wsLoad;
    globalThis.result = () => ({frames: wsFr, sleep: wsAltFr[0], palette: wsPal});
  `, context);

  const palette = Array.from({ length: 12 }, (_, i) => (0x102030 + i).toString(16));
  const awake = colors.slice(0, 12) + '.'.repeat(468) + '~' + palette.join('');
  const asleep = 'A' + '.'.repeat(479) + '~abcdef';
  context.load(awake, asleep, 'm');
  const state = context.result();
  for (let i = 0; i < 12; i++) {
    assert.equal(state.palette[colors.indexOf(state.frames[0].get(i))], '#' + palette[i]);
  }
  assert.equal(state.palette[colors.indexOf(state.sleep.get(0))], '#abcdef');
});
