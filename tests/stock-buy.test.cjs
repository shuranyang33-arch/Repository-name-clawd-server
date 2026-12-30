const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const market = html.slice(html.indexOf('const LIFE_STOCKS='), html.indexOf('function lifeMarketSetEnabled'));
const view = html.slice(html.indexOf('const lifeMarketAmounts='), html.indexOf('function lifeRefreshMarketUI'));

function setup(coins, on = true) {
  function element(tag, className = '', text = '') {
    return {
      tag, className, textContent: text, children: [],
      append(...children) { this.children.push(...children); },
      appendChild(child) { this.children.push(child); return child; }, addEventListener() {}, dataset: {}
    };
  }
  const context = {
    LIFE: { on, tr: [], market: { p: { kelp: 10 }, h: {}, pos: {}, at: Date.now(), s: Math.floor(Date.now() / 120000) } },
    HM: { coins }, L3: (...args) => args[0], T: x => x, el: element,
    document: { createElement: tag => element(tag) },
    lifeMarketChart: () => element('svg'), lifeRefreshMarketUI() {},
    saveLife() {}, saveHome() {}, homeRefresh() {}, lifeRemember() {}, moment() {},
    hasTr: () => false, store: { get: (k, d) => d, set() {} }, say: message => { context.message = message; }
  };
  vm.createContext(context);
  vm.runInContext(market + view, context);
  function stock() {
    const root = element('div');
    context.lifeMarketView(root);
    const find=(n,c)=>{if((n.className||'').startsWith(c))return n;for(const k of n.children||[]){const r=find(k,c);if(r)return r}}; const findCard=n=>{if(n.tag==='section'&&(n.className||'').startsWith('market-stock ')&&n.children[0].children[0].textContent==='KELP')return n;for(const k of n.children||[]){const r=findCard(k);if(r)return r}}; const card = findCard(root);
    const quantity = find(card, 'market-quantity');
    const actions = find(card, 'market-actions');
    const [l, c] = quantity.children[0].children; return { label: { get textContent() { return [l, c, quantity.children[2]].map(x => x.textContent).join(' | '); } }, range: quantity.children[1], buy: actions.children[0], sell: actions.children[1], allIn: actions.children[2], sellAll: actions.children[3] };
  }
  return { context, stock };
}

test('slider buys the chosen quantity, including spending the entire balance', () => {
  const { context, stock } = setup(100);
  const ui = stock();
  assert.equal(ui.range.max, 10);
  ui.range.value = '10';
  ui.range.oninput();
  assert.match(ui.label.textContent, /交易 10 股 \| 买要 100 · 卖得 100 🐚 \| 手续费 0 · 可买 10 股$/);
  ui.buy.onclick();
  assert.equal(context.HM.coins, 0);
  assert.equal(context.LIFE.market.pos.kelp.n, 10);
  assert.equal(context.LIFE.market.pos.kelp.c, 100);
  assert.match(context.message, /买入了 10 股/);
  const after = stock();
  assert.equal(after.range.value, 1);
  assert.equal(after.range.max, 10);
  assert.equal(after.buy.disabled, true);
  assert.equal(after.sell.disabled, false);
  after.sell.onclick();
  assert.equal(context.HM.coins, 10);
  assert.equal(context.LIFE.market.pos.kelp.n, 9);
});

test('one slider sells part or all of a holding and updates its cost', () => {
  const { context, stock } = setup(0);
  context.LIFE.market.pos.kelp = { n: 10, c: 75 };
  let ui = stock();
  ui.range.value = '4';
  ui.range.oninput();
  assert.match(ui.label.textContent, /交易 4 股 \| 买要 40 · 卖得 40 🐚 \| 手续费 0 · 可买 0 股 · 可卖 10 股$/);
  assert.equal(ui.buy.disabled, true);
  assert.equal(ui.sell.disabled, false);
  ui.sell.onclick();
  assert.equal(context.HM.coins, 40);
  assert.equal(context.LIFE.market.pos.kelp.n, 6);
  assert.equal(context.LIFE.market.pos.kelp.c, 45);
  assert.match(context.message, /卖出了 4 股/);
  ui = stock();
  ui.range.value = '6';
  ui.range.oninput();
  assert.equal(ui.buy.disabled, true);
  ui.sell.onclick();
  assert.equal(context.HM.coins, 100);
  assert.equal(context.LIFE.market.pos.kelp.n, 0);
  assert.equal(context.LIFE.market.pos.kelp.c, 0);
});

test('sale selections clamp on refresh and stale or invalid sales are rejected', () => {
  const { context, stock } = setup(0);
  context.LIFE.market.pos.kelp = { n: 5, c: 40 };
  const ui = stock();
  ui.range.value = '5';
  ui.range.oninput();
  context.LIFE.market.pos.kelp.n = 3;
  assert.equal(stock().range.value, 3);
  ui.sell.onclick();
  assert.equal(context.HM.coins, 0);
  assert.equal(context.LIFE.market.pos.kelp.n, 3);
  assert.match(context.message, /卖出数量无效/);
  context.lifeMarketTrade('kelp', 'sell', 0);
  assert.equal(context.LIFE.market.pos.kelp.n, 3);
});

test('selection survives a refresh, clamps to the new maximum, and stale purchases are rejected', () => {
  const { context, stock } = setup(105);
  let ui = stock();
  ui.range.value = '7';
  ui.range.oninput();
  assert.equal(stock().range.value, 7);
  context.LIFE.market.p.kelp = 20;
  assert.equal(stock().range.value, 5);
  context.HM.coins = 0;
  ui.buy.onclick();
  assert.equal(context.LIFE.market.pos.kelp.n, 0);
  assert.match(context.message, /贝壳不够/);
});

test('paused trading and balances below the price cannot buy', () => {
  const paused = setup(100, false).stock();
  assert.equal(paused.range.disabled, true);
  assert.equal(paused.buy.disabled, true);
  assert.equal(paused.sell.disabled, true);
  const poor = setup(9).stock();
  assert.equal(poor.range.max, 0);
  assert.equal(poor.range.disabled, true);
  assert.equal(poor.buy.disabled, true);
});

test('sell-all button sells the whole holding in one click, and is disabled with nothing to sell', () => {
  const { context, stock } = setup(0);
  let ui = stock();
  assert.equal(ui.sellAll.disabled, true);
  context.LIFE.market.pos.kelp = { n: 7, c: 60 };
  ui = stock();
  assert.equal(ui.sellAll.disabled, false);
  assert.match(ui.sellAll.textContent, /^全部卖出$/);
  ui.sellAll.onclick();
  assert.equal(context.HM.coins, 70);
  assert.equal(context.LIFE.market.pos.kelp.n, 0);
  assert.equal(context.LIFE.market.pos.kelp.c, 0);
  assert.match(context.message, /卖出了 7 股/);
});

test('sell-all uses the holding at click time and is disabled while life is paused', () => {
  const { context, stock } = setup(0);
  context.LIFE.market.pos.kelp = { n: 5, c: 40 };
  const ui = stock();
  context.LIFE.market.pos.kelp.n = 3;
  ui.sellAll.onclick();
  assert.equal(context.LIFE.market.pos.kelp.n, 0);
  assert.equal(context.HM.coins, 30);
  const paused = setup(0, false);
  paused.context.LIFE.market.pos.kelp = { n: 5, c: 40 };
  assert.equal(paused.stock().sellAll.disabled, true);
});

test('all-in button buys as many shares as the balance allows, in one click', () => {
  const { context, stock } = setup(105);
  let ui = stock();
  assert.equal(ui.allIn.disabled, false);
  assert.match(ui.allIn.textContent, /^梭哈$/);
  ui.allIn.onclick();
  assert.equal(context.LIFE.market.pos.kelp.n, 10);
  assert.equal(context.HM.coins, 5);
  assert.match(context.message, /买入了 10 股/);
  ui = stock();
  assert.equal(ui.allIn.disabled, true);
});

test('all-in is disabled when the balance cannot afford one share or life is paused, and uses the balance at click time', () => {
  const poor = setup(9);
  assert.equal(poor.stock().allIn.disabled, true);
  const paused = setup(100, false);
  assert.equal(paused.stock().allIn.disabled, true);
  const { context, stock } = setup(50);
  const ui = stock();
  context.HM.coins = 30;
  ui.allIn.onclick();
  assert.equal(context.LIFE.market.pos.kelp.n, 3);
  assert.equal(context.HM.coins, 0);
});

test('selling writes the realized profit or loss into the moment feed', () => {
  const { context } = setup(100);
  const moments = [];
  context.moment = t => moments.push(t);
  context.lifeMarketTrade('kelp', 'buy', 10);              // cost 100
  context.LIFE.market.p.kelp = 15;
  context.lifeMarketTrade('kelp', 'sell', 4);               // (15-10)*4 = +20
  assert.match(moments.at(-1), /卖出了 4 股.*赚了 20 🐚/);
  context.LIFE.market.p.kelp = 8;
  context.lifeMarketTrade('kelp', 'sell', 2);               // (8-10)*2 = -4
  assert.match(moments.at(-1), /卖出了 2 股.*亏了 4 🐚/);
  context.LIFE.market.p.kelp = 10;
  context.lifeMarketTrade('kelp', 'sell', 1);               // break-even
  assert.match(moments.at(-1), /不赚不亏/);
  assert.doesNotMatch(moments[0], /赚了|亏了/);             // buying has no realized P/L
});

test('trade moments are tagged so they can be hidden from friends', () => {
  const { context } = setup(100);
  const calls = [];
  context.moment = (t, k) => calls.push([t, k]);
  context.lifeMarketTrade('kelp', 'buy', 2);
  context.lifeMarketTrade('kelp', 'sell', 1);
  assert.deepEqual(calls.map(c => c[1]), ['trade', 'trade']);
});

test('friends only see the latest moment that is not a hidden trade', () => {
  const pick = (mom, pub) => (mom.find(m => pub || m.k !== 'trade')?.t) || '';
  const mom = [{ t: '卖出了，赚了 20', k: 'trade' }, { t: '今天被摸了 3 次' }];
  assert.equal(pick(mom, false), '今天被摸了 3 次');
  assert.equal(pick(mom, true), '卖出了，赚了 20');
  assert.equal(pick([{ t: 'x', k: 'trade' }], false), '');
});

test('fee counted: balance exactly covering price+fee can buy, one shell less cannot', () => {
  // 股价10，买100股=1000，手续费 floor(1000*0.003)=3，刚好1003能买100股
  const exact = setup(1003); const ui = exact.stock();
  assert.equal(ui.range.max, 100);
  ui.range.value = '100'; ui.range.oninput();
  assert.match(ui.label.textContent, /买要 1,003 · 卖得 997 🐚 \| 手续费 3 · 可买 100 股/);
  assert.equal(ui.buy.disabled, false);
  ui.buy.onclick();
  assert.equal(exact.context.HM.coins, 0);
  assert.equal(exact.context.LIFE.market.pos.kelp.n, 100);
  // 1002只够99股（990+2），不能显示可买100
  const short = setup(1002);
  assert.equal(short.stock().range.max, 99);
});
