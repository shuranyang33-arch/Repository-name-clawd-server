const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const a = html.indexOf('let petJx=0;');
const b = html.indexOf('function jumpBeside(');
assert.ok(a > 0 && b > a, 'openSpace helpers must exist');

// 假螃蟹：位置由 style.translate 的 x 推出来，宽 w
function crab(name, left, w = 40) {
  const e = { name, base: left, style: {}, classList: { contains: () => false } };
  e.rect = () => { const x = e.base + (parseFloat(e.style.translate) || 0); return { left: x, right: x + w, width: w }; };
  return e;
}
function setup(pet, friends) {
  const ctx = vm.createContext({ pet, frEls: () => friends, paintRect: (e) => e.rect(), setTimeout: () => 0, performance: { now: () => 1e9 } });
  vm.runInContext(html.slice(a, b), ctx);
  return ctx;
}
const overlaps = (list) => {
  const r = list.map((e) => e.rect()).sort((x, y) => x.left - y.left);
  return r.some((q, i) => i && r[i - 1].right > q.left);
};
const run = (ctx, code, vars) => vm.runInContext(code, Object.assign(ctx, vars));

test('crabs standing in the landing slot (left of the target) are pushed left, nobody overlaps', () => {
  const me = crab('me', 0), f1 = crab('f1', 60), f2 = crab('f2', 110), f3 = crab('f3', 160);
  const ctx = setup(me, [f1, f2, f3]);
  run(ctx, 'openSpace({left:118,right:158},[A,T],T)', { A: me, T: f3 });
  assert.equal(overlaps([f1, f2, f3]), false);
  assert.ok(f2.rect().right <= 118.01, 'f2 moved to the left of the slot');
  assert.ok(f1.rect().right <= f2.rect().left, 'f1 moved further left, not stacked on f2');
  assert.equal(f3.rect().left, 160, 'target did not move');
});

test('landing on the right of the target pushes blockers right and never back through the target', () => {
  // 回归：我在最左边，跳到 f1 右边（落脚格正好是 f2 站的地方）。f2 必须往右让，不能被推到 f1 身上
  const me = crab('me', 10, 76), f0 = crab('f0', 94), f1 = crab('f1', 174), f2 = crab('f2', 254), f3 = crab('f3', 333);
  const ctx = setup(me, [f0, f1, f2, f3]);
  run(ctx, 'openSpace({left:189,right:265},[A,T],T)', { A: me, T: f1 });
  me.base = 189 - 10 + 10; // 我落在落脚格里
  assert.ok(f2.rect().left >= 269 - 0.01, 'f2 pushed to the right of the slot');
  assert.ok(f3.rect().left >= f2.rect().right + 4 - 0.01, 'the push cascades to f3');
  assert.equal(f1.rect().left, 174, 'target did not move');
  assert.equal(f0.rect().left, 94, 'a crab on the far side of the target is left alone');
});

test('a jump right after another one counts the push that is still animating, so nobody is shoved twice', () => {
  const me = crab('me', 0), f1 = crab('f1', 100), f2 = crab('f2', 150), t = crab('t', 400);
  f1._st = {}; f2._st = {};
  let now = 1000;
  const ctx = vm.createContext({ pet: me, frEls: () => [f1, f2, t], paintRect: (e) => e.rect(), setTimeout: () => 0, performance: { now: () => now } });
  vm.runInContext(html.slice(a, b), ctx);
  Object.assign(ctx, { A: me, T: t });
  vm.runInContext('openSpace({left:330,right:390},[A,T],T)', ctx); // 第一次：f1/f2 不在落脚格里，不动
  assert.equal(f2.rect().left, 150);
  Object.assign(ctx, { F: f2 });
  vm.runInContext('shoveX(F,-60)', ctx); // f2 开始往左让 60，动画才走了一点
  now += 30;
  const before = f2.rect().left;
  vm.runInContext('openSpace({left:150,right:200},[A,T],T)', ctx);
  assert.ok(f2.rect().left <= before, 'still moves left, but by the correct remaining distance, not double');
  assert.ok(f2.rect().left > -100, 'no runaway push');
});

test('a pushed friend keeps its offset in persistent state, so rebuilding the friend list does not snap it back', () => {
  const me = crab('me', 0), f1 = crab('f1', 100);
  f1._st = {};
  const ctx = setup(me, [f1]);
  run(ctx, 'shoveX(F, 30)', { F: f1 });
  assert.equal(f1._st.jx, 30);
  run(ctx, 'shoveX(F, -10)', { F: f1 });
  assert.equal(f1._st.jx, 20, 'offsets accumulate in the state, not just on the element');
});
