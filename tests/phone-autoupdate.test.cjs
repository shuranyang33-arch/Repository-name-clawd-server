const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const server = read('server.js'), phone = read('mobile.html');

test('server: the phone page carries its version, and /m/ver answers with the same one', () => {
  const pv = /const pageVer = b => [^\n]*/.exec(server); assert.ok(pv);
  const ctx = vm.createContext({ crypto: require('node:crypto') });
  vm.runInContext(pv[0] + ';globalThis.pageVer=pageVer', ctx);
  const a = ctx.pageVer(Buffer.from('<html>1</html>')), b = ctx.pageVer(Buffer.from('<html>2</html>'));
  assert.match(a, /^[0-9a-f]{12}$/); assert.notEqual(a, b); assert.equal(a, ctx.pageVer(Buffer.from('<html>1</html>')));
  assert.match(server, /if \(p === '\/m\/ver'\) \{ const b = fileOr\('mobile\.html'\); if \(b\) return out\('text\/plain; charset=utf-8', pageVer\(b\), 'no-store'\); \}/);
  assert.match(server, /replace\('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="m-ver" content="' \+ pageVer\(b\) \+ '">'\)/);
  assert.ok(phone.includes('<meta charset="utf-8">'));            // 服务器要在这一行后面插版本号
});

function client(ver, serverVer, busy) {
  const calls = { reload: 0, bar: 0 };
  const m = /async function mCheck\(back\)\{[\s\S]*?catch\(e\)\{\}\}/.exec(phone); assert.ok(m);
  const ctx = vm.createContext({ MVER: ver, mUpdBar: null, mBusy: () => busy, document: { hidden: false, body: { appendChild() { calls.bar++; } } },
    START: '', sessionStorage: { getItem: () => null, setItem() {} },
    fetch: async u => ({ ok: true, text: async () => u === '/m/ver' ? serverVer : '<meta name="m-ver" content="' + serverVer + '">' }), location: { reload() { calls.reload++; } }, el: () => ({}), T: s => s });
  vm.runInContext(m[0] + ';globalThis.mCheck=mCheck', ctx);
  return { check: ctx.mCheck, calls };
}
test('phone: refreshes by itself on return when idle, shows a tap-to-refresh bar when busy or being watched, does nothing when up to date', async () => {
  let c = client('aaaaaaaaaaaa', 'bbbbbbbbbbbb', false); await c.check(1); assert.deepEqual(c.calls, { reload: 1, bar: 0 });
  c = client('aaaaaaaaaaaa', 'bbbbbbbbbbbb', false); await c.check(); assert.deepEqual(c.calls, { reload: 0, bar: 1 });   // 正看着，不打断
  c = client('aaaaaaaaaaaa', 'bbbbbbbbbbbb', true); await c.check(1); await c.check(1); assert.deepEqual(c.calls, { reload: 0, bar: 1 });   // 提示条只放一次
  c = client('aaaaaaaaaaaa', 'aaaaaaaaaaaa', false); await c.check(); assert.deepEqual(c.calls, { reload: 0, bar: 0 });
  c = client('aaaaaaaaaaaa', '<html>oops</html>', false); await c.check(); assert.deepEqual(c.calls, { reload: 0, bar: 0 });   // 乱七八糟的回复不刷新
  c = client('', 'bbbbbbbbbbbb', false); await c.check(); assert.deepEqual(c.calls, { reload: 0, bar: 0 });                     // 没有版本号（本地打开）不检查
});
test('phone: checks when coming back to the foreground and every 10 minutes; creator or typed text counts as busy', () => {
  assert.match(phone, /if\(!document\.hidden\)\{mCheck\(1\);if\(okConn\)\{if\(SV\.dirty\)svFlush\(\)/); // 回前台查更新 + 云存档同步
  assert.match(phone, /setInterval\(mCheck,10\*60000\)/);
  assert.match(phone, /const mBusy=\(\)=>\{if\(tab==='cr'\)return true;if\(\$\('inp'\)&&\$\('inp'\)\.value\.trim\(\)\)return true;/);
});
test('phone: opening from the home screen icon does not reload the page, and a fresh phone keeps the scanned identity', () => {
  assert.match(phone, /if\(!inst\)location\.replace\('\/m\?'\+hs\)/);
  assert.match(phone, /if\(u&&ls\.get\('me',null\)&&ls\.get\('alias',null\)/);
  assert.match(server, /e\.request\.mode==='navigate'/);
});
