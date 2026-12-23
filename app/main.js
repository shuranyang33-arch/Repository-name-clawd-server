// 小钳 无 AI 版：Electron 主进程
const { app, BrowserWindow, ipcMain, screen, Menu, shell, dialog, session, desktopCapturer, globalShortcut, Tray, nativeImage } = require('electron');
const { execFile, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const ofs = require('original-fs'); // 不把 app.asar 当文件夹：删下载的安装包要用它
const os = require('os');
const crypto = require('crypto');
const MAC = process.platform === 'darwin'; // Mac 版：自己换外壳、换图标这些只在 Windows 上做，Mac 上走下面标了 MAC 的路
const LINUX = process.platform === 'linux';
// Linux：Wayland 下透明置顶、全局鼠标位置、窗口定位都受限，螃蟹可能不置顶或点不准；
// 强制走 XWayland（X11 兼容层）保住置顶和点击判定，代价是缩放清晰度可能略差。
if (LINUX) app.commandLine.appendSwitch('ozone-platform', 'x11');
// Steam 版：打包时放一个 steam.flag（npm run dist:steam 自动生成，内容是 {"appId":数字}）。
// Steam 版的更新全部交给 Steam：不自己下载外壳、不从服务器换页面，只用安装包里自带的页面。
const STEAM_FLAG = path.join(__dirname, 'steam.flag');
const STEAM = fs.existsSync(STEAM_FLAG);
const STORE = !!process.windowsStore; // 微软商店版：外壳更新由商店负责，不自己下载换包（页面更新照常）

// 测试用：CLAWD_PROFILE 指定一个单独的数据文件夹（不碰正在用的那份）
if (process.env.CLAWD_PROFILE) app.setPath('userData', process.env.CLAWD_PROFILE);
else app.setPath('userData', path.join(app.getPath('appData'), 'Clawd')); // 保持旧版数据目录，不因显示名称改变而丢失本地数据
// 程序文件名改成 Xiaoqian.exe；过渡期更新包里还带一份 Clawd.exe（给还没升级的旧版找），两个都认
const exeIn = d => ['Xiaoqian.exe', 'Clawd.exe'].map(n => path.join(d, n)).find(f => fs.existsSync(f)) || null;
// 换新安装包时，新版 Xiaoqian.exe 会带着 --clawd-swap <安装文件夹> <旧进程号> 被打开：只负责把自己盖过去，不开窗口
const SWAPI = (MAC || STORE) ? -1 : process.argv.indexOf('--clawd-swap');
let GOT_LOCK = true;
if (SWAPI > 0) runSwap(process.argv[SWAPI + 1], Number(process.argv[SWAPI + 2]));
else if (!app.requestSingleInstanceLock()) { GOT_LOCK = false; app.quit(); }
let win;
const W = () => (win && !win.isDestroyed() ? win : null); // 窗口还在的时候才返回它（退出过程中各种定时器 / 回调不要去碰已销毁的窗口）

/* ---------- 穿透看门狗（外壳兜底，不依赖页面） ----------
   真窗口铺满全屏、透明、置顶，点击穿透靠页面 poll 开关。through=false（不穿透）时页面只要停摆几秒，
   这个全屏窗就会把整个电脑的点击吞掉（鼠标能动、什么都点不了）。所以主进程自己盯着：
   页面 poll 时顺带报心跳（走已有的 cursor IPC，带上拖动状态和当前可交互区域 want）；
   不穿透且心跳停了 2 秒以上、或鼠标已经不在可交互区域里，就强制恢复穿透。
   页面恢复后每秒会把不穿透状态重发一遍（见页面 setThrough），所以强制穿透不会把面板弄成点不动。 */
let thruIgnore = true, thruBeat = Date.now(), thruRect = null, thruDrag = false;
function thruWatchdogDecide(s) { // 纯判定，方便测试：返回强制穿透的原因，'' 表示不用管
  if (s.ignore) return '';
  if (s.now - s.beat > 2000) return 'beat'; // 页面停摆：连拖动中也救（拖动旗标可能是残留的）
  if (s.drag) return ''; // 正在拖、页面还活着：鼠标跑出区域也别打断
  const r = s.rect, c = s.cursor, m = 8; // 区域外留 8px 余量，贴边时不来回抖
  if (r && c && (c.x < r.x - m || c.y < r.y - m || c.x > r.x + r.width + m || c.y > r.y + r.height + m)) return 'outside';
  return '';
}
function thruForce() { // 强制恢复点击穿透（blur / 重载页面 / 看门狗共用）
  thruIgnore = true; thruDrag = false;
  const w = W(); if (!w || DIAG.has('small')) return;
  try { w.setIgnoreMouseEvents(true, FWD ? { forward: true } : undefined); } catch {}
}
function thruTick() {
  if (DIAG.has('small') || thruIgnore) return;
  let cursor = null; try { cursor = screen.getCursorScreenPoint(); } catch {}
  if (thruWatchdogDecide({ now: Date.now(), beat: thruBeat, ignore: thruIgnore, drag: thruDrag, cursor, rect: thruRect })) thruForce();
}

/* 出错只记日志、不弹 Electron 自带的「主进程出错」对话框（那个框会一直挡在屏幕上，程序也可能卡在那里）。日志超过 200 KB 就从头写 */
function logErr(...a) {
  try {
    const p = path.join(app.getPath('userData'), 'error.log');
    let big = false; try { big = fs.statSync(p).size > 200 * 1024; } catch {}
    const line = new Date().toISOString() + ' ' + a.map(x => (x && x.stack) || String(x)).join(' ').slice(0, 2000) + '\n';
    if (big) fs.writeFileSync(p, line); else fs.appendFileSync(p, line);
  } catch {}
}
process.on('uncaughtException', e => logErr('uncaughtException', e));
process.on('unhandledRejection', e => logErr('unhandledRejection', e));
function runSwap(dst, pid) {
  process.noAsar = true; // app.asar 当普通文件复制
  const src = path.dirname(process.execPath), wait = ms => new Promise(r => setTimeout(r, ms));
  const alive = p => { try { process.kill(p, 0); return true; } catch (e) { return e && e.code === 'EPERM'; } };
  (async () => {
    let ok = false;
    if (dst && exeIn(dst) && path.resolve(dst).toLowerCase() !== path.resolve(src).toLowerCase()) {
      for (let i = 0; i < 60 && pid > 0 && alive(pid); i++) await wait(500); // 等旧的退出
      await wait(1000);
      for (let i = 0; i < 15 && !ok; i++) { try { fs.cpSync(src, dst, { recursive: true, force: true }); ok = true; } catch { await wait(1000); } }
    }
    try { spawn(exeIn(dst) || path.join(dst, 'Xiaoqian.exe'), [], { detached: true, stdio: 'ignore', cwd: dst }).unref(); } catch {}
    app.exit(0);
  })();
}

/* ---------- 自动更新：只换页面（index.html + shim.js），外壳不动 ----------
   服务器 /lite/manifest.json 里有版本号、每个文件的 sha256，和用私钥做的签名；这里用公钥验，验不过就不用。
   下载到 userData/page-update，下次加载（或用户点「现在更新」）就用新的。新页面 30 秒内没报平安就退回安装包自带的。 */
const SHELL = 3; // 外壳版本：改了 main.js / preload.js 里页面要用的东西就 +1，并在 build-page.js 里同步 minShell
const PUB = crypto.createPublicKey({ key: Buffer.from('MCowBQYDK2VwAyEABsWMz97E2WzCfNYPo88v1Qx3xjwORvaOlo/vsxUgS/A=', 'base64'), format: 'der', type: 'spki' });
const BUNDLED = path.join(__dirname, 'page');
const UPD = () => path.join(app.getPath('userData'), 'page-update');
const BAD = () => path.join(app.getPath('userData'), 'page-bad.json');
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const bundledVer = () => readJSON(path.join(BUNDLED, 'version.json')) || { v: 0 };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const okName = f => /^[\w-]+\.(html|js)$/.test(f);
function verify(man) {
  if (!man || typeof man.sig !== 'string' || typeof man.v !== 'number' || !man.files || typeof man.files !== 'object') return false;
  const body = { v: man.v, minShell: man.minShell, files: man.files };
  try { return crypto.verify(null, Buffer.from(JSON.stringify(body)), PUB, Buffer.from(man.sig, 'base64')); } catch { return false; }
}
function updOK(dir) {
  const man = readJSON(path.join(dir, 'manifest.json'));
  if (!verify(man) || (man.minShell || 1) > SHELL || !man.files['index.html']) return null;
  for (const [f, h] of Object.entries(man.files)) { if (!okName(f)) return null; let b; try { b = fs.readFileSync(path.join(dir, f)); } catch { return null; } if (sha(b) !== h) return null; }
  return man;
}
let cur = 0, ready = null, checking = false, okTimer = null, shellTold = false;
function pagePath() {
  const m = STEAM ? null : updOK(UPD()), bv = bundledVer().v || 0, bad = readJSON(BAD());
  if (m && m.v > bv && !(bad && bad.v === m.v)) { cur = m.v; return path.join(UPD(), 'index.html'); }
  cur = bv; return path.join(BUNDLED, 'index.html');
}
function loadPage() {
  thruForce(); thruRect = null; thruBeat = Date.now(); // 重载前先恢复穿透：新页面 poll 没启动前不能停在不穿透状态吞点击
  const p = pagePath(); clearTimeout(okTimer);
  if (p.startsWith(UPD())) okTimer = setTimeout(() => { // 新页面没报平安：记成坏版本，退回自带的
    try { fs.writeFileSync(BAD(), JSON.stringify({ v: cur })); } catch {}
    loadPage();
  }, 30000);
  win.loadFile(p);
}
async function checkUpdate() {
  if (STEAM) return { st: 'latest' }; // Steam 版由 Steam 更新，页面里「检查更新」显示「已经是最新版」
  if (checking) return { st: 'busy' };
  checking = true;
  try {
    if (!SRV()) return { st: 'nosrv' };
    const { r, srv } = await fetchSrv('/lite/manifest.json');
    const man = await r.json();
    if (!verify(man)) return { st: 'bad' };
    const bad = readJSON(BAD());
    if (man.v <= cur || (bad && bad.v === man.v)) return { st: 'latest' };
    if ((man.minShell || 1) > SHELL) { if (!shellTold && win) { shellTold = true; win.webContents.send('lite-update', { shell: 1 }); } return { st: 'shell' }; }
    if (ready && ready.v >= man.v) return { st: 'ready' };
    const tmp = UPD() + '-tmp';
    fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    for (const [f, h] of Object.entries(man.files)) {
      if (!okName(f)) return { st: 'bad' };
      let fr; try { fr = (await fetchSrv('/lite/' + f, 60000)).r; } catch { return { st: 'none' }; }
      const b = Buffer.from(await fr.arrayBuffer());
      if (sha(b) !== h) return { st: 'bad' };
      fs.writeFileSync(path.join(tmp, f), b);
    }
    fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify(man));
    fs.rmSync(UPD(), { recursive: true, force: true }); fs.renameSync(tmp, UPD());
    ready = man;
    if (win) win.webContents.send('lite-update', { v: man.v });
    return { st: 'ready' };
  } catch (e) { return { st: 'err', msg: String(e && e.message || e).slice(0, 200) }; }
  finally { checking = false; }
}

/* ---------- 安装包自己更新自己 ----------
   服务器 /lite/app.json：{ appv, url, sha256, size, sig }，签名和页面更新用同一把钥匙。
   发现比自己新的：后台下载压缩包 → 核对大小和 sha256 → 解压到 userData/app-update/<appv> → 告诉页面「重启更新吗？」。
   用户点了就退出，由新版 Xiaoqian.exe（带 --clawd-swap）等我们退出后把自己盖到安装文件夹、再打开；没点的话，下次打开时先自动换好再启动。 */
const APPV = 153; // 安装包版本号：v1.3.23 → 153。发新安装包时调大，再用 release-app.js 签名
const FIXED_SRV = 'https://xiaoqian.app'; // 自己的域名排第一
const OLD_SRV = 'https://xiaoqian.shuranyang33.workers.dev'; // 旧固定地址排第二
const SRV = () => FIXED_SRV; // 更新服务器全部固定，忽略内置/自定义地址，以后搬家只改 Worker 的 TARGET
const BACKUP_SRV = 'https://ywlm6o2iang2-production-51d0o10j.europe-west1.suga.run'; // workers.dev 国内常被拦，备用直达
const SRV_OK = () => path.join(app.getPath('userData'), 'server-ok.json');
function srvCandidates(primary, remembered) { // 纯函数方便测试；primary 已忽略，更新只走固定三地址
  const list = [FIXED_SRV, 'https://dl.xiaoqian.app', BACKUP_SRV, OLD_SRV]; // dl 同步了 lite/ 页面更新文件，国内竞速多一条快线 // workers.dev 国内常被拦排最后，备用直达排第二
  return remembered && list.includes(remembered) ? [remembered, ...list.filter(x => x !== remembered)] : list;
}
async function fetchSrv(pathname, timeoutMs) { // 三个地址并行竞速，谁先回用谁：国内被拦的地址会挂满超时，串行试会让用户干等几十秒看「服务器在睡觉」。成功记住，下次优先。签名验证在调用方照旧
  const remembered = (readJSON(SRV_OK()) || {}).srv;
  const cands = srvCandidates(SRV(), remembered);
  const one = async srv => {
    const r = await fetch(srv + pathname, { signal: AbortSignal.timeout(timeoutMs || 12000), cache: 'no-store' });
    if (!r.ok) throw new Error('http ' + r.status);
    return { r, srv };
  };
  try {
    const got = await Promise.any(cands.map(one));
    try { fs.writeFileSync(SRV_OK(), JSON.stringify({ srv: got.srv })); } catch {}
    return got;
  } catch (e) { throw (e && e.errors && e.errors[0]) || e || new Error('no server'); }
}
const APPUPD = () => path.join(app.getPath('userData'), 'app-update');
const q = s => String(s).replace(/'/g, "''"); // PowerShell 单引号字符串转义
const SYS = (...a) => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', ...a);
function appBody(m) { return { appv: m.appv, url: m.url, sha256: m.sha256, size: m.size }; } // 老字段签名体：老版本只认这四项，绝不能改
function appMirrorsOK(mirrors) {
  if (!Array.isArray(mirrors) || !mirrors.length || mirrors.length > 4) return false;
  return mirrors.every(mi => mi && Array.isArray(mi.parts) && mi.parts.length && mi.parts.length <= 16 &&
    mi.parts.every(pt => pt && /^https:\/\//.test(pt.url || '') && Number.isInteger(pt.size) && pt.size > 0 && pt.size <= 400 * 1024 * 1024 && /^[a-f0-9]{64}$/.test(pt.sha256 || '')));
}
function verifyApp(m) {
  if (!m || typeof m.sig !== 'string' || !Number.isInteger(m.appv) || typeof m.url !== 'string' || !/^https?:\/\//.test(m.url) || !/^[a-f0-9]{64}$/.test(m.sha256 || '') || !Number.isInteger(m.size)) return false;
  try { if (!crypto.verify(null, Buffer.from(JSON.stringify(appBody(m))), PUB, Buffer.from(m.sig, 'base64'))) return false; } catch { return false; }
  if (m.mirrors === undefined) return true; // 老格式 app.json 照常
  // 新字段（mirrors 分卷）用第二道签名 sig2 覆盖，老版本忽略新字段、老签名照样验得过
  if (!appMirrorsOK(m.mirrors) || typeof m.sig2 !== 'string') return false;
  if (m.mirrors.some(mi => mi.parts.reduce((a, pt) => a + pt.size, 0) !== m.size)) return false;
  try { return crypto.verify(null, Buffer.from(JSON.stringify({ ...appBody(m), mirrors: m.mirrors })), PUB, Buffer.from(m.sig2, 'base64')); } catch { return false; }
}
function appDownloadPlan(m) { // 纯函数方便测试：先 dl.xiaoqian.app 直链，再镜像分卷，最后 GitHub 整包；每条都核对大小+sha256，不对自动回退下一条
  const plan = [{ kind: 'url', url: 'https://dl.xiaoqian.app/xiaoqian-win.zip' }];
  if (Array.isArray(m.mirrors)) for (const mi of m.mirrors) if (mi && Array.isArray(mi.parts) && mi.parts.length) plan.push({ kind: 'parts', parts: mi.parts });
  plan.push({ kind: 'url', url: m.url });
  return plan;
}
async function streamToFile(url, file, hash, onGot) { // 边下边写边算哈希，不把整包攒内存
  const r = await fetch(url, { signal: AbortSignal.timeout(30 * 60000) });
  if (!r.ok || !r.body || !r.body.getReader) throw new Error('http ' + r.status);
  const rd = r.body.getReader(), ws = fs.createWriteStream(file, { flags: 'a' });
  let got = 0;
  try {
    for (;;) { const { done, value } = await rd.read(); if (done) break;
      const b = Buffer.from(value); got += b.length; hash.update(b); onGot(b.length);
      if (!ws.write(b)) await new Promise(res => ws.once('drain', res)); }
  } finally { ws.end(); await new Promise(res => ws.once('close', res)); }
  return got;
}
async function downloadAppZip(m, zip) { // 依次试镜像分卷→GitHub；拼合后整体核对大小+sha256，任一卷坏就回退下一条
  for (const step of appDownloadPlan(m)) {
    try {
      fs.rmSync(zip, { force: true });
      const hash = crypto.createHash('sha256'); let got = 0;
      const onGot = n => { got += n; tellProg(m.appv, got, m.size); };
      if (step.kind === 'parts') {
        for (const pt of step.parts) {
          const ph = crypto.createHash('sha256'); let pgot = 0;
          const n = await streamToFile(pt.url, zip, { update: b => { ph.update(b); hash.update(b); } }, x => { pgot += x; onGot(x); });
          if (n !== pt.size || ph.digest('hex') !== pt.sha256) throw new Error('part bad');
        }
      } else await streamToFile(step.url, zip, hash, onGot);
      if (got === m.size && hash.digest('hex') === m.sha256) return true;
    } catch {}
  }
  fs.rmSync(zip, { force: true });
  return false;
}
let appReady = null, appChecking = false;
function appPending() { // 已经下载解压好、还没换上的新安装包
  if (MAC || STORE) return null;
  const r = readJSON(path.join(APPUPD(), 'ready.json'));
  if (!r || !Number.isInteger(r.appv) || r.appv <= APPV) return null;
  const dir = path.join(APPUPD(), String(r.appv));
  return exeIn(dir) ? { ...r, dir } : null;
}
function tellApp() { if (appReady && win && !win.isDestroyed()) win.webContents.send('lite-update', { app: appReady.appv }); }
let progAt = 0; // 下载进度节流：最多每 500ms 告诉页面一次，别刷屏
function tellProg(appv, got, total, stage, force) { const now = Date.now(); if (!force && now - progAt < 500) return; progAt = now;
  if (win && !win.isDestroyed()) win.webContents.send('lite-update', { prog: { appv, got, total, pct: total > 0 ? Math.min(100, Math.floor(got * 100 / total)) : 0, stage: stage || 'dl' } }); }
function tellProgErr(appv) { if (win && !win.isDestroyed()) win.webContents.send('lite-update', { progErr: appv }); }
async function checkApp() {
  if (STEAM) return { st: 'latest' };
  if (STORE) return { st: 'store' }; // 商店版关自带外壳更新，商店负责
  if (MAC) return checkAppMac();
  if (!app.isPackaged || process.platform !== 'win32' || appChecking) return { st: 'skip' };
  if (appReady) { tellApp(); return { st: 'ready' }; }
  appChecking = true;
  try {
    if (!SRV()) return { st: 'nosrv' };
    const { r } = await fetchSrv('/lite/app.json');
    const m = await r.json();
    if (!verifyApp(m)) return { st: 'bad' };
    if (m.appv <= APPV) return { st: 'latest' };
    const pend = appPending(); if (pend && pend.appv === m.appv) { appReady = pend; tellApp(); return { st: 'ready' }; }
    const root = APPUPD(); ofs.rmSync(root, { recursive: true, force: true }); fs.mkdirSync(root, { recursive: true });
    tellProg(m.appv, 0, m.size, 'dl', true); // 开始下载就告诉页面，用户能看见进度而不是干等
    const zip = path.join(root, 'app.zip'), dir = path.join(root, String(m.appv));
    if (!await downloadAppZip(m, zip)) { tellProgErr(m.appv); return { st: 'bad' }; }
    tellProg(m.appv, m.size, m.size, 'unzip', true);
    fs.mkdirSync(dir, { recursive: true });
    await new Promise((res, rej) => execFile(SYS('tar.exe'), ['-xf', zip, '-C', dir], { windowsHide: true }, e => e ? rej(e) : res()))
      .catch(() => new Promise((res, rej) => execFile(SYS('WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${q(zip)}' -DestinationPath '${q(dir)}' -Force`], { windowsHide: true }, e => e ? rej(e) : res())));
    fs.rmSync(zip, { force: true });
    if (!exeIn(dir) || !fs.existsSync(path.join(dir, 'resources', 'app.asar'))) { tellProgErr(m.appv); return { st: 'bad' }; }
    fs.writeFileSync(path.join(root, 'ready.json'), JSON.stringify({ appv: m.appv, tries: 0 }));
    appReady = { appv: m.appv, dir }; tellApp();
    return { st: 'ready' };
  } catch (e) { tellProgErr(0); return { st: 'err', msg: String(e && e.message || e).slice(0, 200) }; }
  finally { appChecking = false; }
}
/* Mac 第一版：不自己换外壳（没签名的 .app 自己改自己会被 Gatekeeper 拦），只看服务器 /lite/app-mac.json
   （格式和 app.json 一样、同一把钥匙签名），有新的就弹一次窗：「去下载页」。页面更新（index.html / shim.js）照常自动。 */
const MAC_DL = srv => (srv || FIXED_SRV) + '/download';
const MAC_TOLD = () => path.join(app.getPath('userData'), 'mac-update-told.json');
async function checkAppMac(manual) {
  if (STEAM) return { st: 'latest' };
  if (STORE) return { st: 'store' };
  if (!app.isPackaged || appChecking) return { st: 'skip' };
  appChecking = true;
  try {
    if (!SRV()) return { st: 'nosrv' };
    const { r, srv } = await fetchSrv('/lite/app-mac.json');
    const m = await r.json();
    if (!verifyApp(m)) return { st: 'bad' };
    if (m.appv <= APPV) return { st: 'latest' };
    const told = readJSON(MAC_TOLD());
    if (!manual && told && told.appv === m.appv) return { st: 'told' };
    try { fs.writeFileSync(MAC_TOLD(), JSON.stringify({ appv: m.appv })); } catch {}
    const v = 'v' + String(m.appv).split('').join('.');
    const zh = /^zh/i.test(app.getLocale()), de = /^de/i.test(app.getLocale());
    const t = zh ? ['小钳有新版本啦（' + v + '）', '去下载页下载新的 Mac 安装包，替换「应用程序」里的旧小钳就好，数据不会丢。', ['去下载', '以后再说']]
      : de ? ['Neue Version von Xiaoqian (' + v + ')', 'Lade das neue Mac-Paket von der Download-Seite und ersetze die alte App. Deine Daten bleiben erhalten.', ['Herunterladen', 'Später']]
      : ['New Xiaoqian version (' + v + ')', 'Get the new Mac build from the download page and replace the old app. Your data stays.', ['Download', 'Later']];
    const { response } = await dialog.showMessageBox(win && !win.isDestroyed() ? win : undefined, { type: 'info', message: t[0], detail: t[1], buttons: t[2], defaultId: 0, cancelId: 1 });
    if (response === 0) shell.openExternal(MAC_DL(srv)); // 下载页上有 Gatekeeper 说明，比直接下 zip 好
    return { st: 'told' };
  } catch (e) { return { st: 'err', msg: String(e && e.message || e).slice(0, 200) }; }
  finally { appChecking = false; }
}
function applyApp() { // 退出，让新版自己把文件盖上去再打开
  if (MAC || STEAM || STORE) return false;
  const pend = appReady || appPending(); if (!pend || !app.isPackaged) return false;
  const rf = path.join(APPUPD(), 'ready.json'), r = readJSON(rf) || {};
  if ((r.tries | 0) >= 3) { ofs.rmSync(APPUPD(), { recursive: true, force: true }); appReady = null; return false; } // 换了几次都没成功：放弃这个版本，别一直重启
  fs.writeFileSync(rf, JSON.stringify({ ...r, appv: pend.appv, tries: (r.tries | 0) + 1 }));
  try { spawn(exeIn(pend.dir), ['--clawd-swap', path.dirname(process.execPath), String(process.pid)], { detached: true, stdio: 'ignore', cwd: pend.dir }).unref(); }
  catch { return false; }
  app.quit(); return true;
}

function expand(p) {
  p = String(p || '');
  if (p === '~' || p.startsWith('~/') || p.startsWith('~\\')) p = path.join(os.homedir(), p.slice(1));
  return path.normalize(p);
}

let wantTop = true;
/* 诊断用启动参数（平时不用，给排查「开着小钳整台电脑卡」用）：Xiaoqian.exe --diag=small,noretop,nofocus
   small：只开一个 560×380 的小窗口放在屏幕右下角（不铺满屏、不鼠标穿透）；noretop：不再每 1.5 秒把窗口顶到最上层；
   nofocus：不切换「不抢焦点」（窗口按普通方式可聚焦；Windows 现在默认就是这样）；stealth：Windows 上改回「不抢焦点」。可以单独用，也可以逗号连起来 */
const DIAG = new Set(((process.argv.find(a => /^--diag=/.test(a)) || '').slice(7)).split(',').filter(Boolean));
/* 鼠标穿透：以前用 setIgnoreMouseEvents(true, {forward:true})，Windows 上 Electron 为了「转发」会装一个全局低级鼠标钩子，
   小钳一忙（互动、画朋友的小人）整台电脑的鼠标都跟着卡。现在不转发：页面自己每 40ms 问一次鼠标位置（poll），
   鼠标走到小人身上就关掉穿透。想回到老办法做对比：--diag=fwd */
const FWD = DIAG.has('fwd');
/* 「不抢焦点」（窗口设成不可聚焦）：Windows 上有些电脑会出现「界面看得见、能悬停，但按下去的点击被吞掉（只收到松开），切走再切回来才好」，
   连右键菜单都点不动（诊断日志显示按下事件根本没进页面）。关掉「不可聚焦」后实测恢复正常。所以 Windows 默认让窗口普通可聚焦；
   代价是点小钳时可能让全屏视频 / 游戏退出全屏或暂停。想回到老办法：--diag=stealth。其他系统仍是不抢焦点（--diag=nofocus 也可以强制可聚焦）。 */
const FOCUSABLE = DIAG.has('nofocus') || (process.platform === 'win32' && !DIAG.has('stealth'));
/* 任务栏设成「自动隐藏」时，工作区就是整个屏幕，小钳铺满屏又总顶在最上面，会把从屏幕边缘弹出来的任务栏盖住（看起来像任务栏没了）。
   鼠标贴着屏幕边缘时先不顶，让任务栏自己浮上来 */
function nearTaskbarEdge() {
  try {
    const p = screen.getCursorScreenPoint(), d = screen.getDisplayNearestPoint(p), b = d.bounds, w = d.workArea, m = 90;
    if (w.x === b.x && w.y === b.y && w.width === b.width && w.height === b.height)
      return p.x - b.x < m || b.x + b.width - p.x < m || p.y - b.y < m || b.y + b.height - p.y < m;
  } catch {}
  return false;
}
let hiddenByKey = false, hideKeyOK = false, tray = null; // 声明提前：reTop 要读 hiddenByKey，别靠调用时机躲 TDZ
function reTop() { // 藏起来时绝不能顶：Windows 上 setAlwaysOnTop/moveTop 会把 hide() 藏好的窗口重新显示出来，穿透还开着，就是「角色还在但点不了」
  if (!win || win.isDestroyed() || hiddenByKey || !win.isVisible() || !wantTop || nearTaskbarEdge()) return;
  try { win.setAlwaysOnTop(true, 'screen-saver'); win.moveTop(); } catch {} }
/* 多屏幕：真窗口铺满所有显示器工作区的并集，螃蟹能跑到别的屏；单屏时和以前一模一样。
   可点区域仍只有螃蟹一小块（页面 poll/hitAt），窗口变大不改变穿透逻辑。 */
/*DESK5-MAIN-START*/
function unionRect(rects) { // 纯函数方便测试：矩形并集的外接框
  const rs = (rects || []).filter(r => r && [r.x, r.y, r.width, r.height].every(Number.isFinite) && r.width > 0 && r.height > 0);
  if (!rs.length) return null;
  const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y));
  return { x, y, width: Math.max(...rs.map(r => r.x + r.width)) - x, height: Math.max(...rs.map(r => r.y + r.height)) - y };
}
function feedCheck(p, st, installDir) { // 纯函数方便测试：喂文件只吃普通文件，不吃文件夹/根目录/自己
  if (typeof p !== 'string' || !p || p.length > 4096) return 'bad';
  if (!st || !st.isFile) return 'notfile';
  const r = path.parse(p).root;
  if (path.resolve(p) === path.resolve(r)) return 'root';
  if (installDir && path.resolve(p).toLowerCase().startsWith(path.resolve(installDir).toLowerCase() + path.sep)) return 'self';
  return '';
}
/*DESK5-MAIN-END*/
const unionWork = () => unionRect(screen.getAllDisplays().map(d => d.workArea)) || screen.getPrimaryDisplay().workArea;
function showWin() { const w = W(); if (!w) return; hiddenByKey = false; if (w.isMinimized()) w.restore(); w.show(); reTop(); try { w.webContents.send('lite-update', { shown: 1 }); } catch {} }
function hideWinOnly() { const w = W(); if (!w) return; hiddenByKey = true; thruForce(); w.hide(); }
function toggleHide() { // 快捷键共用：藏起来开会上课，再按一次回来
  const w = W(); if (!w) return;
  if (w.isVisible() && !hiddenByKey) hideWinOnly(); else showWin();
}
/* 系统托盘（右下角时钟旁边）：藏起来时也在，找不到软件的人第一反应就是去右下角看。
   点一下就出来，右键能显示 / 藏起来 / 退出。托盘建不出来（个别 Linux 桌面）只记日志，不挡启动。 */
function createTray() {
  if (tray || SWAPI > 0 || !GOT_LOCK) return;
  try {
    let img = nativeImage.createFromPath(path.join(__dirname, 'icon.png'));
    if (!img.isEmpty()) img = img.resize({ width: 16, height: 16 });
    tray = new Tray(img);
    tray.setToolTip('小钳 Xiaoqian');
    const zh = /^zh/i.test(app.getLocale()), de = /^de/i.test(app.getLocale());
    const t = zh ? ['显示小钳', '🫥 藏起来', '退出小钳'] : de ? ['Xiaoqian zeigen', '🫥 Verstecken', 'Xiaoqian beenden'] : ['Show Xiaoqian', '🫥 Hide', 'Quit Xiaoqian'];
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: t[0], click: showWin },
      { label: t[1], click: hideWinOnly },
      { type: 'separator' },
      { label: t[2], click: () => app.quit() }
    ]));
    tray.on('click', showWin);
    tray.on('double-click', showWin);
  } catch (e) { tray = null; logErr('tray', e); }
}
/* Windows：setFocusable(false) 会让窗口带上 NOACTIVATE / TOOLWINDOW 样式，于是 alt+tab 和任务管理器「应用」里都看不到小钳。
   这里把 TOOLWINDOW 去掉、加上 APPWINDOW（保留 NOACTIVATE，所以仍然不抢焦点），再通知系统刷新样式。
   不引入原生模块：起一个隐藏的 PowerShell 调 user32。只在窗口创建后做一次：Electron 之后切换「可聚焦」只会翻转 NOACTIVATE 这一位，
   不会再动 TOOLWINDOW / APPWINDOW（实测过）。别放回每次切换里：鼠标悬停在下拉框上就会切换，会不停地起 PowerShell */
let appWinTimer = null;
function fixAltTab() {
  if (process.platform !== 'win32' || !win || win.isDestroyed()) return;
  clearTimeout(appWinTimer);
  appWinTimer = setTimeout(() => {
    try {
      if (!win || win.isDestroyed()) return;
      const hb = win.getNativeWindowHandle(), hwnd = hb.length >= 8 ? hb.readBigUInt64LE(0).toString() : String(hb.readUInt32LE(0));
      const ps = '$ErrorActionPreference="Stop";Add-Type -Name N -Namespace X -MemberDefinition \'[DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")]public static extern IntPtr G(IntPtr h,int i);[DllImport("user32.dll",EntryPoint="SetWindowLongPtrW")]public static extern IntPtr S(IntPtr h,int i,IntPtr v);[DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int w,int c,uint f);\';'
        + '$h=[IntPtr]' + hwnd + ';$e=[long]([X.N]::G($h,-20)).ToInt64();$n=($e -bor 0x40000) -band (-bnot 0x80);'
        + 'if($n -ne $e){[void][X.N]::S($h,-20,[IntPtr]$n);$actual=[long]([X.N]::G($h,-20)).ToInt64();if(($actual -band 0x40080) -ne 0x40000){throw "window style update failed"};if(-not [X.N]::SetWindowPos($h,[IntPtr]::Zero,0,0,0,0,0x37)){throw "window refresh failed"}}';
      execFile(SYS('WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps], { windowsHide: true, timeout: 15000 }, (e, _stdout, stderr) => { if (e) logErr('fixAltTab', e, String(stderr || '').trim()); });
    } catch (e) { logErr('fixAltTab', e); }
  }, 300);
}
function create() {
  const wa0 = unionWork(); // 多屏：铺满所有屏的工作区并集，螃蟹能跑过去
  const wa = DIAG.has('small') ? { x: wa0.x + wa0.width - 560, y: wa0.y + wa0.height - 380, width: 560, height: 380 } : wa0;
  win = new BrowserWindow({
    x: wa.x, y: wa.y, width: wa.width, height: wa.height, frame: false, transparent: true, alwaysOnTop: true,
    hasShadow: false, resizable: false, thickFrame: false, minWidth: 40, minHeight: 40, maximizable: false, fullscreenable: false,
    skipTaskbar: false, backgroundColor: '#00000000', title: '小钳',
    icon: path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), additionalArguments: ['--xiaoqian-version=' + app.getVersion()], contextIsolation: true, sandbox: true, spellcheck: false, backgroundThrottling: false }
  });
  // 「总在最上层」：Windows 上别的窗口（比如浏览器打开网页）抢到前面时会把我们压下去。
  // 由程序本身盯着：切走的那一刻、之后每 1.5 秒都把窗口重新顶到最上层（screen-saver 级别比普通置顶更高；moveTop 不抢焦点）
  win.setAlwaysOnTop(true, 'screen-saver');
  // 输入框里右键：剪切 / 复制 / 粘贴 / 全选（Electron 默认没有右键菜单，兑换码之类的没法右键粘贴）
  win.webContents.on('context-menu', async (_e, p) => {
    if (!p.isEditable && !p.selectionText) return;
    let lang = app.getLocale();
    try { lang = await win.webContents.executeJavaScript('document.documentElement.lang'); }
    catch (e) { console.warn('无法读取界面语言，使用系统语言：', e); }
    if (!win || win.isDestroyed()) return;
    const labels = /^zh/i.test(lang) ? ['剪切', '复制', '粘贴', '全选']
      : /^de/i.test(lang) ? ['Ausschneiden', 'Kopieren', 'Einfügen', 'Alles auswählen']
      : ['Cut', 'Copy', 'Paste', 'Select all'];
    const f = p.editFlags || {}, t = [];
    if (p.isEditable) t.push({ label: labels[0], role: 'cut', enabled: !!f.canCut });
    t.push({ label: labels[1], role: 'copy', enabled: !!f.canCopy });
    if (p.isEditable) t.push({ label: labels[2], role: 'paste', enabled: !!f.canPaste }, { type: 'separator' }, { label: labels[3], role: 'selectAll' });
    Menu.buildFromTemplate(t).popup({ window: win });
  });
  win.on('blur', () => { thruForce(); if (wantTop && !DIAG.has('noretop')) [100, 600, 1500].forEach(t => setTimeout(reTop, t)); }); // 切到别的软件：先恢复穿透，别把全屏点击关死
  if (!DIAG.has('noretop')) setInterval(reTop, 1500);
  setInterval(thruTick, 500); // 穿透看门狗：主进程独立检查，不依赖页面活着
  if (!DIAG.has('small')) win.setIgnoreMouseEvents(true, FWD ? { forward: true } : undefined);
  // 平时点小钳不抢焦点：不然正在看的直播 / 全屏视频 / 游戏会因为窗口被激活而退出全屏或暂停。要打字（聊天、输入框）时页面再通知 focusable 打开
  if (!FOCUSABLE) { try { win.setFocusable(false); win.setSkipTaskbar(false); } catch {} }
  // Mac：每个桌面（空间）都显示，别的程序全屏时也浮在上面
  if (MAC) { try { win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch {} }
  if (!DIAG.has('small')) { const onDisp = () => { const w = W(); if (!w) return; try { const a = unionWork(); w.setResizable(true); w.setBounds(a); w.setResizable(false); w.webContents.send('lite-update', { displays: 1 }); } catch (e) { logErr('display-change', e); } };
    screen.on('display-metrics-changed', onDisp); screen.on('display-added', onDisp); screen.on('display-removed', onDisp); }
  let crashes = [], hangT = null;
  win.webContents.on('render-process-gone', (_e, d) => {
    logErr('render-process-gone', d && d.reason, d && d.exitCode);
    if (!d || d.reason === 'clean-exit') return;
    const now = Date.now(); crashes = crashes.filter(t => now - t < 120000); crashes.push(now);
    if (crashes.length > 3) { // 两分钟内崩了三次以上：别再无限重载
      if (cur > (bundledVer().v || 0)) { try { fs.writeFileSync(BAD(), JSON.stringify({ v: cur })); } catch {} crashes = []; loadPage(); }
      return;
    }
    setTimeout(() => { if (W()) loadPage(); }, 800);
  });
  win.on('unresponsive', () => { clearTimeout(hangT); hangT = setTimeout(() => { if (W()) { logErr('unresponsive for 20s, reloading'); loadPage(); } }, 20000); });
  win.on('responsive', () => clearTimeout(hangT));
  /* 窗口只能显示自己的页面：不让页面（或被它打开的东西）跳到别的网址，https 的交给系统浏览器。
     不然一旦外面的网页进了这个窗口，它就能通过 preload 调 trash / readdir 这些本机接口 */
  const own = u => { try { const p = require('url').fileURLToPath(u).toLowerCase(); return [BUNDLED, UPD()].some(d => p.startsWith(path.resolve(d).toLowerCase() + path.sep)); } catch { return false; } };
  const nav = (e, url) => { if (own(url)) return; e.preventDefault(); if (/^https:\/\//i.test(url)) shell.openExternal(url); };
  win.webContents.on('will-navigate', nav); win.webContents.on('will-redirect', nav);
  fixAltTab();
  loadPage();
  if (!STEAM) { setTimeout(checkUpdate, 15000); setInterval(checkUpdate, 6 * 3600e3); }
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url) || /^spotify:(playlist|album|track):[A-Za-z0-9]+$/.test(url)) shell.openExternal(url); return { action: 'deny' }; }); /* spotify: 唤起 Spotify 应用播完整版，下个安装包生效 */
}

/* Steam 版启动检查。steam.flag 里的 appId 是 Steamworks 给的应用号（上架前是 0，此时只跳过检查，方便本地测试）。
   appId 有了以后：必须由 Steam 启动、且账号拥有这个游戏，否则提示并退出。（还没在真实 Steam 环境里测过） */
function steamInit() {
  const cfg = readJSON(STEAM_FLAG) || {}, id = Number(cfg.appId) | 0;
  if (!id) { console.log('Steam 版：appId 还没填，跳过 Steam 检查'); return true; }
  try {
    const sw = require('steamworks.js');
    const c = sw.init(id);
    if (!c || !c.localplayer) throw new Error('no client');
    return true;
  } catch (e) {
    console.log('Steam 检查没通过：', String(e && e.message || e).slice(0, 200));
    dialog.showErrorBox('小钳', '请从 Steam 启动小钳。\nPlease start Xiaoqian from Steam.\nBitte starte Xiaoqian über Steam.');
    app.quit(); return false;
  }
}

app.on('second-instance', () => showWin()); // 双击桌面图标：已经在跑就直接出来（藏起来时也靠这个找回来）
app.on('activate', () => showWin()); // Mac：点程序坞图标
/* 跟着电脑音乐跳：页面开关打开时先走 audioDanceArm 报名（可信页面、15 秒内有效），
   然后 getDisplayMedia 才会被放行。只给系统声音回环（loopback，Windows 先行），不给麦克风。
   Electron 的接口要求同时给一个画面源占位，页面拿到后立刻停掉画面轨道、从不显示；
   声音只在页面本机分析音量和节拍，不录音、不上传。没报名的一律拒绝。 */
let audioDanceArm = 0;
function audioDanceSetup() {
  try {
    session.defaultSession.setDisplayMediaRequestHandler((_req, callback) => {
      if (process.platform !== 'win32' || Date.now() - audioDanceArm > 15000) { callback({}); return; }
      audioDanceArm = 0; // 一次报名只放行一次
      desktopCapturer.getSources({ types: ['screen'] })
        .then(sources => { if (sources && sources[0]) callback({ video: sources[0], audio: 'loopback' }); else callback({}); })
        .catch(() => callback({}));
    });
  } catch (e) { logErr('audioDanceSetup', e); }
}
app.whenReady().then(() => {
  audioDanceSetup();
  try { hideKeyOK = globalShortcut.register('CommandOrControl+Shift+H', toggleHide); if (!hideKeyOK) logErr('hide shortcut taken by another app'); } catch (e) { logErr('globalShortcut', e); }
  if (SWAPI > 0 || !GOT_LOCK) return;
  if (STEAM && !steamInit()) return; // Steam 版：没通过 Steam 启动就提示并退出
  if (!STEAM && appPending() && applyApp()) return;
  const done = readJSON(path.join(APPUPD(), 'ready.json')); // 已经换好的：过一会儿把下载的旧文件清掉
  if (done && done.appv <= APPV) setTimeout(() => { try { ofs.rmSync(APPUPD(), { recursive: true, force: true }); } catch {} }, 15000);
  create(); createTray(); if (!STEAM) { setTimeout(checkApp, 20000); setInterval(checkApp, 6 * 3600e3); } });
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch {} });

/* 只认来自我们自己页面（安装包自带的或签名更新下来的）的调用，别的网页即使进了窗口也调不了 trash / readdir 这些 */
const trusted = e => { try { const p = require('url').fileURLToPath(e.senderFrame.url).toLowerCase(); return [BUNDLED, UPD()].some(d => p.startsWith(path.resolve(d).toLowerCase() + path.sep)); } catch { return false; } };
const h = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!trusted(e)) throw new Error('forbidden'); return fn(...a); });
const SCREEN_PS = [
  "$src = @'",
  "using System;",
  "using System.Text;",
  "using System.Runtime.InteropServices;",
  "public static class ClawdForegroundWindow {",
  "  [DllImport(\"user32.dll\")] public static extern IntPtr GetForegroundWindow();",
  "  [DllImport(\"user32.dll\", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);",
  "  [DllImport(\"user32.dll\")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);",
  "}",
  "'@",
  "Add-Type -TypeDefinition $src",
  "$hwnd = [ClawdForegroundWindow]::GetForegroundWindow()",
  "$processId = [uint32]0",
  "[void][ClawdForegroundWindow]::GetWindowThreadProcessId($hwnd, [ref]$processId)",
  "$process = Get-Process -Id $processId -ErrorAction Stop",
  "$title = New-Object System.Text.StringBuilder 512",
  "[void][ClawdForegroundWindow]::GetWindowText($hwnd, $title, $title.Capacity)",
  "$name = $process.ProcessName.ToLowerInvariant()",
  "$caption = $title.ToString().ToLowerInvariant()",
  "$category = 'other'",
  "if ($name -match '^(clawd|xiaoqian|electron)$') { $category = 'desktop' }",
  "elseif ($name -match '^(code|cursor|devenv|idea64|webstorm|pycharm|rider|notepad\\+\\+)$') { $category = 'coding' }",
  "elseif ($name -match '^(winword|wordpad|notepad|write|soffice)$') { $category = 'writing' }",
  "elseif ($name -match '^(photoshop|illustrator|figma|mspaint|blender)$') { $category = 'design' }",
  "elseif ($name -match '^(zoom|teams|webex|meet)$' -or $caption -match '(meeting|正在会议|视频通话)') { $category = 'meeting' }",
  "elseif ($name -match '^(chrome|msedge|firefox|brave|opera)$') { $category = 'browser' }",
  "elseif ($name -match '^(musescore|musescore4|sibelius|finale)$') { $category = 'practice' }",
  "elseif ($name -match '^(spotify|cloudmusic|qqmusic|itunes|applemusic)$') { $category = 'music' }",
  "elseif ($name -match '^(wechat|qq|discord|whatsapp|telegram|signal)$') { $category = 'chat' }",
  "elseif ($name -match '^(vlc|obs64|wmplayer)$') { $category = 'media' }",
  "elseif ($name -match '^(steam|leagueclient|league of legends|valorant|genshinimpact|yuanshen|minecraft|robloxplayerbeta|cs2|dota2|overwatch|apex|fortniteclient-win64-shipping|javaw)$') { $category = 'game' }",
  "[Console]::Write($category)"
].join('\n');
h('screenContext', () => {
  if (process.platform !== 'win32') throw new Error('屏幕感知目前只支持 Windows');
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCREEN_PS],
      { windowsHide: true, timeout: 5000, maxBuffer: 1024 }, (error, stdout) => {
        if (error) return reject(new Error('无法读取当前前台软件，请稍后重试'));
        const category = String(stdout).trim();
        if (!['desktop', 'coding', 'writing', 'design', 'meeting', 'browser', 'media', 'music', 'chat', 'practice', 'game', 'other'].includes(category)) {
          return reject(new Error('无法识别当前前台软件'));
        }
        resolve({ category });
      });
  });
});
/* 音乐遥控（SMTC）：VIP 歌由网易云等官方客户端自己播，小钳只读歌名、按暂停/切歌，
   不碰账号、不存凭证。Windows 媒体会话是系统公开接口；优先挑网易云的会话，
   没有就用系统当前会话（排除小钳自己嵌入播放器的会话，免得遥控到自己）。
   起隐藏 PowerShell 调 WinRT，和屏幕感知同路数；页面只在歌单区展开时低频问。 */
const MEDIA_PS = [
  "$ErrorActionPreference='Stop'",
  "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8",
  "Add-Type -AssemblyName System.Runtime.WindowsRuntime",
  "$asTaskGeneric=([System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0]",
  "function AwaitOp($op,$type){$t=$asTaskGeneric.MakeGenericMethod($type).Invoke($null,@($op));$t.Wait(-1)|Out-Null;$t.Result}",
  "[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media,ContentType=WindowsRuntime]|Out-Null",
  "$mgr=AwaitOp ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])",
  "$s=$null",
  "foreach($x in $mgr.GetSessions()){if($x.SourceAppUserModelId -match '(?i)cloudmusic|netease|163music'){$s=$x;break}}",
  "if(-not $s){$cur=$mgr.GetCurrentSession();if($cur -and $cur.SourceAppUserModelId -notmatch '(?i)xiaoqian|clawd'){$s=$cur}}",
  "if(-not $s){[Console]::Write('{\"none\":true}');exit}",
  "$action='__ACTION__'",
  "if($action -eq 'toggle'){AwaitOp ($s.TryTogglePlayPauseAsync()) ([bool])|Out-Null;Start-Sleep -Milliseconds 350}",
  "elseif($action -eq 'next'){AwaitOp ($s.TrySkipNextAsync()) ([bool])|Out-Null;Start-Sleep -Milliseconds 350}",
  "elseif($action -eq 'prev'){AwaitOp ($s.TrySkipPreviousAsync()) ([bool])|Out-Null;Start-Sleep -Milliseconds 350}",
  "$props=AwaitOp ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])",
  "$pb=$s.GetPlaybackInfo()",
  "$obj=@{title=[string]$props.Title;artist=[string]$props.Artist;app=[string]$s.SourceAppUserModelId;playing=([string]$pb.PlaybackStatus -eq 'Playing');canNext=[bool]$pb.Controls.IsNextEnabled;canPrev=[bool]$pb.Controls.IsPreviousEnabled;canToggle=[bool]($pb.Controls.IsPlayEnabled -or $pb.Controls.IsPauseEnabled)}",
  "[Console]::Write(($obj|ConvertTo-Json -Compress))"
].join('\n');
let mediaCache = { at: 0, val: null }, mediaFlight = null;
h('mediaRemote', action => {
  if (!['info', 'toggle', 'next', 'prev'].includes(action)) throw new Error('bad action');
  if (process.platform !== 'win32') return { none: true, unsupported: true };
  if (action === 'info' && mediaCache.val && Date.now() - mediaCache.at < 2000) return mediaCache.val;
  if (mediaFlight) return mediaFlight;
  mediaFlight = new Promise(resolve => {
    execFile(SYS('WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-Command', MEDIA_PS.replace('__ACTION__', action)],
      { windowsHide: true, timeout: 8000, maxBuffer: 65536 }, (error, stdout) => {
        mediaFlight = null;
        let val = { none: true };
        if (!error) { try { const j = JSON.parse(String(stdout).trim()); if (j && typeof j === 'object') val = j.none ? { none: true } : {
          title: String(j.title || '').slice(0, 200), artist: String(j.artist || '').slice(0, 200),
          app: String(j.app || '').slice(0, 120), playing: !!j.playing,
          canNext: !!j.canNext, canPrev: !!j.canPrev, canToggle: !!j.canToggle }; } catch {} }
        mediaCache = { at: Date.now(), val };
        resolve(val);
      });
  });
  return mediaFlight;
});
h('getBounds', () => { const w = W(); return w ? w.getBounds() : { x: 0, y: 0, width: 0, height: 0 }; });
// Windows 上不可调大小的窗口，程序改尺寸会被挡住：改之前临时放开
h('setBounds', b => {
  const nb = { x: Math.round(b.x), y: Math.round(b.y), width: Math.max(40, Math.round(b.width)), height: Math.max(40, Math.round(b.height)) };
  win.setResizable(true);
  win.setMinimumSize(40, 40);
  win.setBounds(nb);
  const got = win.getBounds();
  if (got.width !== nb.width || got.height !== nb.height) { win.setSize(nb.width, nb.height); win.setPosition(nb.x, nb.y); }
  win.setResizable(false);
});
h('focusable', v => { const w = W(); if (!w || FOCUSABLE) return; try { w.setFocusable(!!v); w.setSkipTaskbar(false); /* Electron 在 Windows 上 setFocusable(false) 会顺手把任务栏图标藏掉，这里补回来 */ if (v) w.focus(); } catch {} });
h('ignore', (v, o) => { const w = W(); if (!w || DIAG.has('small')) return; thruIgnore = !!v; thruBeat = Date.now(); w.setIgnoreMouseEvents(!!v, v && FWD ? { forward: true } : undefined); });
h('cursor', st => { // 页面 poll 顺带报心跳：拖动状态 + 当前可交互区域（want，屏幕坐标），给看门狗判定用；旧页面不带参数也照常
  thruBeat = Date.now();
  if (st && typeof st === 'object') {
    thruDrag = !!st.drag;
    const r = st.rect;
    if (r && [r.x, r.y, r.width, r.height].every(n => Number.isFinite(n)) && r.width > 0 && r.height > 0 && r.width < 20000 && r.height < 20000)
      thruRect = { x: r.x, y: r.y, width: r.width, height: r.height };
  }
  return screen.getCursorScreenPoint();
});
h('isTop', () => { const w = W(); return w ? w.isAlwaysOnTop() : true; });
h('setTop', v => { const w = W(); wantTop = !!v; if (!w || hiddenByKey || !w.isVisible()) return; w.setAlwaysOnTop(wantTop, 'screen-saver'); if (wantTop) w.moveTop(); }); // 藏着时只记 wantTop，showWin 时 reTop 会补上，别把藏好的窗口顶出来
h('platform', () => process.platform);
h('audioDanceArm', () => { audioDanceArm = Date.now(); return process.platform === 'win32'; }); // 跟着电脑音乐跳：报名后 15 秒内放行一次系统声音
h('displays', () => screen.getAllDisplays().map(d => ({ x: d.workArea.x, y: d.workArea.y, width: d.workArea.width, height: d.workArea.height, primary: d.id === screen.getPrimaryDisplay().id })));
h('hideWin', mode => { if (mode === 'hide') hideWinOnly(); else if (mode === 'show') showWin(); else toggleHide(); return hiddenByKey; });
h('hideKey', () => ({ key: hideKeyOK, tray: !!tray })); // 快捷键被占用时页面要告诉用户，别让人藏了回不来
/* 喂文件：拖给小钳的文件进回收站。只进回收站、绝不真删；吃之前原生弹窗问一句（默认取消），
   页面被攻破也绕不过这个确认。只吃普通文件，不吃文件夹、不吃小钳自己的安装目录。 */
h('feedTrash', async paths => {
  const list = (Array.isArray(paths) ? paths : []).slice(0, 20);
  const ok = [], bad = [];
  for (const p of list) {
    let st = null; try { const s2 = await fs.promises.stat(String(p)); st = { isFile: s2.isFile() }; } catch {}
    if (feedCheck(p, st, path.dirname(process.execPath))) bad.push(path.basename(String(p || '?'))); else ok.push(path.resolve(p));
  }
  if (!ok.length) return { done: [], failed: bad, cancelled: false };
  const zh = /^zh/i.test(app.getLocale()), de = /^de/i.test(app.getLocale());
  const names = ok.map(p => path.basename(p)).join('\n');
  const t = zh ? ['把这 ' + ok.length + ' 个文件喂给小钳吗？吃掉就进回收站，还能捡回来。', names, ['喂给它 🗑️', '算了']]
    : de ? [ok.length + ' Datei(en) an Xiaoqian verfüttern? Sie landen im Papierkorb und lassen sich zurückholen.', names, ['Verfüttern 🗑️', 'Abbrechen']]
    : ['Feed these ' + ok.length + ' file(s) to Xiaoqian? They go to the trash and can be restored.', names, ['Feed it 🗑️', 'Cancel']];
  const { response } = await dialog.showMessageBox(win && !win.isDestroyed() ? win : undefined, { type: 'question', message: t[0], detail: t[1], buttons: t[2], defaultId: 1, cancelId: 1 });
  if (response !== 0) return { done: [], failed: bad, cancelled: true };
  const done = [];
  for (const p of ok) { try { await shell.trashItem(p); done.push(path.basename(p)); } catch { bad.push(path.basename(p)); } }
  return { done, failed: bad, cancelled: false };
});
h('quit', () => app.quit());
h('pageOK', () => { clearTimeout(okTimer); });
h('checkUpdate', () => { if (MAC) checkAppMac(true); else checkApp(); return checkUpdate(); });
h('applyApp', () => applyApp());
h('applyUpdate', () => { if (ready) { ready = null; loadPage(); } });
h('pageVer', () => ({ v: cur, shell: SHELL, app: APPV }));
// 手机提醒：只允许 https，发到 PushPlus / ntfy
h('push', async (url, body) => {
  if (typeof url !== 'string' || !/^https:\/\//i.test(url) || url.length > 4000) throw new Error('bad url');
  const o = body == null ? {} : { method: 'POST', body: String(body).slice(0, 1000), headers: { Title: '小钳', 'Content-Type': 'text/plain; charset=utf-8' } };
  const r = await fetch(url, { ...o, signal: AbortSignal.timeout(15000) });
  const t = (await r.text()).slice(0, 300);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  if (/pushplus/i.test(url)) { try { const j = JSON.parse(t); if (j.code !== 200) throw new Error(j.msg || ('code ' + j.code)); } catch (e) { if (!(e instanceof SyntaxError)) throw e; } }
  return true;
});
// 开机自启：Windows 用 exe 路径；Mac 上 path 参数没用，直接登记这个 .app（「系统设置 → 通用 → 登录项」里能看到）；
// Linux 的 Electron 登录项 API 不支持，自己写 ~/.config/autostart/xiaoqian.desktop，Exec 指向 AppImage 本体
// （AppImage 运行时 process.execPath 在临时挂载目录里，重启就没了，所以要用 APPIMAGE 环境变量）。
const AUTO_FILE = () => path.join(os.homedir(), '.config', 'autostart', 'xiaoqian.desktop');
function getAutoLinux() { try { return !/^Hidden=true/m.test(fs.readFileSync(AUTO_FILE(), 'utf8')); } catch { return false; } }
function setAutoLinux(v) {
  const f = AUTO_FILE();
  if (!v) { try { fs.unlinkSync(f); } catch {} return; }
  const exe = process.env.APPIMAGE || process.execPath;
  const esc = '"' + exe.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/%/g, '%%') + '"';
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, '[Desktop Entry]\nType=Application\nName=小钳\nComment=A tiny desktop crab\nExec=' + esc + '\nTerminal=false\nX-GNOME-Autostart-enabled=true\n', 'utf8');
}
h('getAuto', () => LINUX ? getAutoLinux() : MAC ? app.getLoginItemSettings().openAtLogin : app.getLoginItemSettings({ path: process.execPath }).openAtLogin);
h('setAuto', v => { if (LINUX) setAutoLinux(!!v); else if (MAC) app.setLoginItemSettings({ openAtLogin: !!v }); else app.setLoginItemSettings({ openAtLogin: !!v, path: process.execPath }); });
// 自动备份：只能写进「文档/小螃蟹备份」，只留最近 keep 份自动备份
const BKDIR = () => path.join(app.getPath('documents'), '小螃蟹备份');
/* 文件接口只许碰自己的数据目录和备份目录：页面里现在没有实际用途（找快捷方式/自动备份走的是 Claude 版
   desktop.fs 和 bkWrite），留着只是兼容。万一页面被别人内容攻破，也列不出、删不掉用户其他文件。
   符号链接用 realpath 解析后再比，链接指到外面一样挡住；目录本身不许删。 */
function fsAllowed(p, forTrash) {
  if (typeof p !== 'string' || !p || p.length > 4096) throw new Error('forbidden');
  let target = path.resolve(expand(p));
  try { target = fs.realpathSync(target); } catch { if (forTrash) throw new Error('forbidden'); }
  const roots = [app.getPath('userData'), BKDIR()].map(r => { try { return fs.realpathSync(r); } catch { return path.resolve(r); } });
  const inside = roots.some(r => target === r || target.startsWith(r + path.sep));
  if (!inside || (forTrash && roots.includes(target))) throw new Error('forbidden');
  return target;
}
h('readdir', async p => (await fs.promises.readdir(fsAllowed(p), { withFileTypes: true })).map(d => ({ name: d.name, isDirectory: d.isDirectory(), isFile: d.isFile() })));
h('stat', async p => { const s = await fs.promises.stat(fsAllowed(p)); return { isDirectory: s.isDirectory(), isFile: s.isFile(), size: s.size }; });
h('trash', async p => {
  const target = fsAllowed(p, true);
  const zh = /^zh/i.test(app.getLocale()), de = /^de/i.test(app.getLocale());
  const t = zh ? ['把这个文件移到回收站吗？', target, ['移到回收站', '取消']]
    : de ? ['Diese Datei in den Papierkorb legen?', target, ['In den Papierkorb', 'Abbrechen']]
    : ['Move this file to the trash?', target, ['Move to trash', 'Cancel']];
  const { response } = await dialog.showMessageBox(win && !win.isDestroyed() ? win : undefined, { type: 'warning', message: t[0], detail: t[1], buttons: t[2], defaultId: 1, cancelId: 1 });
  if (response !== 0) throw new Error('cancelled');
  await shell.trashItem(target);
});
h('bkWrite', async (name, text, keep) => {
  if (typeof name !== 'string' || !/^小螃蟹(自动)?备份-[\w一-鿿-]{1,60}\.json$/.test(name) || typeof text !== 'string' || text.length > 20e6) throw new Error('bad');
  const dir = BKDIR(); await fs.promises.mkdir(dir, { recursive: true });
  await fs.promises.writeFile(path.join(dir, name), text, 'utf8');
  if (keep > 0) {
    const old = (await fs.promises.readdir(dir)).filter(f => /^小螃蟹自动备份-\d{8}\.json$/.test(f)).sort().reverse().slice(keep);
    for (const f of old) await fs.promises.unlink(path.join(dir, f)).catch(() => {});
  }
  return dir;
});
h('bkOpen', async () => { const dir = BKDIR(); await fs.promises.mkdir(dir, { recursive: true }); await shell.openPath(dir); return dir; });
h('menu', tpl => new Promise(resolve => {
  let done = false;
  const build = items => items.map(it => {
    const o = { label: it.label, type: it.type, checked: it.checked, enabled: it.enabled !== false };
    if (it.type === 'separator') return { type: 'separator' };
    if (it.submenu) o.submenu = build(it.submenu);
    if (it.id != null) o.click = () => { done = true; resolve(it.id); };
    Object.keys(o).forEach(k => o[k] === undefined && delete o[k]);
    return o;
  });
  Menu.buildFromTemplate(build(tpl)).popup({ window: win, callback: () => setTimeout(() => { if (!done) resolve(null); }, 80) });
}));
