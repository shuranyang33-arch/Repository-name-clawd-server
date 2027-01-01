// 手机「创作」里能改自己以前的作品（2027-01-01 舒然）
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const m = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
const cut = (a, b) => { const i = m.indexOf(a), j = m.indexOf(b, i); assert.ok(i > 0 && j > i, a); return m.slice(i, j); };
function make(look) {
  const ctx = vm.createContext({ MOBILE_ARTS: [{ id: 'a', n: '帽', k: 'h', z: 'm', u: 'OLD' }, { id: 'z', n: '别的', k: 's', z: 'm', u: 'Z' }], MSHOP: [], crEdit: 'a', crSize: 'm', mbSt: { a: 1 }, out: [], put: null,
    CXK: ['f', 'g', 's', 'x', 'h', 'u', 'v', 'b'], myLook: () => look, $: () => ({ value: '新帽' }), clean: x => x, validSize: z => z, ls: { set: () => true }, uhOf: x => x.u, L3: a => a, T: a => a,
    mbDirty() {}, crMarkNow() {}, crEdUi() {}, crRenderArts() {}, toast: t => ctx.out.push(t), crPutLook: l => { ctx.put = l; } });
  vm.runInContext(cut('function crSwapWorn(', 'function crPutLook(') + cut('function crSaveEdit(', 'function crRenderTypes('), ctx); return ctx;
}
test('改作品：还是原来那件，不多出一份，位置不变', () => {
  const c = make({ cx: {} }); assert.equal(c.crSaveEdit('NEW', 'h'), true);
  assert.equal(JSON.stringify(c.MOBILE_ARTS.map(a => [a.id, a.n, a.u])), '[["a","新帽","NEW"],["z","别的","Z"]]'); assert.equal(c.put, null, '没穿的不会自己穿上'); assert.equal('a' in c.mbSt, false, '重新标成要同步');
});
test('正穿着的改完，身上一起换，别的装扮不动', () => {
  const c = make({ cx: { h: 'OLD', s: 'Z' }, cxZ: {} }); c.crSaveEdit('NEW', 'h'); assert.equal(c.put.cx.h, 'NEW'); assert.equal(c.put.cx.s, 'Z');
});
test('表情包和装扮不能互相改；上架过的提醒商店里还是旧的', () => {
  const c = make({ cx: {} }); c.crSaveEdit('NEW', 'e'); assert.equal(c.MOBILE_ARTS[0].u, 'OLD');
  c.MSHOP.push({ m: true, k: 'h', u: 'OLD' }); c.crSaveEdit('NEW', 'h'); assert.match(c.out.at(-1), /商店里那件还是旧样子/);
});
test('没保存就去改别的会先问；复制、二创进来不会盖掉原作', () => {
  assert.match(m, /const ed=\(\)=>\{close\(\);crLeave\(\(\)=>crStartEdit\(id\)\)\}/); assert.match(m, /function crLoadArt\(art\)\{crCopySrc=null;crRemix=null;crEdit='';/);
});
