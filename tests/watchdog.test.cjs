const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const main = fs.readFileSync(path.join(__dirname, '..', 'app', 'main.js'), 'utf8').replace(/\r\n/g, '\n');
const shim = fs.readFileSync(path.join(__dirname, '..', 'app', 'shim.js'), 'utf8');
const page = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

// 取出主进程看门狗纯判定函数，在 vm 里跑
function makeDecide() {
  const a = main.indexOf('function thruWatchdogDecide');
  const b = main.indexOf('function thruForce');
  assert.ok(a > 0 && b > a, '找不到 thruWatchdogDecide');
  const ctx = vm.createContext({});
  return vm.runInContext(main.slice(a, b) + '\nthruWatchdogDecide', ctx);
}
const decide = makeDecide();
const rect = { x: 100, y: 100, width: 400, height: 300 };
const base = { now: 10000, beat: 9900, ignore: false, drag: false, cursor: { x: 200, y: 200 }, rect };

test('看门狗：不穿透 + 心跳停超过 2 秒 → 强制穿透', () => {
  assert.equal(decide({ ...base, beat: 10000 - 2001 }), 'beat');
  assert.equal(decide({ ...base, beat: 10000 - 2000 }), ''); // 正好 2 秒还不救
});

test('看门狗：拖动中页面停摆也救（拖动旗标可能是残留的）', () => {
  assert.equal(decide({ ...base, drag: true, beat: 0 }), 'beat');
});

test('看门狗：正在拖且页面活着，鼠标跑出区域也不打断', () => {
  assert.equal(decide({ ...base, drag: true, cursor: { x: 2000, y: 2000 } }), '');
});

test('看门狗：不穿透 + 鼠标已在可交互区域外 → 强制穿透', () => {
  assert.equal(decide({ ...base, cursor: { x: 2000, y: 200 } }), 'outside');
  assert.equal(decide({ ...base, cursor: { x: 200, y: 50 } }), 'outside');
  assert.equal(decide({ ...base, cursor: { x: 505, y: 200 } }), ''); // 区域外 8px 余量内不抖
  assert.equal(decide({ ...base, cursor: { x: 509, y: 200 } }), 'outside');
});

test('看门狗：已经穿透 / 鼠标在区域内 / 没有区域信息时不管', () => {
  assert.equal(decide({ ...base, ignore: true, beat: 0, cursor: { x: 9999, y: 9999 } }), '');
  assert.equal(decide(base), '');
  assert.equal(decide({ ...base, rect: null, cursor: { x: 9999, y: 9999 } }), '');
  assert.equal(decide({ ...base, cursor: null }), '');
});

test('外壳：blur 和重载页面前都强制恢复穿透', () => {
  assert.match(main, /win\.on\('blur', \(\) => \{ thruForce\(\);/);
  const load = main.slice(main.indexOf('function loadPage()'), main.indexOf('async function checkUpdate'));
  assert.match(load, /thruForce\(\); thruRect = null; thruBeat = Date\.now\(\);/);
  assert.ok(load.indexOf('thruForce()') < load.indexOf('win.loadFile'), '重载前先恢复穿透，再加载页面');
});

test('外壳：看门狗定时器在主进程独立跑，ignore/cursor 记录状态和心跳', () => {
  assert.match(main, /setInterval\(thruTick, 500\)/);
  assert.match(main, /h\('ignore', \(v, o\) => \{[^}]*thruIgnore = !!v; thruBeat = Date\.now\(\);/);
  assert.match(main, /h\('cursor', st => \{[\s\S]*?thruBeat = Date\.now\(\);[\s\S]*?thruDrag = !!st\.drag;/);
  // 区域参数要校验，不能页面传什么信什么
  assert.match(main, /\[r\.x, r\.y, r\.width, r\.height\]\.every\(n => Number\.isFinite\(n\)\)/);
});

test('心跳走已有 cursor IPC，不新增通道', () => {
  assert.match(shim, /getCursorScreenPoint: st => inv\('cursor', st\)/);
  assert.equal(/ipcMain\.handle\(/.test(main.replace(main.split('\n').find(l => l.trimStart().startsWith('const h = (ch, fn) =>')), '')), false);
  // 页面 poll 带上拖动状态和可交互区域
  assert.match(page, /getCursorScreenPoint\(\{through,drag:false,rect:hotRect\(\)\}\)/);
  assert.match(page, /getCursorScreenPoint\(\{through,drag:!!\(d\|\|hdrag\|\|dragOS\),rect:hotRect\(\)\}\)/);
});

test('页面：不穿透状态最长 1 秒重发，和外壳强制穿透重新对齐', () => {
  assert.match(page, /if\(v===through&&!\(v===false&&Date\.now\(\)-thruSentAt>1000\)\)return;/);
  assert.match(page, /through=v;thruSentAt=Date\.now\(\);/);
});

test('页面减负：presence 触发的 setTab 不抢焦点，用户切页签/打字才聚焦', () => {
  assert.match(page, /function setTab\(t,keepFocus\)\{/);
  assert.match(page, /if\(keepFocus!==false\|\|typing\|\|document\.activeElement===q\)q\.focus\(\)/);
  assert.match(page, /setTab\(tab,false\);/); // onPeers 里那处
});

test('页面减负：去掉每 4 秒 reTop（外壳已有 1.5 秒 moveTop）', () => {
  assert.equal(/reTop/.test(page), false);
  assert.equal(/setInterval\(reTop,4000\)/.test(page), false);
  assert.match(main, /setInterval\(reTop, 1500\)/);
});

test('版本号同步到 1.3.24 / APPV 154，SHELL 不动（心跳参数向后兼容）', () => {
  assert.match(main, /const APPV = 154; \/\/ 安装包版本号：v1\.3\.24 → 154。/);
  assert.match(main, /const SHELL = 3;/);
  for (const f of ['app/package.json', 'app/installer/package.json']) {
    assert.equal(JSON.parse(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).version, '1.3.24', f);
  }
  const preload=fs.readFileSync(path.join(__dirname, '..', 'app', 'preload.js'), 'utf8');
  assert.match(preload, /--xiaoqian-version=/); assert.doesNotMatch(preload, /version: '\d+\.\d+\.\d+'/);
  const build = fs.readFileSync(path.join(__dirname, '..', 'app', 'build-page.js'), 'utf8');
  assert.match(build, /minShell: 3/);
});
