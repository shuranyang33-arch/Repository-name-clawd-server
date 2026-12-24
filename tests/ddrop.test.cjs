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

test('artwork type dropdown always offers sticker pack, even when editing an existing item', () => {
  // 江月打开已有小人再想存成表情包，下拉里却没有「表情包」：旧代码编辑已有作品时把 pack 滤掉了。
  assert.match(src, /\['pack','😆 表情包'\]/);
  assert.doesNotMatch(src, /wsEditItem\|\|x\[0\]!=='pack'/);
  // 选表情包保存是新建一套，不改原作品
  assert.match(src, /wsOutputType==='pack'&&!wsProp\?savePackFromCanvas\(\)/);
});

test('rebuilds pause while a dropdown is open or a control is focused', () => {
  assert.match(src, /function buildDress\(\)\{mobSyncArts\(\);if\(ctrlBusy\(\$\('dress'\)\)\)return;/);
  assert.match(src, /function buildBeachPage\(\)\{const box=\$\('home'\);if\(ctrlBusy\(box\)\)return;/);
  assert.match(src, /function buildMyHomePage\(\)\{const box=\$\('home'\);if\(ctrlBusy\(box\)\)return;/);
  assert.match(src, /if\(ctrlBusy\(\$\('rel'\)\)\)return;buildRel0\(\)/);
});

test('danger zone counts unchanged', () => {
  const count = p => src.split(p).length - 1;
  assert.equal(count('through'), 20);
  assert.equal(count('setBounds'), 2);
  assert.equal(count('fit()'), 45);
  assert.equal(count('poll'), 37);
  assert.equal(count('resize'), 12);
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
  // button label and highlight follow the pick even when the panel is not rebuilt
  // (作品显示方式: picking 范围更大 used to leave the button saying 更精细)
  assert.equal(btn.children[0].textContent, '饰品');
  assert.equal(list.children[2].className, 'on');
  assert.equal(list.children[2].attrs['aria-selected'], 'true');
  assert.equal(list.children[0].className, '');
  // picking the now-current value again does not refire; picking back does
  btn.onclick();
  list.children[2].onclick();
  assert.deepEqual(picked, ['outfit']);
  btn.onclick();
  list.children[1].onclick();
  assert.deepEqual(picked, ['outfit', 'body']);
  assert.equal(btn.children[0].textContent, '小人');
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

test('ddrop list actual computed display: hidden really hides, open really shows', () => {
  // .ddrop-list{display:flex} 会盖掉 hidden 属性的默认 display:none，
  // 以前点选后 list.hidden=true 但画面还展开，收不回去。这里按 CSS 级联算实际 display。
  const rules = [];
  for (const m of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim().split(',').map(x => x.trim());
    const dm = m[2].match(/(?:^|;)display\s*:\s*([^;!]+)(!important)?/);
    if (!dm) continue;
    for (const s of sel) if (/^\.ddrop-list(\[hidden\])?$/.test(s))
      rules.push({ sel: s, display: dm[1].trim(), important: !!dm[2], order: rules.length });
  }
  assert.ok(rules.length >= 2, '应有 .ddrop-list 和 .ddrop-list[hidden] 两条 display 规则');
  const computed = hidden => {
    const hit = rules.filter(r => r.sel === '.ddrop-list' || (hidden && r.sel === '.ddrop-list[hidden]'));
    // 级联：!important > 特异性（类+属性 > 类）> 顺序
    hit.sort((a, b) => (a.important - b.important) || ((a.sel.includes('[') ? 2 : 1) - (b.sel.includes('[') ? 2 : 1)) || (a.order - b.order));
    return hit.length ? hit[hit.length - 1].display : 'block'; // 无规则时 hidden 默认 none 由 UA 样式给
  };
  assert.equal(computed(true), 'none', 'hidden 时实际 display 必须是 none');
  assert.equal(computed(false), 'flex', '打开时实际 display 必须是 flex');
});
