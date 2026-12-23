const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');
// Node 20（CI）没有全局 WebSocket，用依赖里的 ws 兜底；Node 22+ 用内置的
const WS = globalThis.WebSocket || require('ws');

function connect(port, uid, iid) {
  return new Promise((resolve, reject) => {
    const ws = new WS(`ws://127.0.0.1:${port}/?room=clawd&uid=${uid}&k=${'k'.repeat(32)}&iid=${iid}`);
    const msgs = [];
    ws.onmessage = ev => { const m = JSON.parse(ev.data); msgs.push(m); if (m.t === 'welcome') resolve({ ws, welcome: m, msgs }); };
    ws.onerror = reject;
    setTimeout(() => reject(new Error('connect timeout')), 8000);
  });
}

test('same-window reconnect: welcome list does not contain the ghost of itself', async () => {
  const port = 18787 + Math.floor(Math.random() * 500);
  const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), DATA_DIR: fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'xq-')) }, stdio: 'ignore' });
  try {
    // 等服务器起来
    for (let i = 0; ; i++) {
      try { const r = await fetch(`http://127.0.0.1:${port}/`); if (r.status) break; } catch { if (i > 50) throw new Error('server not up'); await new Promise(r => setTimeout(r, 200)); }
    }
    const uid = 'ghostuser0000001';
    const first = await connect(port, uid, 'windowiid00001');
    first.ws.send(JSON.stringify({ t: 'presence', data: { pn: '小钳', vis: true } }));
    await new Promise(r => setTimeout(r, 300));
    // 网卡/刷新：旧连接还没关，新连接带着同一个 iid 进来
    const second = await connect(port, uid, 'windowiid00001');
    const selfPeers = second.welcome.peers.filter(p => p.by === uid);
    assert.equal(selfPeers.length, 1, 'welcome 里只能有自己一个，不能带旧幽灵');
    assert.equal(selfPeers[0].peer, second.welcome.peer);
    // 真正的第二个窗口（iid 不同）不受影响：名单里能看到第一个窗口
    const third = await connect(port, uid, 'windowiid00002');
    assert.ok(third.welcome.peers.some(p => p.peer === second.welcome.peer), '真第二窗口应能看到第一窗口');
    second.ws.close(); third.ws.close();
  } finally { srv.kill(); }
});

test('client hides snapshot self until it proves alive', () => {
  const shim = fs.readFileSync(path.join(root, 'app/shim.js'), 'utf8');
  const page = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8');
  assert.match(shim, /p\._snap = 1/);
  assert.match(page, /p\.isMe&&p\.snap/);
  // 危险区计数不变
  const count = re => (page.match(re) || []).length;
  assert.equal(count(/fit\(/g), 48);
  assert.equal(count(/setBounds/g), 2);
  assert.equal(count(/through/g), 20);
  assert.equal(count(/poll\(/g), 6);
  assert.equal(count(/setInterval/g), 52);
  assert.equal(count(/resize/g), 12);
  assert.equal(count(/unhandledrejection/g), 1);
});
