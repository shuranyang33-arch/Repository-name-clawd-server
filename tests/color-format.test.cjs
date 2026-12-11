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
    [colors.slice(0, 8) + '.'.repeat(472) + '~' + palette.slice(0, 48), true],
    [colors.slice(0, 12) + '.'.repeat(468) + '~' + palette, true],
    [colors.slice(0, 12) + '.'.repeat(467) + '~' + palette, false],
    ['Z'.repeat(480), false],
  ];
  for (const [art, valid] of samples) {
    for (const check of checks) assert.equal(check.test(art), valid);
  }
});

test('reopening a character keeps separate awake and sleep colors', () => {
  const start = desktop.indexOf('function wsLoad(');
  const end = desktop.indexOf('function wsSaveSizeDraft(', start);
  assert.ok(start >= 0 && end > start);
  const context = vm.createContext({ CUS: colors });
  vm.runInContext(`
    let wsCrop, wsCropPos, wsSizeDrafts, wsSize, wsFr, wsFi, wsPix, wsSleepPix,
      wsSleepMode, wsPal, wsHist, wsRedoHist, wsTxn;
    const validSize = x => x, UOK = {test: () => true};
    const cxFr = u => u.split('~')[0].split('^');
    const cxPal = u => {const h = u.split('~')[1] || '', p = {};
      for (let i = 0; i * 6 < h.length; i++) p[CUS[i]] = '#' + h.slice(i * 6, i * 6 + 6);
      return p};
    const wsFrameMap = frame => new Map([...frame].map((c, i) => [i, c]).filter(([, c]) => c !== '.'));
    const wsMap = u => wsFrameMap(cxFr(u)[0]);
    ${desktop.slice(start, end)}
    globalThis.load = wsLoad;
    globalThis.result = () => ({frames: wsFr, sleep: wsSleepPix, palette: wsPal});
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
