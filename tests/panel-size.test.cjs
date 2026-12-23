const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

// 2026-12-23: 聊天框大小档位没必要，全部设置里删掉；
// 所有人统一用旧「小一点」档（342×423、内容 zoom .9）。
test('全部设置里没有聊天框大小，旧档位不再读', () => {
  assert.ok(!html.includes('聊天框大小'), '菜单/词条里不该再有聊天框大小');
  assert.ok(!/PZM|PZS|setPZ|clawd-pz|--pz/.test(html), '旧档位变量和存档键应清干净');
});

test('聊天框统一小一点：342×423、zoom .9', () => {
  assert.ok(html.includes('#panel>*{zoom:.9}'), '面板内容统一 zoom .9');
  assert.ok(html.includes('PSZ?PSZ.w:342'), '默认宽 342');
  assert.ok(html.includes('PSZ?PSZ.h:423'), '默认高 423');
});

test('拖角改大小保留，双击恢复统一大小', () => {
  assert.ok(html.includes("gp.title=T('拖我改大小（双击恢复）')"), '拖角把手还在');
  assert.ok(html.includes('resetPanelSize()'), '双击恢复统一大小');
  assert.ok(html.includes("store.set('clawd-psz',null)"), '恢复时清掉拖角存档');
});

// 2026-12-23: 江月问画板这块能不能调大小——角把手太隐蔽，加边把手+画板提示
test('面板边把手：左右边调宽、远边调高，画板有提示', () => {
  assert.ok(html.includes("'hf mid','hn mid','mid vf'"), '三条边把手都在');
  assert.ok(html.includes('.pgrip.hf.mid,.pgrip.hn.mid{') && html.includes('cursor:ew-resize'), '左右边把手横向拖');
  assert.ok(html.includes('.pgrip.mid.vf{') && html.includes('cursor:ns-resize'), '远边把手纵向拖');
  assert.ok(html.includes("else if(H==='hn')") && html.includes("else if(V==='vn')"), '边把手只改一个方向，另一方向不动');
  assert.ok(html.includes('拖面板的边或角就能调大小'), '画板顶部有发现提示');
});
