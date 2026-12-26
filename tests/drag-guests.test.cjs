const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

// 拖自己时朋友留在原地；飞行器放在角色真正的脚底下（整个小人的脚会画到方块外面）
test('开始拖就顶住朋友，甩飞和搬家各自收尾', () => {
  assert.match(src, /else if\(d\.p\)\{ghStart\(\);P=/);
  assert.match(src, /if\(v\)petFling\(p0,v\);else ghEnd\(true\);/);
  assert.match(src, /if\(GHOLD\)ghEnd\(false\);else \['friends'/);
});
test('松手事件丢了也会放开朋友，不会一直钉着', () => assert.match(src, /if\(!d&&!h\.done\)ghEnd\(true\)/));
test('三种飞行器都按角色的脚来摆', () => {
  assert.equal((src.match(/flyArt\('(?:plane|rocket|cloud)',w\*[\d.]+,look,el\)/g) || []).length, 4);
  assert.match(src, /function flyBody\(el\)/);
});
