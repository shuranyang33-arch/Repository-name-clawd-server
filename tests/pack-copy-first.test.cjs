const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

function extract(name) {
  const a = src.indexOf('function ' + name + '(');
  assert.ok(a > 0, name + ' exists');
  let depth = 0;
  for (let i = src.indexOf('{', a); i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(a, i + 1);
  }
  throw new Error('unbalanced ' + name);
}

test('sticker pack offers copy-first in the grid and on a new canvas, in three languages', () => {
  assert.match(src, /复制第一张','Copy first','Erste kopieren/);
  assert.match(src, /复制第一张当模板','📋 Copy first as template','📋 Erste als Vorlage kopieren/);
  assert.match(src, /c\.onclick=\(\)=>openPackWS\(pk,pk\.s\.length,true\)/);
  // canvas button only while making a new sticker, never over an existing saved one
  assert.match(src, /if\(wsPack\.pk\.s\.length&&wsPack\.i>=wsPack\.pk\.s\.length\)\{const cp1=/);
});

test('copy-first opens a new slot loaded from the first sticker, label cleared', () => {
  const loaded = [];
  const ctx = vm.createContext({
    wsPack: null, wsLbl: '旧名', wsPix: {},
    wsLoad: u => loaded.push(u),
    openWS: () => loaded.push('open'),
  });
  vm.runInContext(extract('openPackWS'), ctx);
  const pk = { s: [{ l: '开心', u: 'FIRST' }, { l: '难过', u: 'SECOND' }] };
  ctx.__pk = pk;
  vm.runInContext('openPackWS(__pk, __pk.s.length, true)', ctx);
  assert.deepEqual(loaded, ['FIRST', 'open']);
  assert.equal(ctx.wsPack.i, 2); // new slot: savePk appends instead of overwriting
  assert.equal(ctx.wsLbl, '');
  assert.equal(pk.s[0].u, 'FIRST'); // first sticker untouched
});

test('copyFirstPk lays the first sticker (all frames + palette) on the new canvas, undoably', () => {
  const calls = [];
  const ctx = vm.createContext({
    wsPack: { pk: { s: [{ l: '开心', u: 'F1^F2~aabbcc' }] }, i: 1 },
    wsFr: [new Map()], wsFi: 0, wsPix: null,
    wsAltFr: [new Map([['0,0', 'R']])], wsAltFi: 0, wsSleepMode: true, wsPal: [],
    cxFr: u => u.split('~')[0].split('^'),
    wsFrameMap: f => new Map([['0,0', f]]),
    cxPal: () => ({ a: '#aabbcc' }),
    wsSnap: () => calls.push('snap'),
    wsCommit: () => calls.push('commit'),
    openWS: () => calls.push('open'),
  });
  vm.runInContext(extract('copyFirstPk'), ctx);
  vm.runInContext('copyFirstPk()', ctx);
  assert.deepEqual(calls, ['snap', 'commit', 'open']); // through the undo stack
  assert.equal(ctx.wsFr.length, 2);
  assert.equal(ctx.wsFr[0].get('0,0'), 'F1');
  assert.equal(ctx.wsFr[1].get('0,0'), 'F2');
  assert.equal(ctx.wsPix, ctx.wsFr[0]);
  assert.equal(ctx.wsPal.join(','), '#aabbcc');
  assert.equal(ctx.wsSleepMode, false);
  assert.equal(ctx.wsAltFr[0].size, 0);
  // editing an existing sticker: refuses, so it cannot clobber a saved one
  ctx.wsPack.i = 0;
  vm.runInContext('copyFirstPk()', ctx);
  assert.deepEqual(calls, ['snap', 'commit', 'open']);
});
