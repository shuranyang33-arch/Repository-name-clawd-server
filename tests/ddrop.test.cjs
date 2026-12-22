const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

test('desktop panel has no native select left, all four dropdowns are custom', () => {
  assert.equal((src.match(/el\('select'\)|createElement\('select'\)/g) || []).length, 0);
  assert.equal((src.match(/=ddrop\(/g) || []).length, 4);
});

test('rebuilds pause while a dropdown is open or a control is focused', () => {
  assert.match(src, /function buildDress\(\)\{if\(ctrlBusy\(\$\('dress'\)\)\)return;/);
  assert.match(src, /function buildBeachPage\(\)\{const box=\$\('home'\);if\(ctrlBusy\(box\)\)return;/);
  assert.match(src, /function buildMyHomePage\(\)\{const box=\$\('home'\);if\(ctrlBusy\(box\)\)return;/);
  assert.match(src, /if\(ctrlBusy\(\$\('rel'\)\)\)return;buildRel0\(\)/);
});

test('danger zone counts unchanged', () => {
  const count = p => src.split(p).length - 1;
  assert.equal(count('through'), 19);
  assert.equal(count('setBounds'), 2);
  assert.equal(count('fit()'), 38);
  assert.equal(count('poll'), 28);
  assert.equal(count('resize'), 9);
});

// --- run the real helper against a tiny fake DOM ---
class FakeEl {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.children = []; this.parent = null;
    this._cls = new Set(); this.attrs = {}; this.hidden = false; this.textContent = '';
  }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get className() { return [...this._cls].join(' '); }
  get classList() {
    const s = this._cls;
    return { add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c) };
  }
  setAttribute(k, v) { this.attrs[k] = v; }
  append(...kids) { kids.forEach(k => this.appendChild(k)); }
  appendChild(k) { k.parent = this; this.children.push(k); return k; }
  contains(x) { for (let n = x; n; n = n.parent) if (n === this) return true; return false; }
  closest(sel) { for (let n = this; n; n = n.parent) if (match(n, sel)) return n; return null; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    const out = [];
    const walk = n => n.children.forEach(c => { if (match(c, sel)) out.push(c); walk(c); });
    walk(this); return out;
  }
  scrollIntoView() {}
}
function match(el, sel) {
  return sel.split(',').some(part => part.trim().split('.').filter(Boolean).every(c => el._cls.has(c)));
}
function make() {
  const roots = [], handlers = {};
  const document = {
    activeElement: null,
    createElement: t => new FakeEl(t),
    addEventListener: (t, f) => { (handlers[t] ||= []).push(f); },
    querySelectorAll: sel => roots.flatMap(r => [r, ...r.querySelectorAll(sel)]).filter(x => match(x, sel)),
  };
  const ctx = vm.createContext({ document, console });
  const a = src.indexOf('function el(tag,cls,txt)');
  const b = src.indexOf('/* ---------- 统一折叠块');
  assert.ok(a > 0 && b > a);
  vm.runInContext(src.slice(a, b), ctx);
  return { ctx, document, roots, handlers };
}

test('custom dropdown opens, stays open, picks once, closes on outside tap', () => {
  const { ctx, document, roots, handlers } = make();
  const picked = [];
  ctx.__pick = v => picked.push(v);
  const wrap = vm.runInContext("ddrop([['','选择作品类型'],['body','小人'],['outfit','饰品']],'',__pick,'作品类型')", ctx);
  const box = new FakeEl('div'); box.appendChild(wrap); roots.push(box);
  const btn = wrap.children[0], list = wrap.children[1];
  assert.equal(list.hidden, true);
  btn.onclick();
  assert.equal(wrap.classList.contains('open'), true);
  assert.equal(list.hidden, false);
  // while open, a timed rebuild of this area must pause
  ctx.__box = box;
  assert.equal(vm.runInContext('ctrlBusy(__box)', ctx), true);
  // picking the current value closes without firing
  list.children[0].onclick();
  assert.deepEqual(picked, []);
  assert.equal(list.hidden, true);
  // reopen and pick another value
  btn.onclick();
  list.children[2].onclick();
  assert.deepEqual(picked, ['outfit']);
  assert.equal(wrap.classList.contains('open'), false);
  // reopen, then tap outside: closes
  btn.onclick();
  assert.equal(wrap.classList.contains('open'), true);
  handlers.pointerdown.forEach(f => f({ target: new FakeEl('div') }));
  assert.equal(wrap.classList.contains('open'), false);
  assert.equal(vm.runInContext('ctrlBusy(__box)', ctx), false);
  // focused input also pauses rebuilds
  const input = new FakeEl('input'); box.appendChild(input); document.activeElement = input;
  assert.equal(vm.runInContext('ctrlBusy(__box)', ctx), true);
});
