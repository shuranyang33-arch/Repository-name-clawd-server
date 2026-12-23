const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const BACKUP = 'ywlm6o2iang2-production-51d0o10j.europe-west1.suga.run';

function loadShim(store) {
  const sockets = [];
  class FakeWS {
    constructor(url) { this.url = url; this.readyState = 0; sockets.push(this); }
    send() {}
    close() { this.readyState = 3; if (this.onclose) this.onclose({ code: 1006 }); }
    welcome() { this.readyState = 1; this.onmessage({ data: JSON.stringify({ t: 'welcome', peer: 'p1', persist: true, ai: true, peers: [] }) }); }
  }
  const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const sandbox = {
    console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {}, crypto: require('crypto').webcrypto,
    localStorage: ls, sessionStorage: { getItem: () => null, setItem: () => {} },
    WebSocket: FakeWS, Event: class {},
    screen: {}, document: { addEventListener: () => {}, documentElement: { classList: { toggle: () => {} } }, createElement: () => ({ style: {} }), head: { appendChild: () => {} }, getElementById: () => null },
  };
  sandbox.window = sandbox;
  sandbox.window.lite = { invoke: async () => null };
  sandbox.window.dispatchEvent = () => {};
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, 'app/shim.js'), 'utf8'), sandbox);
  return { sandbox, sockets };
}
const wait = ms => new Promise(r => setTimeout(r, ms));

test('主地址连不上自动切备用，连上记住', async () => {
  const store = {};
  const { sandbox, sockets } = loadShim(store);
  const room = await sandbox.window.claude.use('room');
  assert.ok(room);
  assert.match(sockets[0].url, /xiaoqian\.app/);
  sockets[0].close(); // 没 welcome 就断 = 被拦
  await wait(450);
  assert.equal(sockets.length, 2);
  assert.ok(sockets[1].url.includes(BACKUP), sockets[1].url); // 第二候选备用直达（workers.dev 国内常被拦排最后）
  sockets[1].close();
  await wait(450);
  assert.equal(sockets.length, 3);
  assert.match(sockets[2].url, /workers\.dev/); // 第三候选旧固定地址
  sockets[2].welcome();
  assert.ok(store['lite-server-ok'].includes('workers.dev'));
  assert.ok(sandbox.window.claudeLite.getServer().includes('workers.dev'));
});

test('记住备用后下次优先备用', async () => {
  const store = { 'lite-server-ok': 'https://' + BACKUP };
  const { sandbox, sockets } = loadShim(store);
  await sandbox.window.claude.use('room');
  assert.ok(sockets[0].url.includes(BACKUP));
});

test('服务器固定：以前填的自定义地址被清掉，只连固定三地址', async () => {
  const store = { 'lite-server': 'wss://example.com:9999', 'lite-server-ok': 'https://example.com' };
  const { sandbox, sockets } = loadShim(store);
  await sandbox.window.claude.use('room');
  assert.ok(!('lite-server' in store), '自定义地址应被清掉');
  assert.match(sockets[0].url, /xiaoqian\.app/);
  sockets[0].close();
  await wait(450);
  assert.ok(sockets[1].url.includes(BACKUP), sockets[1].url);
  assert.ok(sockets.every(s => !s.url.includes('example.com')), '不该连自定义地址');
  sandbox.window.claudeLite.setServer('https://example.com');
  assert.ok(!('lite-server' in store), 'setServer 不应再写入自定义地址');
});

test('更新候选：只走固定四地址且记住优先，自定义被忽略', () => {
  const main = fs.readFileSync(path.join(root, 'app/main.js'), 'utf8');
  const m = main.match(/function srvCandidates[\s\S]*?\n}/);
  assert.ok(m);
  const FIXED_SRV = 'https://xiaoqian.app';
  const OLD_SRV = 'https://xiaoqian.shuranyang33.workers.dev';
  const BACKUP_SRV = 'https://' + BACKUP;
  const srvCandidates = eval('(' + m[0].replace('function srvCandidates', 'function') + ')');
  assert.deepEqual(srvCandidates(FIXED_SRV, ''), [FIXED_SRV, 'https://dl.xiaoqian.app', BACKUP_SRV, OLD_SRV]);
  assert.deepEqual(srvCandidates(FIXED_SRV, BACKUP_SRV), [BACKUP_SRV, FIXED_SRV, 'https://dl.xiaoqian.app', OLD_SRV]);
  assert.deepEqual(srvCandidates('https://example.com', BACKUP_SRV), [BACKUP_SRV, FIXED_SRV, 'https://dl.xiaoqian.app', OLD_SRV]);
  for (const p of ['/lite/manifest.json', '/lite/app.json', '/lite/app-mac.json'])
    assert.ok(main.includes("fetchSrv('" + p + "')"), p + ' 应走备用切换');
  assert.ok(main.includes('verify(man)') && main.includes('verifyApp(m)'), '签名验证保留');
});

test('手机页同源、下载页版本 1.3.22', () => {
  const mob = fs.readFileSync(path.join(root, 'mobile.html'), 'utf8');
  assert.ok(mob.includes("location.origin.replace(/^http/,'ws')"));
  assert.ok(!mob.includes('workers.dev'), '手机页不应跳回 workers.dev');
  const dl = fs.readFileSync(path.join(root, 'download.html'), 'utf8');
  assert.ok(!dl.includes('Mac v1.3.16'));
  assert.ok(dl.includes('v1.3.22'));
});

// shim 的重连定时器会一直排下去（假 WebSocket 永远连不上），测试跑完进程不会自己退出，CI 里会一直挂着。
require('node:test').after(() => { setTimeout(() => process.exit(process.exitCode || 0), 300); });
