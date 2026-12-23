const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const mobile = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');

test('recent colors are capped and collapsed to one row with expand toggle', () => {
  assert.match(src, /\.slice\(0,60\),wsRecOpen=false/);
  assert.match(src, /WSREC=out\.slice\(0,60\)/);
  assert.match(src, /function wsRecentRow\(recent,onPick\)/);
  assert.match(src, /recent\.slice\(0,SHOW\)/);
  assert.match(src, /展开全部/);
});

test('wsRecentRow really shows 14 + toggle, expands to all, picks color', () => {
  const start = src.indexOf('function wsRecentRow');
  const end = src.indexOf("const WSBASE=", start);
  const code = src.slice(start, end);
  class El {
    constructor(tag, cls, text) {
      this.tagName = tag; this.className = cls || ''; this.textContent = text || '';
      this.children = []; this.style = {}; this.attrs = {};
    }
    appendChild(c) { c.parent = this; this.children.push(c); return c; }
    setAttribute(k, v) { this.attrs[k] = v; }
    querySelectorAll(sel) { return this.children.filter(c => c.tagName === sel); }
    remove() { this.parent.children = this.parent.children.filter(c => c !== this); }
  }
  const ctx = {
    el: (t, c, x) => new El(t, c, x),
    T: x => x,
    L3: (zh) => zh,
    wsRecOpen: false,
  };
  vm.createContext(ctx);
  vm.runInContext(code + '\nthis.wsRecentRow = wsRecentRow;', ctx);
  const colors = Array.from({ length: 30 }, (_, i) => '#' + String(i).padStart(6, '0'));
  let picked = null;
  const row = ctx.wsRecentRow(colors, c => { picked = c; });
  const btns = () => row.children.filter(c => c.tagName === 'button');
  assert.equal(btns().length, 15); // 14 colors + expand
  assert.match(btns()[14].textContent, /展开全部 30/);
  btns()[3].onclick();
  assert.equal(picked, colors[3]);
  btns()[14].onclick(); // expand
  assert.equal(btns().length, 31);
  assert.equal(btns()[30].textContent, '收起');
  btns()[30].onclick(); // collapse
  assert.equal(btns().length, 15);
});

test('main palette collapses extras but keeps eraser visible', () => {
  assert.ok(src.includes("pal-extra"));
  assert.match(src, /\.pal\.pal-collapsed \.pal-extra\{display:none\}/);
  assert.match(src, /palKeys\.length>24/);
});

test('toolbar is one row, tools share width', () => {
  assert.match(src, /\.ws-tools \.tool-buttons\{flex-wrap:nowrap;width:100%\}/);
  assert.match(src, /button\.ws-tool\{flex:1 1 0;min-width:0\}/);
});

test('painting: coalesced events, throttled preview, cached panel colors', () => {
  assert.match(src, /e\.getCoalescedEvents\?e\.getCoalescedEvents\(\):\[e\]/);
  assert.match(src, /const schedulePreview=/);
  assert.match(src, /if\(moved\)\{render\(\);schedulePreview\(\)\}/);
  assert.match(src, /panelBg=panelStyle\.backgroundColor/);
  assert.equal((src.match(/getComputedStyle\(panel\)/g) || []).length, 1);
  assert.match(mobile, /getCoalescedEvents/);
});

test('save area is one tidy box and stays in expanded footer', () => {
  assert.match(src, /const saveBox=el\('div','ws-savebox'\)/);
  assert.match(src, /c\.includes\('ws-savebox'\)/);
  assert.match(src, /\.ws-savebox\{display:flex/);
});

test('danger zone counts unchanged', () => {
  const count = p => src.split(p).length - 1;
  assert.equal(count('through'), 20);
  assert.equal(count('setBounds'), 2);
  assert.equal(count('fit()'), 45);
  assert.equal(count('poll'), 37);
  assert.equal(count('resize'), 12);
});
