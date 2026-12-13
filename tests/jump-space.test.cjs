const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const a = html.indexOf('function shoveX(e,dx)');
const b = html.indexOf('function jumpBeside(');
assert.ok(a > 0 && b > a, 'openSpace helpers must exist');

// 假螃蟹：位置由 style.translate 的 x 推出来，宽 40
function crab(name, left) {
  const e = { name, base: left, style: {}, classList: { contains: () => false } };
  e.rect = () => { const x = e.base + (parseFloat(e.style.translate) || 0); return { left: x, right: x + 40, width: 40 }; };
  return e;
}
function setup(pet, friends) {
  const ctx = vm.createContext({ pet, frEls: () => friends, paintRect: (e) => e.rect(), setTimeout: () => 0 });
  vm.runInContext(html.slice(a, b), ctx);
  return ctx;
}
const overlaps = (list) => {
  const r = list.map((e) => e.rect()).sort((x, y) => x.left - y.left);
  return r.some((q, i) => i && r[i - 1].right > q.left);
};

test('crabs standing in the landing slot are pushed out of the way, nobody overlaps', () => {
  const me = crab('me', 0), f1 = crab('f1', 60), f2 = crab('f2', 110), f3 = crab('f3', 160);
  const ctx = setup(me, [f1, f2, f3]);
  // 我要落在 f3 左边：落脚格 [118,158]，f1/f2 都在里面
  vm.runInContext('openSpace({left:118,right:158},[window_actor,window_target])', Object.assign(ctx, { window_actor: me, window_target: f3 }));
  assert.equal(overlaps([f1, f2, f3]), false);
  assert.ok(f2.rect().right <= 118 - 0 + 0.01, 'f2 moved to the left of the slot');
  assert.ok(f1.rect().right <= f2.rect().left, 'f1 moved further left, not stacked on f2');
  assert.equal(f3.rect().left, 160, 'target did not move');
});

test('a third crab on the far side of the slot is pushed away too', () => {
  const me = crab('me', 0), f1 = crab('f1', 200), f2 = crab('f2', 100);
  const ctx = setup(me, [f1, f2]);
  Object.assign(ctx, { A: me, T: f1 });
  vm.runInContext('openSpace({left:150,right:190},[A,T])', ctx);
  assert.equal(overlaps([me, f1, f2]), false);
});
