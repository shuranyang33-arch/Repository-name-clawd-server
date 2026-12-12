const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
for (const f of ['clawd2/index.html', 'mobile.html']) {
  const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const a = src.indexOf('const ST_L='), b = src.indexOf('let stNow', a) > 0 && f.startsWith('clawd2') ? src.indexOf('let stNow', a) : src.indexOf('const T=(s,...a)', a);
  test(f + ': a friend status arrives in the friend\'s language and is shown in mine', () => {
    const c = vm.createContext({}); vm.runInContext(src.slice(a, b) + ';globalThis.v=stView', c);
    assert.equal(c.v('💤 在睡觉', 'en'), '💤 Sleeping');
    assert.equal(c.v('💤 Sleeping', 'zh'), '💤 在睡觉');
    assert.equal(c.v('💤 Schläft', 'en'), '💤 Sleeping');
    assert.equal(c.v('🏠 和 阿明、小红 一起玩', 'en'), '🏠 Playing with 阿明, 小红');
    assert.equal(c.v('🏠 Playing with Ann, Bo', 'de'), '🏠 Spielt mit Ann, Bo');
    assert.equal(c.v('something custom', 'en'), 'something custom');
    assert.equal(c.v(undefined, 'en'), undefined);
  });
}
