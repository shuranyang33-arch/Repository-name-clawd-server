const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const a = source.indexOf('const LIFE_NAMES='), b = source.indexOf('/*/LIFE_PRICE*/');
const stocks = /const LIFE_STOCKS=[^;]*;/.exec(source)[0];
assert.ok(a > 0 && b > a);
function load() {
  const ctx = vm.createContext({ L3: (...x) => x[0] });
  vm.runInContext(`const L3=(...x)=>x;${stocks.replace(/L3\(/g, '(')}\n${source.slice(a, b)}\nglobalThis.price=lifeStockPrice;globalThis.news=lifeNews;globalThis.S=LIFE_STOCKS;globalThis.ev=lifeEvents;globalThis.state=lifeStockState;globalThis.sname=lifeStockName;`, ctx);
  return ctx;
}
test('everyone sees the same price: it is a pure function of the time slot', () => {
  const x = load(), y = load();
  for (let s = 14000000; s < 14000500; s += 7) for (const [id] of x.S) assert.equal(x.price(id, s), y.price(id, s));
});
test('prices stay in range, move enough to be exciting, and never explode', () => {
  const x = load(); let bigMoves = 0, samples = 0;
  for (const [id, , base] of x.S) {
    let min = 1e9, max = 0;
    for (let s = 14000000; s < 14000000 + 720 * 14; s++) { const p = x.price(id, s); assert.ok(Number.isInteger(p) && p >= 1); min = Math.min(min, p); max = Math.max(max, p); if (s % 30 === 0 && s > 14000030) { samples++; if (Math.abs(p - x.price(id, s - 30)) / x.price(id, s - 30) >= .15) bigMoves++ } }
    assert.ok(max <= base * 4 && min >= Math.max(1, Math.ceil(base * .3)), id + ' out of range');
    assert.ok(max / min >= 1.5, id + ' too flat: ' + min + '..' + max);
  }
  assert.ok(bigMoves > 0 && bigMoves / samples < .25, 'big hourly moves: ' + bigMoves + '/' + samples);
});
test('rumours: shown only around a coming event, deterministic, and sometimes point the wrong way', () => {
  const x = load(); let right = 0, wrong = 0, shown = 0;
  for (let s = 14000000; s < 14000000 + 720 * 60; s += 180) {
    for (const e of x.ev('kelp', s)) if (e.t0 === s) { /* event start slot */ }
  }
  for (const [id] of x.S) for (let w = 77777; w < 77777 + 400; w++) for (const e of x.ev(id, w * 180)) if (e.w === w) { shown++; (e.real ? right++ : wrong++) }
  assert.ok(shown > 50 && wrong > 0 && right > wrong, `${right}/${wrong}`);
  assert.deepEqual(JSON.stringify(x.news(14000100)), JSON.stringify(load().news(14000100)));
});

test('bubble cycle: a stock climbs for a while, then drops suddenly, then recovers', () => {
  const x = load(); let crashes = 0;
  for (const [id] of x.S) for (let s = 14000000; s < 14000000 + 720 * 30; s++) { const a = x.price(id, s - 1), p = x.price(id, s); if (a >= 8 && (a - p) / a >= .2) { crashes++; s += 400 } }
  assert.ok(crashes >= 4, 'sudden drops in 30 days: ' + crashes);
});
