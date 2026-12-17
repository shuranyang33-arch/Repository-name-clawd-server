const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const core = html.slice(html.indexOf('/*ALLOWANCE*/'), html.indexOf('/*/ALLOWANCE*/'));

function setup(coins) {
  const context = {
    HM: { coins },
    L3: (...args) => args[0],
    saveHome() { context.saved = (context.saved || 0) + 1; },
    moment(t, k) { (context.moments ||= []).push([t, k]); }
  };
  vm.createContext(context);
  vm.runInContext(core, context);
  return context;
}
// deterministic rand sequence
const seq = (...vals) => { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };

test('giving allowance deducts owner shells into the pouch and logs it', () => {
  const c = setup(700000);
  assert.equal(c.giveAllowance(100000, 1000, () => 0), true);
  assert.equal(c.HM.coins, 600000);
  assert.equal(c.HM.pocket, 100000);
  assert.equal(c.HM.pocketLog[0].k, 'in');
  assert.equal(c.HM.pocketLog[0].a, 100000);
  assert.ok(c.HM.pocketNext > 1000); // first spend scheduled soon, not instantly
  assert.ok(c.saved >= 1);
});

test('giving more than the balance, or invalid amounts, changes nothing', () => {
  const c = setup(50);
  for (const n of [51, 0, -10, 1.5, NaN]) assert.equal(c.giveAllowance(n, 1000, () => 0), false);
  assert.equal(c.HM.coins, 50);
  assert.equal(c.HM.pocket || 0, 0);
});

test('spending waits for its time, then deducts the pouch and tells a story', () => {
  const c = setup(0);
  c.HM.pocket = 100; c.HM.pocketNext = 5000;
  assert.equal(c.allowanceSpend(4000, () => 0), ''); // not yet
  assert.equal(c.HM.pocket, 100);
  const line = c.allowanceSpend(5000, seq(0, 0, 0, 0)); // pass chance, pick first item, min price
  assert.match(line, /我用零花钱/);
  assert.match(line, /花了 🐚3/);
  assert.equal(c.HM.pocket, 97);
  assert.equal(c.HM.pocketLog[0].k, 'out');
  assert.equal(c.HM.pocketLog[0].a, 3);
  assert.ok(c.HM.pocketNext >= 5000 + 2 * 3600000); // restrained: hours until next spend
  assert.equal(c.moments.at(-1)[1], 'trade'); // hidden from friends like other money moments
});

test('sometimes it resists spending and tries again later', () => {
  const c = setup(0);
  c.HM.pocket = 100; c.HM.pocketNext = 0;
  assert.equal(c.allowanceSpend(10000, seq(0.9, 0)), '');
  assert.equal(c.HM.pocket, 100);
  assert.ok(c.HM.pocketNext > 10000);
});

test('a rich pouch can make big-ticket spends, never more than it holds', () => {
  const c = setup(0);
  c.HM.pocket = 700000; c.HM.pocketNext = 0;
  const line = c.allowanceSpend(10000, seq(0, 0.99, 0.99, 0));
  const spent = 700000 - c.HM.pocket;
  assert.ok(spent >= 30000, 'expected a big spend, got ' + spent);
  assert.ok(spent <= 700000);
  assert.match(line, /还剩 🐚/);
});

test('spending never exceeds the pouch even for small balances', () => {
  for (const pocket of [3, 5, 10, 49, 100, 999]) {
    const c = setup(0);
    c.HM.pocket = pocket; c.HM.pocketNext = 0;
    c.allowanceSpend(10000, seq(0, 0.99, 0.99, 0));
    assert.ok(c.HM.pocket >= 0, 'pocket went negative at ' + pocket);
  }
});

test('bringing back a gift adds a little to the owner, capped per day', () => {
  const c = setup(10);
  const now = Date.now();
  const line = c.allowanceGift('work', now, seq(0, 0.99)); // chance pass, amount 4
  assert.match(line, /带回了 🐚4/);
  assert.equal(c.HM.coins, 14);
  assert.equal(c.HM.pocketLog[0].k, 'gift');
  // chance fails -> nothing
  assert.equal(c.allowanceGift('beach', now, seq(0.9)), '');
  assert.equal(c.HM.coins, 14);
  // daily cap: 3 total
  c.allowanceGift('beach', now, seq(0, 0));
  c.allowanceGift('beach', now, seq(0, 0));
  assert.equal(c.allowanceGift('beach', now, seq(0, 0)), '');
  // next day works again
  assert.notEqual(c.allowanceGift('beach', now + 86400000, seq(0, 0)), '');
});

test('ledger keeps only the latest 30 entries and corrupt data is sanitized', () => {
  const c = setup(100000);
  for (let i = 0; i < 40; i++) c.giveAllowance(10, 1000 + i, () => 0);
  assert.equal(c.HM.pocketLog.length, 30);
  c.HM.pocket = 'lots'; c.HM.pocketLog = [{ k: 'hack', a: 5, at: 1 }, null, { k: 'in', a: -3, at: 1 }];
  c.pocketEnsure();
  assert.equal(c.HM.pocket, 0);
  assert.equal(c.HM.pocketLog.length, 0);
});

test('allowance UI is wired into the home view and amounts include a big tier', () => {
  assert.match(html, /buildAllowance\(box\)/);
  assert.match(html, /ALLOW_AMOUNTS=\[10,50,200,1000,10000,100000\]/);
});
