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
  const ctx = vm.createContext({ I18N: { en: {}, de: {} }, T: x => x, L3: z => z, el: node, wrap: node(), pet: { offsetLeft: 100, offsetWidth: 76, offsetTop: 50, offsetHeight: 52 }, walking: false, bub: { classList: { contains: () => false } }, fx: (c, e, x) => log.push(['fx', e, x]), PKEY: 'friendly',
    HM: { coins: 100, pocket: 0, ...over.HM }, OUT: false, mode: 'pet', sleeping: false, asking: false, d: null, idle: 0, remDue: null, remQuiet: () => false,
    pocketEnsure() {}, cleanName: v => String(v || ''), pocketLog: (...a) => log.push(['pocket', ...a]), saveHome() {}, hop() {}, sfx() {}, fxAt() {}, homeRefresh() {}, moment() {},
    tall() {}, love: n => log.push(['love', n]), say: t => log.push(['say', t]), setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; },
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
test('主人自己喝：点一下接过来，再点三下喝完才加好感，多点不多加；没人喝它自己喝，不加', () => {
  const loves = a => a.log.filter(x => x[0] === 'love');
  const a = make({ HM: { treatAt: 1 } }); a.run(`treatTick(${noon},()=>0);treatSip()`);
  assert.equal(a.run('drinkOn.held'), true); a.run('treatSip();treatSip()'); assert.equal(a.run('drinkOn.sip'), false);
  a.run('treatSip();treatSip();treatSip()'); a.flush();
  assert.deepEqual(loves(a), [['love', 2]]); assert.equal(a.run('drinkOn'), null);
  const b = make({ HM: { treatAt: 1 } }); b.run(`treatTick(${noon},()=>0)`); b.flush();
  assert.equal(loves(b).length, 0); assert.equal(b.run('drinkOn'), null); assert.match(b.log.at(-1)[1], /我自己喝了/);
  const c = make({ HM: { treatAt: 1 } }); c.run(`treatTick(${noon},()=>0);treatSip();treatSip()`); c.flush();
  assert.equal(loves(c).length, 0); assert.match(c.log.at(-1)[1], /剩下的/);
});
test('不打扰：夜里、睡觉、离开、勿扰或游戏中、出门、有提醒时都不请', () => {
  const night = new Date(2026, 11, 29, 23, 30).getTime();
  assert.equal(make({ HM: { treatAt: 1 } }).run(`treatTick(${night},()=>0)`), false);
  for (const c of [{ sleeping: true }, { idle: 90000 }, { remQuiet: () => true }, { OUT: true }, { remDue: {} }, { mode: 'chat' }])
    assert.equal(make({ HM: { treatAt: 1 }, ctx: c }).run(`treatTick(${noon},()=>0)`), false);
});
test('桌面版点得到杯子', () => assert.match(src, /const HIT_SEL='[^']*#drink/));
test('喝完后的话：六种都有三语，10 分钟后停；飘的东西从杯子出来，不贴角色', () => {
  const { ctx, run } = make();
  assert.equal(run('Object.keys(DRINK_FX).sort().join()'), run('Object.keys(DRINK_ART).sort().join()'));
  assert.ok(run('Object.values(DRINK_FX).every(d=>d[1].length===3&&d[1].every(l=>l.length===3))'));
  run(`drinkFxOn('cola',${noon})`);
  assert.equal(run(`drinkFxTick(${noon + 2 * min},()=>.1)`), false);
  assert.equal(run(`drinkFxTick(${noon + 3 * min},()=>.1)`), true);
  assert.equal(run(`drinkFxTick(${noon + 4 * min},()=>.1)`), false);
  assert.equal(run(`drinkFxTick(${noon + 10 * min},()=>.1)`), false);
  ctx.HM.dfx = '乱写的'; assert.equal(run(`drinkFxTick(${noon + 5 * min},()=>.1)`), false);
  assert.doesNotMatch(src.slice(src.indexOf('/*DRINKS*/'), src.indexOf('/*/DRINKS*/')), /pet\.offset/);
});
test('零食铺：出门时说明原因、能叫回来；回来后自动恢复，喂不了的按钮也能点', () => {
  assert.match(src, /function homeRefresh\(\)\{[^\n]*foodSync&&foodSync\(\)/);
  const food = cut('function buildFood(box)', 'function buildShopCat(');
  assert.match(food, /plazaBack\(true\)/); assert.doesNotMatch(food, /homeCard\([^\n]*fed<6/);
  assert.doesNotMatch(src, /\.chat #drink\{display:none/);
});
test('朋友请的饮料：端给主人喝，喝完少一杯、加好感；没空喝就先收着，不会被小钳喝掉', () => {
  const a = make({ HM: { drk: { tea: 2 }, drkBy: { tea: '小林' }, treatD: new Date(noon).toDateString() } });
  assert.equal(a.run(`treatTick(${noon},()=>.99)`), true); assert.match(a.log.at(-1)[1], /小林请你喝珍珠奶茶/);
  a.run('treatSip();treatSip();treatSip();treatSip()'); a.flush();
  assert.equal(a.ctx.HM.drk.tea, 1); assert.deepEqual(a.log.filter(x => x[0] === 'love'), [['love', 2]]);
  const b = make({ HM: { drk: { tea: 1 }, treatD: new Date(noon).toDateString() } });
  b.run(`treatTick(${noon},()=>.99)`); b.flush();
  assert.equal(b.ctx.HM.drk.tea, 1); assert.equal(b.run('drinkOn'), null); assert.equal(b.log.filter(x => x[0] === 'love').length, 0);
});
test('服务器：旧版客户端先不给饮料，也不会堵住后面的礼物', () => {
  const srv = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  const line = srv.split('\n').find(l => l.startsWith('const canReceiveGift'));
  const can = vm.runInNewContext(line + ';canReceiveGift', { needsCustomCanvas: () => false });
  const drink = { o: { fi: 'drk_tea', c: 1 } }, chair = { o: { fi: 'chair', c: 1 } };
  assert.ok(!can(drink, { o: 1, canvas2: 1 })); assert.ok(can(drink, { o: 1, canvas2: 1, drk: 1 }));
  assert.ok(can(chair, { o: 1, canvas2: 1 })); assert.ok(can({ c: 5 }, {}));
});
