const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
const code = cut('const SNACK=', '/* 特效：买一次永久有') + cut('function feed(k)', 'function feedCustom');
// 注意：SNACK 后面紧跟 DRINKS 段，再往后才是特效

function make(over = {}) {
  const log = [], timers = [];
  const node = () => ({ style: {}, classList: { add() {}, remove() {} }, appendChild() {}, setAttribute() {}, remove() {}, querySelector: () => node() });
  const ctx = vm.createContext({ I18N: { en: {}, de: {} }, T: x => x, L3: z => z, el: node, wrap: node(), pet: {}, PKEY: 'friendly',
    HM: { coins: 100, pocket: 0, ...over.HM }, OUT: false, mode: 'pet', sleeping: false, asking: false, d: null, idle: 0, remDue: null, remQuiet: () => false,
    pocketEnsure() {}, pocketLog: (...a) => log.push(['pocket', ...a]), saveHome() {}, hop() {}, sfx() {}, fxAt() {}, homeRefresh() {}, moment() {},
    love: n => log.push(['love', n]), say: t => log.push(['say', t]), setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; },
    clearTimeout: i => { if (i && timers[i - 1]) timers[i - 1].f = null; }, Date, Math, ...over.ctx });
  vm.runInContext(code, ctx);
  const flush = () => { while (timers.some(t => t.f)) { const t = timers.find(t => t.f), f = t.f; t.f = null; f(); } };
  return { ctx, log, flush, run: s => vm.runInContext(s, ctx) };
}
const noon = new Date(2026, 11, 29, 12).getTime(), min = 60000;

test('六种饮料都有图、有价格，价格和好感比例跟原来一致', () => {
  const { run } = make();
  const s = run('SNACK'), art = run('DRINK_ART');
  assert.deepEqual(Object.keys(art).sort(), Object.keys(s).filter(k => s[k].dr).sort());
  assert.equal(Object.keys(art).length, 6);
  for (const k in art) assert.equal(s[k].p, s[k].a * 3, k);
});
test('买饮料：扣贝壳、算一次投喂、喝完加好感', () => {
  const { ctx, log, flush, run } = make();
  run("feed('matcha')");
  assert.equal(ctx.HM.coins, 85); assert.equal(ctx.HM.fd.n, 1);
  flush(); assert.deepEqual(log.filter(x => x[0] === 'love'), [['love', 5]]);
});
test('连买两杯：两杯的好感都到账', () => {
  const { log, flush, run } = make();
  run("feed('cola');feed('cocoa')"); flush();
  assert.equal(log.filter(x => x[0] === 'love').reduce((a, x) => a + x[1], 0), 5);
});
test('请过它喝，10～20 分钟后一定回请，一天只请一杯', () => {
  const { ctx, run } = make();
  run(`treatOwe(${noon},()=>.5)`); assert.equal(ctx.HM.treatAt, noon + 15 * min);
  assert.equal(run(`treatTick(${noon + 14 * min},()=>0)`), false);
  assert.equal(run(`treatTick(${noon + 15 * min},()=>.99)`), true);
  run('drinkHide()'); run(`treatOwe(${noon + 20 * min})`);
  assert.equal(run(`treatTick(${noon + 60 * min},()=>0)`), false);
});
test('零花钱够就花零花钱，不够就不扣；主人的贝壳都不动', () => {
  const a = make({ HM: { pocket: 50, treatAt: 1 } }); a.run(`treatTick(${noon},()=>0)`);
  assert.equal(a.ctx.HM.pocket, 50 - a.run("SNACK[drinkOn.k].p")); assert.equal(a.ctx.HM.coins, 100);
  const b = make({ HM: { pocket: 2, treatAt: 1 } }); b.run(`treatTick(${noon},()=>0)`);
  assert.equal(b.ctx.HM.pocket, 2); assert.equal(b.ctx.HM.coins, 100); assert.match(b.log.at(-1)[1], /洗盘子/);
});
test('主人点了才加好感，连点只算一次；没人喝它自己喝，不加', () => {
  const a = make({ HM: { treatAt: 1 } }); a.run(`treatTick(${noon},()=>0);treatDrink(true);treatDrink(true)`); a.flush();
  assert.deepEqual(a.log.filter(x => x[0] === 'love'), [['love', 2]]);
  const b = make({ HM: { treatAt: 1 } }); b.run(`treatTick(${noon},()=>0)`); b.flush();
  assert.equal(b.log.filter(x => x[0] === 'love').length, 0); assert.equal(b.run('drinkOn'), null);
});
test('不打扰：夜里、睡觉、离开、勿扰或游戏中、出门、有提醒时都不请', () => {
  const night = new Date(2026, 11, 29, 23, 30).getTime();
  assert.equal(make({ HM: { treatAt: 1 } }).run(`treatTick(${night},()=>0)`), false);
  for (const c of [{ sleeping: true }, { idle: 90000 }, { remQuiet: () => true }, { OUT: true }, { remDue: {} }, { mode: 'chat' }])
    assert.equal(make({ HM: { treatAt: 1 }, ctx: c }).run(`treatTick(${noon},()=>0)`), false);
});
test('桌面版点得到杯子', () => assert.match(src, /const HIT_SEL='[^']*#drink/));
