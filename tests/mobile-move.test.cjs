/* 2027-01-01 舒然：手机上领养的小钳能搬到电脑，同一只两边都能用 */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), srv = read('server.js'), shim = read('app/shim.js');
const K = 'k'.repeat(32), U = 'phoneuser1';
function world() {
  const got = [], x = { Map, Date, String, setTimeout, clearTimeout, crypto, send: (ws, o) => got.push([ws.n, o]), saveRecord: () => ({ data: {} }), AUTH: new Map([[U, crypto.createHash('sha256').update(U + ':' + K).digest('hex')]]) };
  vm.createContext(x); vm.runInContext(srv.slice(srv.indexOf('/*MOVE*/'), srv.indexOf('/*/MOVE*/')) + ';globalThis.T={moveNew,moveAsk,moveYes}', x);
  return { ...x.T, got, ph: { mob: true, by: U, ws: { n: 'ph', readyState: 1 }, presence: { nick: '舒然' } }, pc: { by: 'pcuser0001', ip: '1', ws: { n: 'pc', readyState: 1 } } };
}
test('数字对、手机点同意，电脑才拿到身份；数字只能用一次', () => {
  const w = world(), { code } = w.moveNew(w.ph); assert.match(code, /^\d{6}$/);
  w.moveAsk(w.pc, { id: 1, code }); const rid = w.got[0][1].data.rid; assert.equal(w.got.length, 1); assert.equal(w.got[0][0], 'ph');
  assert.equal(w.moveYes({ ...w.ph }, { rid, yes: 1, k: K }).err, 'gone', '别的连接不能替手机同意');
  assert.equal(w.moveYes(w.ph, { rid, yes: 1, k: K }).ok, true); assert.deepEqual([w.got[1][0], w.got[1][1].u, w.got[1][1].k], ['pc', U, K]);
  w.moveAsk(w.pc, { id: 2, code }); assert.equal(w.got[2][1].err, 'code');
});
test('手机不同意、过期、乱猜都拿不到', () => {
  const w = world(); let c = w.moveNew(w.ph).code; w.moveAsk(w.pc, { id: 1, code: c }); w.moveYes(w.ph, { rid: w.got[0][1].data.rid, yes: 0 }); assert.equal(w.got[1][1].err, 'no'); assert.ok(!w.got[1][1].k);
  c = w.moveNew(w.ph).code; w.moveAsk(w.pc, { id: 2, code: c }, Date.now() + 700000); assert.equal(w.got.at(-1)[1].err, 'code');
  for (let i = 0; i < 8; i++) w.moveAsk(w.pc, { id: 3, code: 'x' }); assert.equal(w.got.at(-1)[1].err, 'limit');
});
test('电脑换身份：旧的空存档清掉，界面设置留下；没有搬家记录就什么都不动', () => {
  const run = o => { const m = new Map(Object.entries(o)), ls = { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i], get length() { return m.size; } };
    const a = shim.indexOf("  const ls = {"), b = shim.indexOf('  // 身份钥匙'); vm.runInNewContext(shim.slice(a, shim.indexOf('\n', a)) + shim.slice(shim.indexOf('  // 把手机上的小钳接过来'), b), { localStorage: ls, JSON, String, Array, Uint8Array, crypto: crypto.webcrypto }); return m; };
  const old = { 'lite-uid': 'a'.repeat(20), 'clawd-home': '{"coins":1}', 'clawd-lang': '"de"' };
  const m = run({ ...old, 'lite-move': JSON.stringify({ u: 'b'.repeat(20), k: K, n: '舒然' }) }); assert.equal(m.get('lite-uid'), 'b'.repeat(20)); assert.ok(!m.has('clawd-home') && !m.has('lite-move')); assert.equal(m.get('clawd-lang'), '"de"');
  const n = run(old); assert.equal(n.get('lite-uid'), old['lite-uid']); assert.equal(n.get('clawd-home'), old['clawd-home']);
  assert.equal(run({ ...old, 'lite-move': '{"u":"坏","k":"x"}' }).get('clawd-home'), old['clawd-home']);
});
