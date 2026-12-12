const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const m = /const ANIM=300,FPSL=[\s\S]*?animIx=\(n,ms\)=>[^;]*;/.exec(source);
assert.ok(m);
test('frame speed: a piece can run at its own speed, bad values fall back to the default', () => {
  let now = 0;
  const ctx = vm.createContext({ Date: { now: () => now }, cxFr: u => u.split('^') });
  vm.runInContext(m[0] + ';globalThis.ix=animIx;globalThis.list=FPSL.map(x=>x[0])', ctx);
  now = 650;
  assert.equal(ctx.ix(4, 120), 5 % 4);          // 650/120 = 5
  assert.equal(ctx.ix(4, 500), 1);              // 650/500 = 1
  assert.equal(ctx.ix(4), 2);                   // default 300 ms: 650/300 = 2
  assert.equal(ctx.ix(4, 5), 2);                // out-of-range speed ignored
  assert.equal(ctx.ix(1, 120), 0);              // a single frame never animates
  assert.deepEqual(Array.from(ctx.list), [500, 300, 200, 120]);
});
test('frame speed is part of the saved item, the worn look and the editor preview', () => {
  assert.match(source, /if\(wsFps!==300\)it\.fps=wsFps;else delete it\.fps/);
  assert.match(source, /cxFps\[it\.k\]=it\.fps/);
  assert.match(source, /cxFps\[wsSlot\]=wsFps/);
  assert.match(source, /v>=80&&v<=1000\)cxFps\[k\]=Math\.round\(v\)/);
});

test('canvas zoom: wheel zooms, right/middle drag pans, lock freezes the view, left button still draws', () => {
  assert.match(source, /viewport\.addEventListener\('wheel',e=>\{if\(wsZoomLock\)return;e\.preventDefault\(\);zoomAt\(/);
  assert.match(source, /if\(e\.button===2\|\|e\.button===1\)\{e\.preventDefault\(\);if\(wsZoomLock\|\|wsZoom<=1\.001\)return;/);
  assert.match(source, /if\(e\.button!==0\)return;if\(wsTool==='select'\)/);
  assert.match(source, /size=Math\.min\(r\.width\/fw,r\.height\/fh\)\*wsZoom/);
  assert.match(source, /store\.set\('clawd-wszl',wsZoomLock\)/);
});

test('deleting a selection drops the lifted pixels as one undoable step; Delete key and button both use it', () => {
  assert.match(source, /const selRemove=\(\)=>\{if\(!wsSel\)return false;wsSel=null;wsCommit\(\)/);
  assert.match(source, /e\.key==='Delete'\|\|e\.key==='Backspace'\)&&wsLook&&wsSel&&wsSelDel/);
});

test('after a new work is saved the editor keeps editing that same item (no duplicate on the next save, no leftover draft)', () => {
  assert.match(source, /cloudSave\(\);wsEditItem=it;[^\n]*\n\s*wsDraftClear\(\);/);
  assert.match(source, /function wsDraftBuild\(\)\{if\(!wsPix\|\|wsEditItem\|\|wsPack/);
});
