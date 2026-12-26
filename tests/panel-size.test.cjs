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

// 2026-12-25: 主人说改小以后字太小，字号三档加回来（默认中），小档＝原来的统一大小。
test('字号小/中/大：面板默认宽高跟着等比变，默认中', () => {
  assert.ok(html.includes('#panel>*{zoom:var(--fz,1)}'), '面板内容按字号缩放');
  assert.ok(html.includes("FSZ_Z={s:.9,m:1,l:1.15}") && html.includes("store.get('clawd-fsz','m')"), '三档，默认中');
  assert.ok(html.includes('PSZ?PSZ.w:Math.round(342*fszK())') && html.includes('PSZ?PSZ.h:Math.round(423*fszK())'), '没拖过的面板等比放大');
  assert.ok(html.includes('castle.appendChild(fszRow())'), '设置页最上面有字号按钮');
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

test('贴着屏幕边拉面板：先认被挤偏的距离，拉哪边动哪边；画板里拖角色画板不变宽', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
  assert.match(s, /panDX=x-x0/); assert.match(s, /if\(panDX\)\{P\.x\+=panDX;panDX=0;savePos\(\)\}/);
  assert.match(s, /'--wspanelw',\(w-16\)\+'px'/); assert.match(s, /width:var\(--wspanelw,auto\);right:auto/);
});

test('面板最窄时标题栏不重叠：名字、好感度自己缩成 …，按钮不被挤', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
  assert.match(s, /\.head b\{font-size:17px[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis/);
  assert.match(s, /\.head \.aff\{font-size:11\.5px;flex:1 1 0;min-width:58px;overflow:hidden;text-overflow:ellipsis\}\.head \.ib\{flex:none/);
});
