const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(html.indexOf('/*NONCRAB*/'), html.indexOf('/*/NONCRAB*/')), ctx);
const { pickLine } = ctx;

test('pickLine: crab look keeps crab line, custom look gets neutral line', () => {
  assert.equal(pickLine(false, '巡逻中 🦀', '巡逻中 ✨'), '巡逻中 🦀');
  assert.equal(pickLine(true, '巡逻中 🦀', '巡逻中 ✨'), '巡逻中 ✨');
  assert.equal(pickLine(true, '只有螃蟹版', undefined), '只有螃蟹版'); // no alt -> unchanged
  assert.match(html, /const SL=\(crab,alt\)=>pickLine\(isNonCrab\(\),crab,alt\)/);
  assert.match(html, /const isNonCrab=\(\)=>!!LOOK\.cx\?\.b/);
});

test('every neutral alternative is free of crab-specific words (zh/en/de)', () => {
  const alts = [...html.matchAll(/SL\(.*?L3\((?:'[^']*'|"[^"]*"),(?:'[^']*'|"[^"]*"),(?:'[^']*'|"[^"]*")\)\)/gs)]
    .map(m => m[0].slice(m[0].lastIndexOf('L3(')));
  assert.ok(alts.length >= 20, 'expected many SL branches, got ' + alts.length);
  const bad = /钳子|蟹|横着|壳里|🦀|crab|claw|pinch|sideways|Krabbe|Schere|seitwärts|gezwickt|shell,|Schale/i;
  for (const a of alts) assert.doesNotMatch(a, bad, a);
});

test('known crab lines are branched, not bare (own lines only; residents keep theirs)', () => {
  for (const bare of [
    "say([T('溜达溜达～'),T('出去走走'),T('巡逻中 🦀')",
    "T('这套怎么样 🦀')][Math.random()",
    "say(petName(p)+T(' 也来啦，一起赶海 🦀🦀')",
    "return L3('💔 躲在壳里吃零食'",
    "say(pickOne([L3('（躲在壳里啃海苔）'",
    "{label:T('让螃蟹去广场交朋友 🏖️')",
    "{label:T('螃蟹大小')"
  ]) assert.ok(!html.includes(bare), bare);
  // plaza activities: neutral sparse table, index-stable
  assert.match(html, /acNC:\{1:'比赛跑步，差一点点就赢了',2:'一起躲浪花，被浇成了落汤鸡'\}/);
  assert.match(html, /const pzAc=\(z,ai\)=>\(isNonCrab\(\)&&z\.acNC&&z\.acNC\[ai\]\)\|\|z\.ac\[ai\]/);
  assert.ok(!/z\.ac\[o?\.?ai\]/.test(html.replace(/pzAc\(z,o?\.?ai\)/g, '').replace('||z.ac[ai]; /* 自绘小人', '')));
  // status translation table: new neutral status appended, old entries kept for old friends
  assert.match(html, /'💔 躲在壳里吃零食','😤 在生闷气','💔 躲起来吃零食',/);
  assert.match(html, /'💔 hiding in its shell, snacking','😤 sulking','💔 hiding away, snacking',/);
  assert.match(html, /'💔 versteckt sich in der Schale','😤 schmollt','💔 versteckt sich und nascht',/);
  // tab icon follows look and refreshes on wear/unwear
  assert.match(html, /\$\('cSolo'\)\.textContent=\(\(typeof isNonCrab==='function'&&isNonCrab\(\)\)\?'✨ ':'🦀 '\)\+PNAME/);
  assert.ok((html.match(/showAff\(\);showName\(\);draw\(\)/g) || []).length >= 2); // wear + unwear refresh tab icon
});
