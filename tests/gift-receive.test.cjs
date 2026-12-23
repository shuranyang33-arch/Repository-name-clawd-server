const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');

// 领礼物：以前任何错误都说「请检查网络和本机存储空间」，真实原因（超时 / 本机处理失败）被盖住。
const a = src.indexOf('let giftBusy=false');
const b = src.indexOf('\n', src.indexOf('}finally{giftBusy=false;if(giftAgain)', a));
const code = src.slice(a, b);

function make(request, receive) {
  const said = [], retries = [];
  const ctx = vm.createContext({
    btlOK: () => true, said, retries, errText: e => typeof e === 'string' ? e : (typeof e?.message === 'string' ? e.message : typeof e?.err === 'string' ? e.err : ''), L3: (zh) => zh, console: { warn() {} },
    room: { _request: request }, receiveSafeGift: receive, say: t => said.push(t),
    setTimeout: (f, ms) => { retries.push(ms); return 1; }, clearTimeout() {},
    shopSync() {}, homeRefresh() {}, wake() {}, hop() {}, heart() {}, sfx() {}, moment() {}, buildDress() {},
    friendByNick() { return null; }, dmAdd() {}, tab: '', mode: '', wsLook: false, T: x => x, refT: 0, Math,
  });
  vm.runInContext(code, ctx);
  return ctx;
}

test('代码片段能被找到', () => { assert.ok(a > 0 && b > a); });

test('连接超时：安静自动重试，连续失败超过5分钟才提示一次，且不再说“存储空间”', async () => {
  const c = make(() => Promise.reject(new Error('timeout')), () => { throw new Error('不该被调用'); });
  await vm.runInContext('giftGet()', c);
  await vm.runInContext('giftGet()', c);
  assert.equal(c.said.length, 0, '服务器重启那阵失败不弹窗');
  assert.ok(c.retries.length >= 1, '已安排重试');
  vm.runInContext('giftFailSince = Date.now() - 6 * 60000', c); // 假装已经连续失败6分钟
  await vm.runInContext('giftGet()', c);
  assert.equal(c.said.length, 1);
  assert.ok(/连接服务器/.test(c.said[0]) && !/timeout|\[object/.test(c.said[0]), '只说人话，不拼内部错误');
  assert.ok(!/存储空间/.test(c.said[0]));
  await vm.runInContext('giftGet()', c);
  assert.equal(c.said.length, 1, '提过一次不再提');
});

test('本机处理礼物出错：说出真实原因，最多提示 3 次', async () => {
  const gift = { rid: 'a'.repeat(32), receiptOnly: true };
  const req = m => Promise.resolve(m.t === 'giftCaps' ? { ok: true, receipt: 1 } : { ok: true, receipt: 1, l: [gift] });
  const c = make(req, () => { throw new Error('作品保存失败'); });
  for (let i = 0; i < 5; i++) await vm.runInContext('giftGet()', c);
  assert.equal(c.said.length, 3);
  assert.ok(c.said.every(t => t.includes('作品保存失败') && !/检查网络/.test(t)));
});
