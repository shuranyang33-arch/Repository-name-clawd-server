const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const desk = read('clawd2/index.html'), phone = read('mobile.html');
const block = s => { const a = s.indexOf('const LIFE_STOCKS='), b = s.indexOf('const LIFE_NEWS=') > 0 && s.indexOf('const LIFE_NEWS=') > a ? s.indexOf('const LIFE_NEWS=') : s.indexOf('const MKI='); assert.ok(a >= 0 && b > a); return s.slice(a, b).trim(); };

test('phone prices use exactly the same algorithm as the computer', () => {
  assert.equal(block(phone), block(desk));
  const run = src => { const c = vm.createContext({}); vm.runInContext(src + ';globalThis.out=LIFE_STOCKS.map(([id])=>[id,[0,1,500,100000,987654,Math.floor(1797170000000/LIFE_SLOT)].map(s=>lifeStockPrice(id,s))])', c); return JSON.stringify(c.out); };
  assert.equal(run(block(phone)), run(block(desk)));
});

test('computer answers a phone request and pushes holdings after each trade', () => {
  assert.match(desk, /if\(k==='mktask'\)\{if\(p\.by===myBy\(\)\)marketToPhone\(m\.peer\);return\}/);   // 只回答自己的手机
  assert.match(desk, /pos\.c=Math\.round\(pos\.c\*100\)\/100;saveHome\(\);saveLife\(\);homeRefresh\(\);marketToPhones\(\);/);
  assert.match(desk, /filter\(p=>p\.isMe&&!p\.sameTab&&p\.presence\?\.mob\)/);                              // 只推给自己的手机
  assert.match(desk, /fr:'mkt',\.\.\.marketSnap\(\)/);
});

test('phone only accepts holdings from its own computer, and has no way to trade', () => {
  assert.match(phone, /if\(d\.fr==='mkt'\)\{if\(m\.by===ME\.u&&!from\?\.presence\?\.mob\)mkSave\(d\);return\}/);
  assert.doesNotMatch(phone, /fr:'mkbuy'|fr:'mksell'|fr:'mktrade'/);
  assert.match(phone, /<button data-t="mk">股票<\/button>/);
  assert.match(phone, /<section id="s-mk">/);
});

test('phone sanitises the holdings it receives', () => {
  const m = /function mkSave\(d\)\{[\s\S]*?if\(tab==='mk'\)renderMk\(\)\}/.exec(phone); assert.ok(m);
  const store = {}, ctx = vm.createContext({ LIFE_STOCKS: [['kelp'], ['xq']], ls: { set: (k, v) => { store[k] = v }, get: () => null }, tab: 'fr', renderMk() {}, Date });
  vm.runInContext(m[0] + ';globalThis.mkSave=mkSave; globalThis.get=()=>MK', ctx);
  ctx.mkSave({ pos: { kelp: [3, 36.5], xq: ['x', -5] }, coins: 99.9, on: 1 });
  const k = JSON.parse(JSON.stringify(ctx.get()));
  assert.deepEqual(k.pos, { kelp: [3, 36.5], xq: [0, 0] });
  assert.equal(k.coins, 99); assert.equal(k.on, true);
  ctx.mkSave({ pos: null, coins: 'lots' });
  assert.equal(ctx.get().coins, 0);
});
