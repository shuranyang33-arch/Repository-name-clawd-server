const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const desk = fs.readFileSync(path.join(__dirname, '..', 'clawd2/index.html'), 'utf8');
const mob = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

test('赶海弹窗关得掉看菜单：关后不重弹，✕ 不收面板，☰ 先收海滩', () => {
  assert.match(desk, /OUT\.beachClosed=true/); // 本趟手动关掉标记
  assert.match(desk, /!trip\.beachClosed&&!trip\.beachSeen/); // 出发延迟打开不重弹盖菜单
  assert.match(desk, /\$\('brClose'\)\.onclick=\(\)=>beachSceneClose\(true\)/); // ✕ 关掉就直接回桌面，不露出面板
  assert.match(desk, /\$\('menub'\)\.onclick=[\s\S]{0,160}?beachSceneClose\(false\);setTab\(tab===/);
  assert.match(desk, /function setTab\(t,keepFocus\)\{[\s\S]{0,220}?beachSceneClose\(false\)/); // 点顶栏菜单收框切页
  assert.match(desk, /OUT\.beachClosed=false/); // 点螃蟹/查看海滩重开清标记
});

test('主动赶海不限时：不设定时回家，自动照旧，邀请同行跟随', () => {
  assert.match(desk, /unlimited:!!manual/);
  assert.match(desk, /if\(!OUT\.unlimited\)OUT\.tm=setTimeout\(\(\)=>plazaBack\(false\),dur\)/);
  assert.match(desk, /fr:'comb',ms:manual\?0:Math\.round\(dur\),unlimited:manual\?1:0/);
  assert.match(desk, /const un=!!m\.data\.unlimited/);
  assert.match(desk, /if\(!un\)OUT\.tm=setTimeout/);
  assert.match(desk, /plazaBack\(!un\)/); // 点回家正常结算
  assert.match(desk, /const frac=o\.unlimited\?1:/);
  assert.match(desk, /不限时 · 已待/);
  assert.match(desk, /No time limit/);
  assert.match(desk, /Ohne Zeitlimit/);
  assert.match(desk, /bu:OUT\?\.unlimited\?1:undefined/); // 手机同步
  assert.match(mob, /t:'beachSyncBegin',allowed:o\.inv\|\|\[\],unlimited:1/); // 手机自己去也不限时
  assert.match(mob, /想待多久待多久，点回家才结算/);
});

test('服务器不限时同步：周期浪冲补贝壳、特别战利品不重复刷、活动续期', () => {
  assert.match(server, /unlimited = !!m\.unlimited/);
  assert.match(server, /function beachSyncWave\(r, first\)/);
  assert.match(server, /setTimeout\(\(\) => beachSyncWave\(r, false\), 60000\)/);
  assert.match(server, /if \(first && !r\.items\.some\(i => i\.kind !== 'shell'\)/);
  assert.match(server, /untaken < 32/); // 封顶不堆爆
  assert.match(server, /function beachSyncTouch\(r\)/);
  assert.match(server, /unlimited: !!r\.unlimited/);
});

test('往右走得出窗口：沙丘不挡路，礁石贴边滑，目标落礁石推到边缘', () => {
  assert.match(desk, /function brBlocked\(x,y\)\{return BR_TERRAIN\.rocks\.some/); // 只有礁石挡
  assert.doesNotMatch(desk, /\[\.\.\.BR_TERRAIN\.rocks,\.\.\.BR_TERRAIN\.dunes\]\.some/);
  assert.match(server, /const beachBlocked = \(x, y\) => BEACH_TERRAIN\.rocks/);
  assert.match(desk, /function brUnblock\(x,y\)/);
  assert.match(desk, /\(\{x,y\}=brUnblock\(x,y\)\);/); // 不再整段取消移动
  assert.match(desk, /礁石贴边滑过去不卡死/);
  assert.match(desk, /br-arrow/); // 屏外朋友箭头保留
});
