const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'clawd2', 'index.html'), 'utf8');
const slice = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const WS = globalThis.WebSocket || require('ws');
const U = ch => '@24x20e:' + ch.repeat(480);

function clientCtx(SHOP, ITEMS, calls) {
  const code = slice(html, 'function shopEntryFor(it)', 'function fitPreviewLook');
  const ctx = {
    SHOP, ITEMS,
    btlOK: () => true,
    room: { _request: async m => { calls.push(m); return { ok: true }; } },
    validSize: z => ['s', 'm', 'l'].includes(z) ? z : 'm',
    store: { set() {} }, shopSync: async () => {}, say() {}, T: x => x,
    LOOK: { cx: {} }, CXK: ['f', 'g', 's', 'x', 'h', 'u', 'v', 'b'],
    longCode: () => 'code', cloudSave() {}, wear() {}, buildDress() {}
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  return ctx;
}

test('status matches listing by shopId/oldU, not only exact content', () => {
  const entry = { id: 'art1', k: 'b', u: U('W'), oldU: U('R'), n: '白昼圣女', z: 'm', m: true };
  const ctx = clientCtx([entry], [], []);
  // 本地已改新版、商店还停旧版：靠 shopId 认出已上架，不再显示未分享
  assert.equal(ctx.shopEntryFor({ shopId: 'art1', k: 'b', u: U('K'), n: '白昼' }), entry);
  // 还没记 shopId，但本地内容正是条目的上一版
  assert.equal(ctx.shopEntryFor({ k: 'b', u: U('R'), n: '白昼' }), entry);
  // 别人的条目不能靠 oldU 冒认
  const other = { ...entry, id: 'art2', m: false };
  const ctx2 = clientCtx([other], [], []);
  assert.equal(ctx2.shopEntryFor({ k: 'b', u: U('R'), n: '白昼' }), null);
});

test('heal links diverged own listing and syncs latest local version', async () => {
  const entry = { id: 'art1', k: 'b', u: U('W'), oldU: '', n: '白昼圣女', z: 'm', m: true };
  const it = { mine: true, sub: 1, k: 'b', u: U('K'), n: '白昼', z: 'l', sleep: '' };
  const calls = [];
  const ctx = clientCtx([entry], [it], calls);
  ctx.shopHealOwn();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(it.shopId, 'art1');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].t, 'shopEdit');
  assert.equal(calls[0].id2, 'art1');
  assert.equal(calls[0].u, U('K'));
  assert.equal(entry.u, U('K'));
  assert.equal(entry.n, '白昼');
});

test('server: second shopEdit still finds the listing (by id)', async () => {
  const port = 19287 + Math.floor(Math.random() * 500);
  const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), DATA_DIR: fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'xq-')) }, stdio: 'ignore' });
  try {
    for (let i = 0; ; i++) {
      try { const r = await fetch(`http://127.0.0.1:${port}/`); if (r.status) break; } catch { if (i > 50) throw new Error('server not up'); await new Promise(r => setTimeout(r, 200)); }
    }
    const ws = new WS(`ws://127.0.0.1:${port}/?room=clawd&uid=shopuser00000001&k=${'k'.repeat(32)}&iid=shopiid0000001`);
    const pending = new Map();
    await new Promise((resolve, reject) => {
      ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.t === 'welcome') resolve(); if (m.t === 'res' && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
      ws.onerror = reject;
      setTimeout(() => reject(new Error('connect timeout')), 8000);
    });
    let seq = 0;
    const req = m => new Promise(resolve => { const id = 'r' + (++seq); pending.set(id, resolve); ws.send(JSON.stringify({ ...m, id })); });
    const sub = await req({ t: 'shopSub', n: '白昼圣女', k: 'b', u: U('W'), z: 'm', p: 10 });
    assert.equal(sub.ok, true, JSON.stringify(sub));
    assert.ok(sub.id2, 'shopSub returns listing id');
    const e1 = await req({ t: 'shopEdit', id2: sub.id2, oldK: 'b', oldU: U('W'), n: '白昼', k: 'b', u: U('R'), z: 'l' });
    assert.equal(e1.ok, true, JSON.stringify(e1));
    // 第二次改：条目还挂在首次上架的 key 下，只靠 seaKey(oldK,oldU) 找不到——以前这里必失败
    const e2 = await req({ t: 'shopEdit', id2: sub.id2, oldK: 'b', oldU: U('R'), n: '白昼', k: 'b', u: U('K'), z: 'l' });
    assert.equal(e2.ok, true, JSON.stringify(e2));
    const list = await req({ t: 'shopList', canvas2: 1 });
    const mine = list.l.find(x => x.id === sub.id2);
    assert.ok(mine, 'listing still in shop');
    assert.equal(mine.u, U('K'));
    assert.equal(mine.oldU, U('R'));
    assert.equal(mine.m, true);
    ws.close();
  } finally { srv.kill(); }
});
