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
      appendChild(child) { this.children.push(child); return child; }
    };
  }
  const context = {
    LIFE: { on, tr: [], market: { p: { kelp: 10 }, h: {}, pos: {}, at: Date.now() } },
    HM: { coins }, L3: (...args) => args[0], T: x => x, el: element,
    document: { createElement: tag => element(tag) },
    lifeMarketChart: () => element('svg'), lifeRefreshMarketUI() {},
    saveLife() {}, saveHome() {}, homeRefresh() {}, lifeRemember() {}, moment() {},
    hasTr: () => false, say: message => { context.message = message; }
  };
  vm.createContext(context);
  vm.runInContext(market + view, context);
  function stock() {
    const root = element('div');
    context.lifeMarketView(root);
    const card = root.children[0].children.find(child => child.className.startsWith('market-stock'));
    const quantity = card.children.find(child => child.className === 'market-quantity');
    const actions = card.children.find(child => child.className === 'market-actions');
    return { label: quantity.children[0].children[1], range: quantity.children[1], buy: actions.children[0], sell: actions.children[1] };
  }
  return { context, stock };
}

test('slider buys the chosen quantity, including spending the entire balance', () => {
  const { context, stock } = setup(100);
  const ui = stock();
  assert.equal(ui.range.max, 10);
  ui.range.value = '10';
  ui.range.oninput();
  assert.match(ui.label.textContent, /10 股 · 花费 100 🐚 · 最多 10 股/);
  ui.buy.onclick();
  assert.equal(context.HM.coins, 0);
  assert.equal(context.LIFE.market.pos.kelp.n, 10);
  assert.equal(context.LIFE.market.pos.kelp.c, 100);
  assert.match(context.message, /买入了 10 股/);
  const after = stock();
  assert.equal(after.range.value, 0);
  assert.equal(after.buy.disabled, true);
  after.sell.onclick();
  assert.equal(context.HM.coins, 10);
  assert.equal(context.LIFE.market.pos.kelp.n, 9);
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
  const poor = setup(9).stock();
  assert.equal(poor.range.max, 0);
  assert.equal(poor.range.disabled, true);
  assert.equal(poor.buy.disabled, true);
});
