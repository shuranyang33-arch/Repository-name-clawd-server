const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const a = html.indexOf('// ===画板草稿===');
const b = html.indexOf('// ===/画板草稿===');
assert.ok(a > 0 && b > a, 'draft helpers must exist');

const px = (n = 256) => '.'.repeat(n - 1) + 'R';
function ctx() {
  const c = vm.createContext({ UOK: { test: u => typeof u === 'string' && /^[.WRrKGgPpBbNnSYLlACDEFHIJ]{256}(\^[.WRrKGgPpBbNnSYLlACDEFHIJ]{256})*$/.test(u) }, CXK: ['h', 'x', 's', 'g', 'f', 'b', 'v', 'u', 'd', 'q'] });
  vm.runInContext(html.slice(a, b), c);
  return c;
}
const ok = (c, d) => vm.runInContext(`wsDraftOK(${JSON.stringify(d)})`, c);
const good = { u: px(), sleep: '', size: 'm', slot: 'h', type: 'outfit', name: '我的帽子', at: Date.now() };

test('a normal draft is accepted', () => {
  const c = ctx();
  assert.equal(ok(c, good), true);
  assert.equal(ok(c, { ...good, sleep: px(), slot: 'b', type: 'body' }), true);
  for (const type of ['outfit', 'body', 'effects', 'furniture', 'food']) assert.equal(ok(c, { ...good, type }), true);
  for (const size of ['s', 'm', 'l']) assert.equal(ok(c, { ...good, size }), true);
});

test('damaged or foreign drafts are refused', () => {
  const c = ctx();
  assert.equal(ok(c, null), false);
  assert.equal(ok(c, 'x'), false);
  assert.equal(ok(c, { ...good, u: 'nope' }), false);
  assert.equal(ok(c, { ...good, u: 5 }), false);
  assert.equal(ok(c, { ...good, sleep: 'bad' }), false);
  assert.equal(ok(c, { ...good, size: 'huge' }), false);
  assert.equal(ok(c, { ...good, slot: 'z' }), false);
  assert.equal(ok(c, { ...good, type: 'sticker' }), false);
  assert.equal(ok(c, { ...good, at: 'yesterday' }), false);
  assert.equal(ok(c, { ...good, name: null }), false);
});

test('the change key ignores the save time but sees every drawing change', () => {
  const c = ctx();
  const key = d => vm.runInContext(`wsDraftKey(${JSON.stringify(d)})`, c);
  assert.equal(key(good), key({ ...good, at: good.at + 99999 }));
  assert.notEqual(key(good), key({ ...good, u: px().slice(0, 255) + 'W' }));
  assert.notEqual(key(good), key({ ...good, name: '别的名字' }));
  assert.notEqual(key(good), key({ ...good, slot: 'x' }));
  assert.notEqual(key(good), key({ ...good, size: 'l' }));
});

test('the workshop saves drafts only for new creations and clears them after a save', () => {
  const tick = html.slice(html.indexOf('function wsDraftBuild'), html.indexOf('async function wsResumeDraft'));
  assert.ok(/if\(!wsPix\|\|wsEditItem\|\|wsPack\|\|wsSel/.test(tick), 'not while editing an item, a sticker pack, or holding a lasso selection');
  assert.ok(/cloudSave\(\);wsEditItem=it;[^\n]*\r?\n\s*wsDraftClear\(\);/.test(html), 'a successful save clears the draft');
  assert.ok(/async function startCreative\(\)\{if\(await wsResumeDraft\(\)\)return;/.test(html));
  assert.ok(/f:async\(\)=>\{if\(await wsResumeDraft\(\)\)return;/.test(html));
  assert.ok(/setInterval\(wsDraftTick,8000\)/.test(html));
});
