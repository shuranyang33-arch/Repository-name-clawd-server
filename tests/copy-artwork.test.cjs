const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const page = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const mobile = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
function slice(src, from, to) {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  assert.ok(a >= 0 && b > a, from);
  return src.slice(a, b);
}

/* 江月：能不能复制自己的作品，复制完改成别的（比如家具/配饰）。
   副本进编辑器、保存前改类别、保存成新作品；原作不动，
   也不能按同图同类并回原作，更不能把不能上架/二创限制洗掉。 */
const U = 'R'.repeat(480);
function saveCtx(over = {}) {
  const original = { id: 'orig', n: '414', u: U, k: 'h', z: 'm', sleep: '', mine: true, noList: true };
  const messages = [], inventoried = [];
  const ctx = vm.createContext({
    ITEMS: [original], ARTK: ['f', 'g', 's', 'x', 'h', 'u', 'v', 'b', 'd', 'q'],
    cleanName: x => String(x || '').trim(), T: x => x, L3: zh => zh,
    validSize: z => (['s', 'm', 'l'].includes(z) ? z : 'm'),
    isCustomItem: () => false, UOK: { test: () => true },
    store: { set: () => true }, cloudSave() {},
    wsEditItem: null, wsProp: null, wsNoList: true, wsPack: null, wsFps: 300,
    wsCopySrc: { k: 'h', u: U, fit: { crab: { scale: 1, dx: 0, dy: 0 }, person: { scale: 1, dx: 0, dy: 0 } }, remixOf: 'root1', origN: '原作', origA: '作者' },
    wsName: '414 副本', wsSlot: 'd', wsSize: 'l', wsKeepZ: 'm', wsLoadSize: 'l', wsPal: [], wsLook: {},
    wsSelCommit() {}, wsRecMany() {}, wsU: () => U, wsSleepSet: () => false, wsSleepU: () => '',
    cxFr: u => [u], CXN: { h: '帽子', d: '沙堡家具' },
    longCode: (n, u, k, z) => 'code:' + k + ':' + z,
    cleanItemFit: v => v || null,
    say: t => messages.push(t), wsDraftClear() {},
    addCustomInventory: it => inventoried.push(it), wear() {},
    wsPreviewLook: () => ({}), openWS() {}, showCode() {}, moment() {},
    withT: async p => p, claude: { use: async () => null }, copyText() {},
    ...over
  });
  vm.runInContext(slice(page, 'function addItem(', 'function wear('), ctx);
  vm.runInContext(slice(page, 'async function saveWS(', '/* ---------- 我的表情包'), ctx);
  return { ctx, original, messages, inventoried };
}

test('desktop: copy saved as furniture is a new work, original untouched, restrictions carried', async () => {
  const { ctx, original, inventoried } = saveCtx();
  await ctx.saveWS();
  assert.equal(ctx.ITEMS.length, 2);
  const copy = ctx.ITEMS.find(x => x !== original);
  assert.ok(copy, 'new item created');
  assert.equal(copy.k, 'd'); // 改成家具
  assert.equal(copy.u, U);
  assert.equal(copy.z, 'm'); // 显示缩放保留，不被大画布盖回去
  assert.equal(copy.mine, true);
  assert.equal(copy.noList, true); // 不能上架跟着副本走
  assert.equal(copy.remixOf, 'root1'); // 二创根原作不丢
  assert.equal(copy.origN, '原作');
  assert.equal(copy.fit, undefined); // 换了类别不带饰品适配
  assert.equal(original.k, 'h'); // 原作不动
  assert.equal(original.n, '414');
  assert.equal(ctx.wsEditItem, copy); // 保存后编辑的是副本
  assert.equal(ctx.wsCopySrc, null);
  assert.deepEqual(inventoried, [copy]); // 家具进库存
});

test('desktop: identical copy (same type, same drawing) is refused, not merged into original', async () => {
  const { ctx, original, messages } = saveCtx({ wsSlot: 'h' });
  await ctx.saveWS();
  assert.equal(ctx.ITEMS.length, 1);
  assert.equal(ctx.ITEMS[0], original);
  assert.equal(original.n, '414'); // 没被副本名字覆盖
  assert.match(messages[0], /一模一样/);
});

test('desktop: copy with tweaked drawing in same type still saves as its own work', async () => {
  const U2 = 'G' + 'R'.repeat(479);
  const { ctx, original } = saveCtx({ wsSlot: 'h', wsU: () => U2 });
  await ctx.saveWS();
  assert.equal(ctx.ITEMS.length, 2);
  const copy = ctx.ITEMS.find(x => x !== original);
  assert.equal(copy.k, 'h');
  assert.equal(copy.u, U2);
  assert.ok(copy.fit, 'same slot keeps fit');
});

test('desktop: entry points — duplicate button opens copy, other entries clear it', () => {
  assert.match(page, /⧉ 复制一份/);
  assert.match(page, /dup\.onclick=\(\)=>startCopy\(it\)/);
  assert.match(page, /function startCopy\(it\)\{wsEditItem=null;wsProp=null;wsPack=null;wsNoList=!!it\.noList;/);
  assert.match(page, /wsOutputType=wsType;openWS\(\);\s*\n\s*say\(L3\('这是「'/);
  // 草稿带副本来源，接着画不并回原作
  assert.match(page, /\.\.\.\(wsCopySrc\?\{copy:wsCopySrc\}:\{\}\)/);
  assert.match(page, /wsCopySrc=d\.copy\?\{k:d\.copy\.k,u:d\.copy\.u/);
  // 编辑/新建/二创入口清掉副本标记
  assert.match(page, /ed\.onclick=\(\)=>\{wsEditItem=it;wsProp=null;wsCopySrc=null;/);
  assert.match(page, /function startPropEdit\(x\)\{wsEditItem=null;wsPack=null;wsCopySrc=null;/);
});

test('mobile: duplicate button loads a copy and identical save is refused', () => {
  assert.match(mobile, /L3\('复制一份','Duplicate','Kopie'\)/);
  assert.match(mobile, /crLoadArt\(art\);crCopySrc=\{id:art\.id,k:art\.k,grid:JSON\.stringify\(crGrid\)\}/);
  assert.match(mobile, /if\(crCopySrc&&k===crCopySrc\.k&&JSON\.stringify\(crGrid\)===crCopySrc\.grid/);
  // 手机保存本来就存新件（不覆盖原作）
  assert.match(mobile, /const art=\{id:Date\.now\(\)\.toString\(36\)/);
});
