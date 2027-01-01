// 手机精简：创作先看作品再进画板；去玩、更多只摆常用的（2027-01-01 舒然）
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const m = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
test('创作：列表和画板分开，少用的工具默认收着', () => {
  assert.match(m, /id="crBoard" hidden/); assert.match(m, /id="crOpt" hidden/); assert.match(m, /id="crMore" hidden/);
  assert.match(m, /\$\('crBack'\)\.onclick=\(\)=>crLeave\(/, '没保存就返回要先问');
});
test('去玩：常用七个加「全部」，别的玩法没丢', () => { assert.match(m, /TOP=\['star','cam','fish','ball','sball','btl','tray'\]/); assert.match(m, /all\.filter\(q=>!TOP\.includes\(q\[0\]\)\)/); });
test('更多：兑换码、主屏幕、搬到电脑还在', () => { assert.match(m, /few=\['tick','house','pcI'\]/); });
