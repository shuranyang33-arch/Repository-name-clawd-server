const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const a = src.indexOf('let focOn=null'), b = src.indexOf('setInterval(syncFocus,400);');
assert.ok(a > 0 && b > a);
function make(mode = 'chat') {
  const calls = [], handlers = {}, timers = [];
  const doc = { addEventListener: (t, f) => { (handlers[t] ||= []).push(f); }, activeElement: null };
  const ctx = vm.createContext({
    document: doc, window: { addEventListener() {} }, calls, mode, asking: null, console,
    desktop: { window: { setFocusable: v => { calls.push(v); return Promise.resolve(); } } }, ST_MENU: false,
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: () => {},
  });
  vm.runInContext(src.slice(a, b), ctx);
  const el = tag => ({ matches: s => s.split(',').includes(tag), closest: s => s.split(',').includes(tag) ? el(tag) : null });
  return { calls, handlers, timers, el, fire: (t, e) => (handlers[t] || []).forEach(f => f(e)), ctx };
}
test('hovering a dropdown makes the window focusable before the click', () => {
  const m = make('chat');
  m.fire('pointerover', { target: m.el('select') });
  assert.deepEqual(m.calls, [true]);
});
test('hovering a plain button does not make the window focusable', () => {
  const m = make('chat');
  m.fire('pointerover', { target: m.el('button') });
  assert.equal(m.calls.includes(true), false);
});
test('moving away releases it after a short delay', () => {
  const m = make('chat');
  m.fire('pointerover', { target: m.el('select') });
  m.fire('pointerout', { target: m.el('select') });
  const t = m.timers.find(x => x.ms === 700);
  assert.ok(t);
  t.f();
  assert.deepEqual(m.calls, [true, false]);
});
test('outside the chat panel hovering an input does not steal focus', () => {
  const m = make('idle');
  m.fire('pointerover', { target: m.el('input') });
  assert.equal(m.calls.includes(true), false);
});
