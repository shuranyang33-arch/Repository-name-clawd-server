const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'app', 'main.js'), 'utf8').replace(/\r\n/g, '\n');
const line = (startsWith) => { const l = src.split('\n').find(x => x.trimStart().startsWith(startsWith)); assert.ok(l, '找不到：' + startsWith); return l; };

// 取出 main.js 里 trusted / own 这两个判断，放进 vm 里用假的安装目录跑
const BUNDLED = path.resolve('C:/Program Files/小钳/resources/app.asar/page');
const UPD = path.resolve('C:/Users/某某/AppData/Roaming/Clawd/page-update');
const sep = path;
function makeTrusted() {
  const code = line('const trusted = e =>');
  const ctx = vm.createContext({ path: sep, BUNDLED, UPD: () => UPD, require });
  return vm.runInContext(code.trim().replace('const trusted =', '(').replace(/;\s*$/, '') + ')', ctx);
}
function makeOwn() {
  const code = src.split('\n').find(x => x.includes('const own = u =>'));
  assert.ok(code);
  const ctx = vm.createContext({ path: sep, BUNDLED, UPD: () => UPD, require });
  return vm.runInContext(code.trim().replace('const own =', '(').replace(/;\s*$/, '') + ')', ctx);
}
const frame = url => ({ senderFrame: { url } });
const fileUrl = p => require('node:url').pathToFileURL(p).href;

test('IPC 只认安装包自带页面和签名更新下来的页面', () => {
  const trusted = makeTrusted();
  assert.equal(trusted(frame(fileUrl(path.join(BUNDLED, 'index.html')))), true);
  assert.equal(trusted(frame(fileUrl(path.join(UPD, 'index.html')))), true);
});
test('别的网址、别的本地文件、子框架、没有 senderFrame 的调用都被拒绝', () => {
  const trusted = makeTrusted();
  for (const u of ['https://example.com/', 'http://localhost:8765/', 'data:text/html,hi', 'about:srcdoc', 'about:blank', 'javascript:alert(1)',
    fileUrl('C:/Users/某某/Downloads/evil.html'), fileUrl(BUNDLED + '-evil/index.html'), fileUrl(path.join(BUNDLED, '..', 'main.js'))])
    assert.equal(trusted(frame(u)), false, u);
  assert.equal(trusted({}), false);
  assert.equal(trusted({ senderFrame: null }), false);
});
test('窗口只允许停在自己的页面；路径里有中文 / 大小写不同也认', () => {
  const own = makeOwn();
  assert.equal(own(fileUrl(path.join(BUNDLED, 'index.html'))), true);
  assert.equal(own(fileUrl(path.join(UPD, 'index.html')).replace('Clawd', 'CLAWD')), true);
  assert.equal(own('https://example.com/'), false);
  assert.equal(own('file:///C:/Windows/System32/drivers/etc/hosts'), false);
  assert.equal(own('not a url'), false);
});
test('每个 IPC 处理函数都经过 trusted 检查（统一入口 h）', () => {
  const hdef = line('const h = (ch, fn) =>');
  assert.match(hdef, /trusted\(e\)/);
  assert.equal(/ipcMain\.handle\(/.test(src.replace(hdef, '')), false, '除了统一入口 h，不要再直接用 ipcMain.handle');
});

test('改窗口样式的 PowerShell 只在创建窗口时跑一次，不放进每次切换可聚焦里', () => {
  const calls = src.split('\n').filter(l => /\bfixAltTab\(\)/.test(l) && !l.includes('function fixAltTab'));
  assert.equal(calls.length, 1, '只应该有一处调用：' + calls.join(' | '));
  assert.equal(/h\('focusable'.*fixAltTab/.test(src), false);
});
test('任务栏窗口样式修复失败会记日志', () => {
  const start = src.indexOf('let appWinTimer = null;');
  const end = src.indexOf('\nfunction create()', start);
  assert.ok(start >= 0 && end > start);
  const errors = [];
  const ctx = vm.createContext({
    process: { platform: 'win32' }, win: { isDestroyed: () => false, getNativeWindowHandle: () => Buffer.alloc(8) },
    clearTimeout() {}, setTimeout: fn => fn(), SYS: (...parts) => parts.join('\\'),
    execFile: (_cmd, _args, _options, callback) => callback(new Error('failed'), '', 'PowerShell failed'),
    logErr: (...args) => errors.push(args),
  });
  vm.runInContext(src.slice(start, end) + '\nfixAltTab();', ctx);
  assert.equal(errors.length, 1);
  assert.equal(errors[0][0], 'fixAltTab');
  assert.match(errors[0][2], /PowerShell failed/);
});
test('没抢到单实例锁的进程不再往下建窗口', () => {
  assert.match(src, /let GOT_LOCK = true;/);
  assert.match(src, /GOT_LOCK = false; app\.quit\(\)/);
  assert.match(src, /if \(SWAPI > 0 \|\| !GOT_LOCK\) return;/);
});
test('第二次启动只把窗口显示出来，不抢焦点', () => {
  const l = line("app.on('second-instance'");
  assert.equal(/\.focus\(\)/.test(l), false);
});
test('渲染进程崩溃、卡死会自己恢复；出错只写日志不弹框', () => {
  assert.match(src, /'render-process-gone'/);
  assert.match(src, /win\.on\('unresponsive'/);
  assert.match(src, /process\.on\('uncaughtException'/);
  assert.match(src, /process\.on\('unhandledRejection'/);
  assert.match(src, /will-navigate/);
  assert.match(src, /will-redirect/);
});

// Windows 上「不可聚焦」窗口会吞掉按下事件（界面看得见却点不动）：Windows 默认要让窗口可聚焦，--diag=stealth 才改回不抢焦点
test('Windows 默认可聚焦，stealth 才不抢焦点；其他系统仍不抢焦点', () => {
  const code = line('const FOCUSABLE =');
  const run = (platform, flags) => vm.runInContext(code.trim().replace('const FOCUSABLE =', '(') .replace(/;\s*$/, '') + ')',
    vm.createContext({ DIAG: new Set(flags), process: { platform } }));
  assert.equal(run('win32', []), true);
  assert.equal(run('win32', ['stealth']), false);
  assert.equal(run('darwin', []), false);
  assert.equal(run('darwin', ['nofocus']), true);
  assert.match(src, /if \(!FOCUSABLE\) \{ try \{ win\.setFocusable\(false\)/);
  assert.match(src, /h\('focusable', v => \{ const w = W\(\); if \(!w \|\| FOCUSABLE\) return;/);
});
