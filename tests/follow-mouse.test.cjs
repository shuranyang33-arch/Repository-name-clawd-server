const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const s = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const { flwStep, flwBack } = new Function(s.slice(s.indexOf('/*FOLLOW-PURE*/'), s.indexOf('/*/FOLLOW-PURE*/')) + ';return{flwStep,flwBack}')();
test('跟着鼠标跑：越远越快，停在旁边，不踩到鼠标上', () => {
  let x = 0, y = 0, v = 0, t = 0, top = 0; const c = { x: 900, y: 300 }, near = 80;
  for (; t < 10; t += 1 / 60) { const q = flwStep(c.x - x, c.y - y, near, v, 1 / 60); if (q.done) break; x += q.x; y += q.y; v = q.v; top = Math.max(top, v); assert.ok(Math.hypot(c.x - x, c.y - y) >= near - 1e-6); }
  assert.ok(t < 5, '几秒内追到'); assert.ok(Math.hypot(c.x - x, c.y - y) <= near + 5); assert.ok(top > 400 && top <= 760);
  assert.equal(flwStep(0, 0, near, 0, .016).done, true);
});
test('朋友沿着走过的路排成一串；路还不够长就先等着', () => {
  const tr = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
  assert.deepEqual(flwBack(tr, 50), { x: 100, y: 50 }); assert.deepEqual(flwBack(tr, 150), { x: 50, y: 0 }); assert.equal(flwBack(tr, 500), null); assert.equal(flwBack([{ x: 1, y: 1 }], 5), null);
});
test('默认关着；开了就不自己乱逛；打游戏看视频时不跟；停下时朋友回到自己的位置', () => {
  assert.match(s, /FOLLOW=!!store\.get\('clawd-follow',false\)/); assert.match(s, /walkOn&&!FOLLOW&&/); assert.match(s, /screenLast==='game'\|\|screenLast==='media'/);
  assert.match(s, /flwOn\)followEnd\(\);walking=false/); assert.match(s, /🐾 跟着鼠标跑','🐾 Follow the mouse','🐾 Der Maus folgen'\),type:'checkbox/); assert.match(s, /k:'follow'/); assert.match(s, /frFly\.size\|\|FOLLOW&&mode==='pet'\)return;/); assert.match(s, /flwSize=\(\)=>Math\.max\(36,Math\.round\(PWW\*\.62\)\)/); assert.match(s, /PW=on\?Math\.min\(flwSize\(\),maxPW\(0\)\):PWW/);
});

test('开着跟随：赶海照去、人还跟着鼠标，不弹窗打断；朋友去赶海、睡着、半路才来，也都顺着跟', () => {
  const ok = s.slice(s.indexOf('flwIdleOK=()=>'), s.indexOf('\n', s.indexOf('flwIdleOK=()=>'))); assert.ok(!ok.includes('!OUT'));
  assert.match(s, /!sleeping&&!flwing\(\)\)\{const v=await choose/); assert.match(s, /!trip\.beachSeen&&!flwing\(\)\)beachSceneOpen/); assert.match(s, /html\.flw #pet\.out svg\{opacity:1/);
  const f = s.slice(s.indexOf('function followFriends('), s.indexOf('function followEnd('));
  assert.ok(!f.includes("contains('out')")); assert.match(f, /if\(!st\.fw\)\{/); assert.match(s, /html\.flw \.fr\.out svg,/);
});
test('跟着跑时朋友状态一变被重建：从原地接着跑，不闪跳', () => {
  assert.match(s, /on=el\.style\.transform\?1:0/); assert.match(s, /if\(st\.fw&&\(st\.ox\|\|st\.oy\)\)el\.style\.transform='translate\('/);
});

test('跟随不歇脚：跑久了只冒一句话，不停下', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2/index.html'), 'utf8');
  const i = s.indexOf('if(flwRun>12)'), b = s.slice(i, s.indexOf('function followFriends', i));
  assert.ok(i > 0); assert.ok(!b.includes('stopWalk')); assert.ok(!b.includes('return false')); assert.ok(!s.includes('Date.now()<flwRest'));
});

test('新装的默认跟随，教程第一页能选；老用户没选过的不改', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2/index.html'), 'utf8');
  assert.match(s, /desktop\.window\.virtual&&store\.get\('clawd-follow',null\)===null&&!store\.get\('clawd-tour',0\)\)\{FOLLOW=true/);
  assert.match(s, /store\.get\('clawd-follow',false\)/); assert.match(s, /if\(s\.pick\)b\.appendChild\(tourPick\(\)\)/);
});

test('小人偶火车：先上自己画的，没画过也能凑 6 只；最多 20 只，不挡鼠标，默认关', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2/index.html'), 'utf8');
  assert.match(s, /store\.get\('clawd-parade',false\)/); assert.match(s, /#parade\{position:fixed;inset:0;pointer-events:none/); assert.match(s, /followFriends\(dt\);paradeStep\(dt\)/);
  const i = s.indexOf('const PR_MIN='), src = s.slice(i, s.indexOf('function paradeDoll', i));
  const run = items => new Function('ITEMS', 'CXK', 'FLYKS', 'PR_MAX', 'shopCanUse', 'HATS', src + ';return paradeItems()')(items, ['b', 'h', 'i'], ['i'], 20, x => !x.remixOf, { none: 0, cap: 1, crown: 1 });
  const mk = (n, o) => Array.from({ length: n }, (_, k) => ({ id: 'a' + k, k: 'h', u: 'x', ...o }));
  assert.equal(run([]).length, 6);
  assert.equal(run(mk(30, { mine: true })).length, 20);
  const m = run([...mk(3, { got: true }), ...mk(1, { mine: true }), ...mk(1, { remixOf: 'q' }), { id: 'fly', k: 'i', mine: true }]);
  assert.equal(m.length, 6); assert.ok(m[0].mine); assert.equal(m.filter(x => x.got).length, 3); assert.ok(!m.some(x => x.remixOf || x.k === 'i'));
  assert.ok(run([...mk(7, { mine: true }), ...mk(3, { got: true })]).every(x => x.mine));
});
