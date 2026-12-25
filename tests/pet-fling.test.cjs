const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

// 拖自己：慢拖 / 停住再松手 = 搬家；快速一甩 = 飞出去再回原位。两件事只能靠松手速度区分，别改成看距离。
const flickOf = eval('(()=>{' + /\/\*FLICK\*\/[\s\S]*?\/\*\/FLICK\*\//.exec(src)[0] + ';return flickOf})()');
const path2 = (speed, n = 12, step = 12) => Array.from({ length: n }, (_, i) => [i * step, i * step * speed, 0]);
const last = a => a[a.length - 1][0];

test('慢慢拖（哪怕拖很远）算搬家', () => { const a = path2(0.8, 40); assert.equal(flickOf(a, last(a) + 8), null); });
test('快拖但停住再松手算搬家', () => { const a = path2(4); assert.equal(flickOf(a, last(a) + 120), null); });
test('快拖、松手前放慢算搬家', () => { const a = path2(4); let [t, x] = a[a.length - 1]; for (let i = 0; i < 9; i++) a.push([t += 12, x += 4, 0]); assert.equal(flickOf(a, t + 8), null); });
test('快速一甩：起飞，方向跟着甩的方向', () => { const a = path2(-3), v = flickOf(a, last(a) + 8); assert.ok(v && v.vx < 0 && Math.abs(v.vx + 3) < .01); });
test('没有轨迹不报错', () => { assert.equal(flickOf(undefined, 5), null); assert.equal(flickOf([], 5), null); });
test('飞的时候不能再抓；面板、赶海、游戏时不飞', () => {
  assert.match(src, /if\(e\.button!==0\)return;if\(frFly\.has\(pet\)\)/);
  const g = /function petCanFly\(\)\{[^\n]*/.exec(src)[0];
  for (const k of ["mode==='pet'", '!OUT', '!PLAY', '!meeting', '!asking', '!TOWER', 'virtual']) assert.ok(g.includes(k), k);
});
