const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const grab = re => { const m = re.exec(src); assert.ok(m, String(re)); return m[0]; };
const slingX = eval('(()=>{' + grab(/function playClearX\([\s\S]*?\n\}/) + grab(/function slingX\([\s\S]*?\n  return playClearX[^\n]*/) + ';return slingX})()');
const row = (from, n, step) => Array.from({ length: n }, (_, i) => ({ left: from + i * step, right: from + i * step + 57 }));
const clear = (x, rects) => !rects.some(r => x + 45 > r.left && x - 45 < r.right);

// 弹弓以前固定摆在塔右边 250px，那里正好常站着朋友，叠在一起谁都点不准
test('弹弓避开朋友：右边一排、左边一排、贴角、没人', () => {
  for (const [cx, rects] of [[458, row(505, 4, 82)], [1088, row(745, 4, 78)], [98, row(145, 4, 82)], [640, []]]) {
    const x = slingX(cx, [{ left: cx - 38, right: cx + 38 }, ...rects], 1280);
    assert.ok(clear(x, rects), `压到朋友 cx=${cx} x=${x}`); assert.ok(x > 50 && x < 1230);
  }
});
// 同一只螃蟹同时被两套动画挪，会瞬移、叠在一起
test('正在飞的不参加叠罗汉和互动；玩着别的时朋友发起的叠罗汉不插进来', () => {
  assert.match(src, /\[base,\.\.\.ups\]\.some\(el=>frFly\.has\(el\)\)\)return false/);
  assert.match(src, /if\(!el\|\|meeting\|\|TOWER\|\|frFly\.has\(pet\)\|\|frFly\.has\(el\)\)\{/);
  assert.match(src, /function towerFrom\(p,tw\)\{if\(TOWER\|\|PLAY\|\|meeting/);
});
