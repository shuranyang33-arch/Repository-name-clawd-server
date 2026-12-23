const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(html.indexOf('/*FOLD*/'), html.indexOf('/*/FOLD*/')), ctx);
vm.runInContext(html.slice(html.indexOf('/*TIMELINE*/'), html.indexOf('/*/TIMELINE*/')), ctx);
const { foldOpen, foldSaved, timelineItems } = ctx;
const T0 = 1700000000000;

test('fold defaults: pals open, others closed by default; saved state wins', () => {
  for (const k of ['status', 'allow', 'castle', 'day', 'pomo', 'market', 'pers']) assert.equal(foldOpen({}, k), false, k);
  for (const k of ['out', 'bottle', 'fond', 'cardlife', 'other']) assert.equal(foldOpen({}, k), false, k);
  // 贝壳街五块默认全部折叠，只露标题+关键一行
  for (const k of ['mkt-stocks', 'mkt-news', 'mkt-roulette', 'mkt-lotto', 'mkt-scratch'])
    assert.equal(foldOpen({}, k), false, k);
  assert.equal(foldOpen({ 'mkt-stocks': true }, 'mkt-stocks'), true); // 记住展开
  assert.equal(foldOpen({}, 'pals'), true); assert.equal(foldOpen({ pals: false }, 'pals'), false);
  assert.equal(foldOpen({ out: true }, 'out'), true);
  assert.equal(foldOpen({ status: false }, 'status'), false);
  assert.equal(foldOpen(null, 'day'), false);
  assert.equal(foldOpen('junk', 'other'), false);
  assert.deepEqual({ ...foldSaved({ out: true }, 'day', false) }, { out: true, day: false });
  assert.deepEqual({ ...foldSaved(null, 'out', true) }, { out: true });
  assert.match(html, /store\.get\('clawd-fold',\{\}\)/); // persisted, internal key only
});

test('timeline merges allowance ledger with its trade moment, keeping the detailed one', () => {
  const out = timelineItems({
    mom: [{ t: '🍤 用零花钱买了一串小虾 🐚3', at: T0, k: 'trade' }, { t: '👛 收到零花钱 🐚100', at: T0 - 60000, k: 'trade' }],
    pocket: [{ t: '用零花钱买了一串小虾 🐚3', at: T0 - 1000, k: 'out' }, { t: '👛 收到零花钱 🐚100', at: T0 - 61000, k: 'in' }]
  });
  assert.equal(out.length, 2);
  assert.equal(out[0].t, '🍤 用零花钱买了一串小虾 🐚3');
  assert.equal(out[0].trade, true); // still private by default, owner-only timeline
});

test('timeline dedupes report/memory and work moment/memory, keeps distinct events', () => {
  const out = timelineItems({
    mom: [{ t: '🍽️ 在海鲜餐厅洗盘子 +🐚3', at: T0 }, { t: '吃了小鱼干 🐟', at: T0 - 3600000 }],
    reports: [{ t: '今天路过海边，浪花看起来特别温柔。', at: T0 - 7200000 }],
    mem: [
      { t: '打工回来啦！今天在海鲜餐厅洗盘子，赚了 🐚3。跟每个客人都聊了一遍，老板说我话太多 😅', at: T0 + 1000, k: 'work' },
      { t: '今天路过海边，浪花看起来特别温柔。', at: T0 - 7199000, k: 'report' }
    ],
    plaza: [{ t: '在沙滩碰到了阿沙，一起堆了沙堡', at: T0 - 1800000, k: 'pal' }]
  });
  assert.deepEqual([...out.map(x => x.src)], ['mem', 'plaza', 'mom', 'mem']);
  assert.match(out[0].t, /打工回来啦/); // longer, more detailed entry wins
});

test('timeline merges identical repeats into one entry with count', () => {
  const out = timelineItems({
    mom: [{ t: '吃了小鱼干 🐟', at: T0 }, { t: '吃了小鱼干 🐟', at: T0 - 60000 },
      { t: '👛 收到零花钱 🐚100', at: T0 - 120000, k: 'trade' }, { t: '👛 收到零花钱 🐚100', at: T0 - 180000, k: 'trade' }],
    pocket: [{ t: '👛 收到零花钱 🐚100', at: T0 - 121000, k: 'in' }, { t: '👛 收到零花钱 🐚100', at: T0 - 181000, k: 'in' }]
  });
  assert.equal(out.length, 2); // identical snacks merge, identical allowance merges, each with count
  assert.deepEqual([...out.map(x => x.n)], [2, 2]);
});

test('timeline drops junk, sorts newest first, gift-back merges into plaza return', () => {
  const out = timelineItems({
    mom: [null, { t: 42, at: T0 }, { t: '旧动态', at: T0 - 86400000 }],
    pocket: [{ t: '🎁 带回收获给主人 🐚2', at: T0, k: 'gift' }],
    plaza: [{ t: '赶海回来啦！+3 🐚（一共 10）\n🎁 还给你带回了 🐚2，放进你的贝壳里啦！', at: T0 + 1000, k: 'beach' }],
    reports: 'junk', mem: [{ t: '没有时间', at: 'bad' }]
  });
  assert.equal(out.length, 2);
  assert.equal(out[0].src, 'plaza');
  assert.equal(out[1].t, '旧动态');
  assert.equal(timelineItems(null).length, 0);
});

test('plaza castle page is direct blocks, no emoji-title splitting, gift is one entry', () => {
  assert.doesNotMatch(html, /buildHomeLegacy|shopKey/);
  for (const k of ['status', 'allow', 'castle', 'out', 'bottle', 'day', 'fond', 'pals', 'cardlife', 'other'])
    assert.match(html, new RegExp("foldBlock\\('" + k + "'"), k);
  assert.doesNotMatch(html, /T\('🐚 送贝壳给朋友'\)|T\('🪑 送家具给朋友'\)/);
  assert.equal((html.match(/ga\.onclick=\(\)=>giftMenu\(\)/g) || []).length, 1);
  for (const v of ["value:'c'", "value:'e'", "value:'f'", "value:'s'"]) assert.ok(html.includes(v), v);
  const castleBlk = html.slice(html.indexOf('function buildCastleBlk'), html.indexOf('function buildOutBlk'));
  assert.match(castleBlk, /装扮收集/); // collection wall lives in the castle block now
  const shopCat = html.slice(html.indexOf('function buildShopCat'), html.indexOf('let HMVIEW='));
  assert.doesNotMatch(shopCat, /装扮收集/);
  const home = html.slice(html.indexOf('function buildHome(){'), html.indexOf('/* ---------- 手机网页版'));
  assert.doesNotMatch(home, /buildProf|buildLife/); // card & life moved to the friends page
  assert.match(html, /HM\.pocketLog\.slice\(0,1\)/); // allowance block: balance + latest entry only
});

test('one tab layer: no disabled group tab, lobby kept; redeem code only in shop', () => {
  assert.doesNotMatch(html, /id="tSolo"|id="tGroup"|id="csw"|>群聊</);
  assert.match(html, /<div class="tabs"><button type="button" id="cSolo"/);
  assert.match(html, /id="cGroup">👥 大厅</);
  assert.equal((html.match(/buildSpecial\(redeem,'code'\)/g) || []).length, 1);
  assert.equal((html.match(/T\('输入兑换码'\)/g) || []).length, 1);
  assert.doesNotMatch(html, /T\('换装 \/ 兑换码/); // i18n dictionary keys may remain
});

test('no new visible Clawd name (only the two pre-existing internal references)', () => {
  assert.equal((html.match(/Clawd/g) || []).length, 2);
});
