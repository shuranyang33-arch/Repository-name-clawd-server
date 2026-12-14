const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');

// 小人身上的拖动：只有 pointerup 能清掉 d 的话，松开事件丢一次就永远卡在「拖动中」
// （小人没按键也跟着鼠标走，而且穿透轮询在 d 不为空时整个停掉，窗口可能一直穿透）。这里守住几条收尾路径。
const m = /function endDrag\(\)\{[^\n]*\}\n/.exec(src);

function runEnd(d0) {
  assert.ok(m, '找不到 endDrag');
  const calls = [];
  const ctx = vm.createContext({
    d: d0, raf: 5, calls, cancelAnimationFrame: id => calls.push('cancelRaf:' + id),
    savePos: () => calls.push('savePos'), fit: () => calls.push('fit'), lastSize: 'x',
  });
  vm.runInContext(m[0] + '\nendDrag();', ctx);
  return { d: ctx.d, calls, raf: ctx.raf, lastSize: ctx.lastSize };
}
test('拖动被打断：状态清掉、取消待执行的动画帧', () => {
  const r = runEnd({ moved: false });
  assert.equal(r.d, null);
  assert.equal(r.raf, 0);
  assert.ok(r.calls.includes('cancelRaf:5'));
});
test('拖动过的被打断：位置要存下来；没拖动过的不存', () => {
  const moved = runEnd({ moved: true });
  assert.ok(moved.calls.includes('savePos') && moved.calls.includes('fit'));
  assert.equal(moved.lastSize, '');
  const still = runEnd({ moved: false });
  assert.equal(still.calls.includes('savePos'), false);
});
test('没有在拖时调用 endDrag 什么也不做', () => {
  const r = runEnd(null);
  assert.deepEqual(r.calls, []);
});

test('所有会打断拖动的事件都接上了 endDrag', () => {
  assert.match(src, /pet\.addEventListener\('pointercancel',endDrag\)/);
  assert.match(src, /pet\.addEventListener\('lostpointercapture',endDrag\)/);
  assert.match(src, /addEventListener\('blur',endDrag\)/);
});
test('鼠标早就松开却还在移动：当作松开收尾', () => {
  assert.match(src, /pet\.addEventListener\('pointermove',e=>\{\n  if\(d&&!\(e\.buttons&1\)\)\{endDrag\(\);return\}/);
});
test('拖动状态长时间没动静：穿透轮询里自己清掉，轮询不会被一直卡住', () => {
  assert.match(src, /async function poll\(\)\{\n  if\(d&&Date\.now\(\)-\(d\.t\|\|0\)>30000\)d=null;/);
  assert.equal((src.match(/moved:false,t:Date\.now\(\),p:/g) || []).length, 2, '两处创建 d 的地方都要带时间戳');
});

// 切换"点击穿透"的 IPC 偶尔失败一次：以前会永久放弃管理（overlayOK=false），窗口若停在穿透状态就再也点不了、拖不动
test('穿透切换失败一次：不会永久放弃，会恢复可点并在稍后重试', async () => {
  const m2 = /let thruRetryAt=0;\nfunction setThrough[^\n]*/.exec(src);
  assert.ok(m2, '找不到 setThrough');
  const calls = [];
  let n = 0;
  const ctx = vm.createContext({
    through: null, overlayOK: true, isPicking: () => false, Date,
    desktop: { window: { setIgnoreMouseEvents: (v) => { calls.push(v); return ++n === 1 ? Promise.reject(new Error('forbidden')) : Promise.resolve(); } } },
  });
  vm.runInContext(m2[0].replace('let thruRetryAt', 'var thruRetryAt'), ctx);
  vm.runInContext('setThrough(true)', ctx);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(ctx.overlayOK, true, '失败后仍要继续管理窗口');
  assert.equal(ctx.through, null, '状态要重置，让下一次轮询重新设置');
  assert.deepEqual(calls, [true, false], '失败后先尽量恢复成可点');
  vm.runInContext('setThrough(true)', ctx); // 退避期内不重复请求
  assert.equal(calls.length, 2);
  vm.runInContext('thruRetryAt=0;setThrough(true)', ctx);
  assert.equal(calls.length, 3);
  assert.equal(ctx.through, true);
});
