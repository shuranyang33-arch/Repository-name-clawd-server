const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const code = src.slice(src.indexOf('/*CHATHOW*/'), src.indexOf('/*/CHATHOW*/'));
const now = Date.now();
const run = (MOM, js, l = 0, LIFE = { on: true, mem: [] }) => vm.runInNewContext(code + ';' + js, { MOM, LIFE, L3: (...a) => a[l], Date, Set });

test('最近的事：只给 24 小时内真发生过的，去重，最多 4 条', () => {
  const m = (t, h) => ({ t, at: now - h * 3600e3 });
  const r = run([m('喝了珍珠奶茶', 1), m('喝了珍珠奶茶', 2), m('昨天以前', 30), m('a', 3), m('b', 4), m('c', 5), m('d', 6)], 'chatRecent().join()');
  assert.equal(r, '喝了珍珠奶茶,a,b,c');
});
test('没有经历就明说不要编；三语都有示范', () => {
  assert.match(run([], 'chatHow()'), /不要编经历/);
  assert.match(run([], 'chatHow()', 1), /mind go blank/); assert.match(run([], 'chatHow()', 2), /verhauen/);
});
test('电脑聊天和手机聊天都用新说法，旧的煽情设定没了，英德不再写用中文回复', () => {
  assert.equal(src.split('+chatHow();').length - 1, 2);
  const sys = src.slice(src.indexOf('const SAY_STYLE='), src.indexOf('/*CHATHOW*/'));
  assert.doesNotMatch(sys, /有温度|Reply in Chinese|auf Chinesisch/);
  assert.match(sys, /Always reply in English/); assert.match(sys, /immer auf Deutsch/);
  const srv = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.doesNotMatch(srv, /说话温暖/); assert.match(srv, /求助热线/); // 安全规则不动
});
