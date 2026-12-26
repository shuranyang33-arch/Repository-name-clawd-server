const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const make = () => eval('(()=>{' + /\/\*SLINGDUE\*\/[\s\S]*?\/\*\/SLINGDUE\*\//.exec(src)[0] + ';return slingDue})()');
const M = 60e3, T0 = 1e12;
test('自动叠的：15 分钟最多出一次弹弓', () => {
  const due = make(); let n = 0; for (let m = 0; m < 60; m += 4) if (due(false, T0 + m * M)) n++;
  assert.ok(n <= 4, String(n)); assert.ok(n >= 3);
});
test('自己点的每次都有，而且之后自动的重新数 15 分钟', () => {
  const due = make(); assert.ok(due(false, T0)); assert.ok(due(true, T0 + M)); assert.ok(due(true, T0 + 2 * M));
  assert.equal(due(false, T0 + 16 * M), false); assert.ok(due(false, T0 + 17 * M));
});
test('手动叠罗汉带上 hand', () => assert.match(src, /runTower\(base,ups,\{fall,hand:!!force,/));
