const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const s = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const { flwStep, ropeSolve, flwBack, flwPath, flwLine } = new Function(s.slice(s.indexOf('/*FOLLOW-PURE*/'), s.indexOf('/*/FOLLOW-PURE*/')) + ';return{flwStep,ropeSolve,flwBack,flwPath,flwLine}')();
test('跟着鼠标跑：越远越快，停在旁边，不踩到鼠标上', () => {
  let x = 0, y = 0, v = 0, t = 0, top = 0; const c = { x: 900, y: 300 }, near = 80;
  for (; t < 10; t += 1 / 60) { const q = flwStep(c.x - x, c.y - y, near, v, 1 / 60); if (q.done) break; x += q.x; y += q.y; v = q.v; top = Math.max(top, v); assert.ok(Math.hypot(c.x - x, c.y - y) >= near - 1e-6); }
  assert.ok(t < 5, '几秒内追到'); assert.ok(Math.hypot(c.x - x, c.y - y) <= near + 5); assert.ok(top > 400 && top <= 3200);
  assert.equal(flwStep(0, 0, near, 0, .016).done, true);
});
test('队伍像松绳：小晃不动，拉远了才跟，掉头也不重叠，站定了不抖', () => {
  const head = { tx: 500, ty: 400, r: 24 }, N = Array.from({ length: 20 }, (_, i) => ({ tx: 455 - i * 40, ty: 400, r: 20 })), box = { x0: 0, x1: 1600, y0: 40, y1: 900 };
  const gap = () => { let m = 1e9; const Q = [head, ...N]; Q.forEach((a, i) => Q.forEach((b, j) => { if (j > i) m = Math.min(m, Math.hypot(a.tx - b.tx, a.ty - b.ty) - a.r - b.r); })); return m; };
  for (let i = 0; i < 50; i++) ropeSolve(head, N, box); let k = JSON.stringify(N); ropeSolve(head, N, box); assert.equal(JSON.stringify(N), k);
  head.tx += 2; ropeSolve(head, N, box); const last = N[19].tx; head.tx -= 2; ropeSolve(head, N, box); assert.equal(N[19].tx, last);
  let sd = 1, bad = 0, tot = 0; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  for (let q = 0; q < 60; q++) { const gx = 30 + rnd() * 1540, gy = 60 + rnd() * 800;
    for (let i = 0; i < 200; i++) { const dx = gx - head.tx, dy = gy - head.ty, D = Math.hypot(dx, dy); if (D < 9) break; head.tx += dx / D * 9; head.ty += dy / D * 9; ropeSolve(head, N, box); tot++; if (gap() < -8) bad++; }
    for (let i = 0; i < 40; i++) ropeSolve(head, N, box); assert.ok(gap() > -4, '停下来不重叠 ' + gap()); }
  assert.ok(bad / tot < .01, '跑动中很少擦到 ' + bad / tot);
});
test('默认关着；开了就不自己乱逛；打游戏时不跟；停下时朋友留在队伍里', () => {
  assert.match(s, /FOLLOW=!!store\.get\('clawd-follow',false\)/); assert.match(s, /walkOn&&!FOLLOW&&/); assert.match(s, /SCREEN_CAT==='game'/);
  assert.match(s, /flwOn\)followEnd\(\);walking=false/); assert.match(s, /🐾 跟着鼠标跑','🐾 Follow the mouse','🐾 Der Maus folgen'\),type:'checkbox/); assert.match(s, /k:'follow'/); assert.match(s, /frFly\.size\|\|FOLLOW&&mode==='pet'\)return;/); assert.match(s, /flwSize=\(\)=>Math\.max\(36,Math\.round\(PWW\*\.62\)\)/); assert.match(s, /PW=on\?Math\.min\(flwSize\(\),maxPW\(0\)\):PWW/);
});

test('开着跟随：赶海照去、人还跟着鼠标，不弹窗打断；朋友去赶海、睡着、半路才来，也都顺着跟', () => {
  const ok = s.slice(s.indexOf('flwIdleOK=()=>'), s.indexOf('\n', s.indexOf('flwIdleOK=()=>'))); assert.ok(!ok.includes('!OUT'));
  assert.match(s, /!sleeping&&!flwing\(\)\)\{const v=await choose/); assert.match(s, /!trip\.beachSeen&&!flwing\(\)\)beachSceneOpen/); assert.match(s, /html\.flw #pet\.out svg\{opacity:1/);
  const f = s.slice(s.indexOf('function followFriends('), s.indexOf('var qSig='));
  assert.ok(!f.includes("contains('out')")); assert.match(f, /if\(!st\.fw\)flwJoin\(el\)/); assert.match(s, /html\.flw \.fr\.out svg,/);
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

test('小人偶：自己做的才出现，朋友能看到前 8 只，太大的不发，不挡鼠标', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2/index.html'), 'utf8');
  assert.match(s, /#parade\{position:fixed;inset:0;pointer-events:none/); assert.match(s, /look:myLookPub\(\)/); assert.match(s, /\['doll',L3\('🧸 小人偶'/);
  const f = new Function(s.slice(s.indexOf('/*DOLL-PURE*/'), s.indexOf('/*/DOLL-PURE*/')) + ';return{cleanDolls,dollPack}')();
  const L = Array.from({ length: 30 }, (_, i) => ({ id: 'a' + i, n: 'n' + i, look: { c: i === 2 ? 'x'.repeat(30000) : 'y' } }));
  const c = f.cleanDolls([...L, null, 5, { n: 'x' }], 20, x => x, x => x); assert.equal(c.length, 20);
  const o = f.dollPack(c, 8, 20000, 90000); assert.equal(o.length, 8); assert.ok(!o.some(x => x.n === 'n2'));
  assert.equal(f.cleanDolls(o, 8, x => x, x => x)[0].n, 'n0'); assert.deepEqual(f.cleanDolls('bad', 8, x => x, x => x), []);
  assert.ok(!/ITEMS[^\n]*paradeItems/.test(s));
});

test('小人偶火车：弹簧跟随不冲过头、掉帧也稳、停下能到齐', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2/index.html'), 'utf8');
  const sp = new Function(s.slice(s.indexOf('/*PR-SPRING*/'), s.indexOf('/*/PR-SPRING*/')) + ';return prSpring')();
  for (const dt of [1 / 144, 1 / 60, .05]) { let o = { x: 0, y: 0, vx: 0, vy: 0 }, mx = 0; for (let t = 0; t < 1.5; t += dt) { o = sp(o, 300, -80, 11, dt); mx = Math.max(mx, o.x); }
    assert.ok(mx <= 300.01, 'overshoot ' + mx); assert.ok(Math.abs(o.x - 300) < .5 && Math.abs(o.y + 80) < .5); }
});

test('跟随时不出弹弓', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2/index.html'), 'utf8');
  assert.match(s, /flwing\(\)\|\|!slingDue\(/);
});

test('跟随时什么都不打断：不自动叠罗汉，互动、说话、提醒、出门脚不停', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2/index.html'), 'utf8');
  assert.match(s, /function runTower\(base,ups,opt=\{\}\)\{if\(flwing\(\)&&!opt\.hand\)return false/);
  const m = s.slice(s.indexOf('function meet(p,act'), s.indexOf('meeting=true', s.indexOf('function meet(p,act'))); assert.match(m, /if\(flwing\(\)&&mode==='pet'\)/);
  assert.match(s, /function calmWalk\(\)\{if\(!flwOn\)stopWalk\(\)\}/); assert.ok((s.match(/calmWalk\(\)/g) || []).length >= 8);
});

test('碰不到模式：默认关；开着时点击穿过小钳和朋友，点托盘图标能开菜单；没有图标和快捷键就不让开', () => {
  const s = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2/index.html'), 'utf8');
  assert.match(s, /store\.get\('clawd-ghost',false\)===true/); assert.match(s, /if\(d\?\.shown\)\{if\(ghostWake\(\)\)return;/);
  assert.match(s, /if\(!st\|\|!st\.tray&&!st\.key\)\{say\(/); assert.match(s, /if\(!hid\)petMenu\(\)/);
  const src = s.slice(s.indexOf('function hitAt('), s.indexOf('\n', s.indexOf('function hitAt(')));
  const run = (hit, ghost, cat) => new Function('document', 'pet', 'HIT_SEL', 'mode', '$', 'ghostOn', 'screenLast', src + ';return hitAt(1,1)')({ elementFromPoint: () => ({ closest: q => q.includes(hit) }) }, { contains: () => hit === 'pet' }, '.fr,#ask', 'pet', () => ({ contains: () => false }), () => ghost, cat);
  assert.equal(run('pet', false), true); assert.equal(run('pet', true), false); assert.equal(run('.fr', true), false); assert.equal(run('#ask', true), true); assert.equal(run('#ask', true, 'game'), false);
});

test('整队沿着路走：间距均匀不乱漂，鼠标小晃整队不动；朋友联机时也照样排队', () => {
  const Q = { t: flwLine([{ x: 455, y: 400 }, { x: 413, y: 400 }], 500, 400) };
  for (let i = 0; i < 20; i++) { flwPath(Q, 500 - (i % 2) * 12, 400 + (i % 3) * 4, 46); } const n = Q.t.length; for (let i = 0; i < 20; i++) flwPath(Q, 500 - (i % 2) * 12, 400 + (i % 3) * 4, 46); assert.ok(Q.t.length - n <= 1);
  let hx = 500, hy = 400, prev = null, mx = 0;
  for (let i = 0; i < 400; i++) { hx = 500 + 600 * Math.sin(i / 60); hy = 400 + 250 * Math.sin(i / 37); flwPath(Q, hx, hy, 46); const N = Array.from({ length: 12 }, (_, k) => flwBack(Q.t, k * 42)); if (prev && i > 60) N.forEach((g, k) => mx = Math.max(mx, Math.hypot(g.x - prev[k].x, g.y - prev[k].y))); prev = N; }
  assert.ok(mx < 14, '没有突然跳 ' + mx);
  assert.ok(!s.slice(s.indexOf('const flwHold='), s.indexOf('function followFriends(')).split('/*')[0].includes('MATCH'));
});

test('小人偶转身直接翻面，不会被压成一条线', () => { assert.match(s, /fx=o\.fx<0\?-1:1;/); assert.ok(!s.includes('<.12?')); });

test('固定模式：小人偶站成一排不重叠，角落里也不出屏幕，挪一点不会换边', () => {
  const dollLine = new Function(s.slice(s.indexOf('/*FOLLOW-PURE*/'), s.indexOf('/*/FOLLOW-PURE*/')) + ';return dollLine')(), box = { x0: 0, x1: 1600, y0: 40, y1: 900 };
  for (const [hx, F] of [[1550, []], [40, []], [800, []], [1300, [{ tx: 1210, r: 36 }, { tx: 1130, r: 36 }]]]) {
    const S = {}, D = Array.from({ length: 20 }, () => ({ r: 19 })), head = { tx: hx, ty: 860, r: 38 }; dollLine(S, D, head, F, box); const side = S.side;
    D.forEach((a, i) => { assert.ok(a.tx >= 19 && a.tx <= 1581); D.forEach((b, j) => j > i && assert.ok(Math.hypot(a.tx - b.tx, a.ty - b.ty) >= 37.9)); [head, ...F].forEach(q => assert.ok(Math.abs(a.tx - q.tx) >= q.r + 18.9)); });
    head.tx += 6; F.forEach(f => f.tx += 6); dollLine(S, D, head, F, box); assert.equal(S.side, side);
  }
});

test('精细角色也流畅：尺寸算一次就记住，换衣服会重算；跑的时候只挪图层，别处排版会先清零', () => {
  const src = s.slice(s.indexOf('const lookMemo='), s.indexOf('\n', s.indexOf('const lookMemo='))); let n = 0; const m = new Function(src + ';return lookMemo')()(l => { n++; return l.cx.b.length; });
  const a = { h: 'none', cx: { b: 'xx' }, cxZ: { b: 'm' } }; m(a); m({ ...a }); m(a); assert.equal(n, 1); assert.equal(m({ ...a, cx: { b: 'xxx' } }), 3); m({ ...a, cxZ: { b: 'l' } }); assert.equal(n, 3); a.cx.b = 'yyyy'; assert.equal(m(a), 4);
  assert.match(s, /function fit\(\)\{if\(typeof flwLift==='function'&&flwLift\(\)\)return;/); assert.match(s, /if\(flwOn&&!flwT\.go\)\{flwT\.re=true;return true\}/);
});

test('小人偶能摸能玩：好感加给主人；打雪仗、叠罗汉、排球都算它；碰不到模式照样穿过去', () => {
  const src = s.slice(s.indexOf('function dollAct('), s.indexOf('function dollMenu('));
  const run = (o, act, friends) => { const log = []; new Function('o', 'act', 'friends', 'allFriends', 'log', "let sleeping=false,idle=9;const PNAME='小钳',sfx=()=>{},cls=()=>{},hopEl=()=>{},fxAt=()=>{},setTimeout=()=>{},L3=a=>a,petName=p=>p.n,bump=(p,n)=>log.push(p.n+n),love=n=>log.push('me'+n),dollSay=(o,t)=>log.push(t);" + src + ';dollAct(o,act)')(o, act, friends, friends, log); return log; };
  assert.equal(run({ e: {} }, 'poke', [])[0], 'me1');
  const f = run({ e: {}, by: 'b1' }, 'hug', [{ by: 'b0', n: 'A' }, { by: 'b1', n: '江月' }]); assert.equal(f[0], '江月2'); assert.match(f[1], /♥\+2 江月/);
  assert.equal(run({ e: {}, by: 'gone' }, 'poke', []).length, 1);
  assert.match(s, /concat\(typeof dollCrew==='function'\?dollCrew\(\):\[\]\)/); assert.match(s, /HIT_SEL='[^']*\.pdoll/); assert.match(s, /#parade\.idle \.pdoll\{pointer-events:auto/); assert.match(s, /closest\?\.\('\.fr,\.pdoll'\)/);
});

test('跟随时平稳滑行：小人偶不蹦不歪，精细角色不一格一格上下跳', () => {
  const b = s.slice(s.indexOf('function paradePlace('), s.indexOf('/*PR-SPRING*/')); assert.ok(!/rotate\(|\bup\b|tilt/.test(b)); assert.match(b, /o\.y\.toFixed\(1\)/);
  assert.match(s, /typeof flwMoving==='function'&&flwMoving\(\)\)\?0:\(fr%8<4\?0:-\.25\)/); assert.match(s, /html\.flwgo \.fr svg,html\.flwgo #pet\.bob svg/); assert.match(s, /\+\(flwMoving\(\)\?'f':''\)/);
});

test('打游戏鼠标被藏起来：钉在正中间、总被弹回去、中间停太久都让开；正常用鼠标不误判', () => {
  const lock = new Function(s.slice(s.indexOf('/*FOLLOW-PURE*/'), s.indexOf('/*/FOLLOW-PURE*/')) + ';return flwLock')(), C = [{ x: 960, y: 540 }];
  const play = (f, ms, S = {}, t0 = 0) => { let on = false; for (let t = 0; t <= ms; t += 40) { const c = f(t); on = lock(S, c, t0 + t, C, Math.abs(c.x - 960) < 576 && Math.abs(c.y - 540) < 324); } return [on, S, t0 + ms + 40]; };
  assert.equal(play(() => ({ x: 960, y: 540 }), 1300)[0], false); let [on, S, t] = play(() => ({ x: 960, y: 540 }), 1700); assert.equal(on, true);
  assert.equal(play(k => ({ x: 1000 + k / 4, y: 500 }), 1200, S, t)[0], false);
  assert.equal(play(k => (k % 1000 < 120 ? { x: 737, y: 333 } : { x: 700, y: 300 }), 6000)[0], true);
  assert.equal(play(() => ({ x: 800, y: 500 }), 600000)[0], false, '放着不动不算打游戏');
  assert.equal(play(k => ({ x: 700 + (k % 800 < 80 ? 4 : 0), y: 300 }), 8000)[0], false, '手抖不算'); assert.equal(play(() => ({ x: 60, y: 1000 }), 60000)[0], false);
  let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647; let px = 500, py = 400, hold = 0; let bad = 0; const S2 = {};
  for (let k = 0; k < 600000; k += 40) { if (hold > 0) hold -= 40; else { px = Math.max(0, Math.min(1920, px + (rnd() - .5) * 260)); py = Math.max(0, Math.min(1080, py + (rnd() - .5) * 200)); if (rnd() < .1) hold = rnd() * 6000; } if (lock(S2, { x: Math.round(px), y: Math.round(py) }, k, C, true)) bad++; }
  assert.equal(bad, 0);
});

test('会动的角色穿到小人偶身上照样动；小人偶也能扔；飞走有人补位，回来先让位', () => {
  const src = s.slice(s.indexOf('const DOLLA='), s.indexOf('function paradeDoll(')), art = new Function('cxFr', 'cxHeader', 'FLYKS', 'pixels', src + ';return dollArt')(u => u.replace(/^@\d+x\d+d:/, '').split('~')[0].split('^'), u => /^@\d+x\d+d:/.exec(u), ['i'], (a, b, l) => [[0, 0, l.cx ? l.cx.b : 'leg', 1, 1]]);
  const A = art({ cx: { b: '@1x1d:A^C^D~ff00ff', i: 'x^y^z^w' }, cxFps: { b: 200 } }); assert.equal(A.N, 3); assert.equal(A.ms, 200); assert.equal(A.legs, 1); assert.deepEqual(A.F.map(L => L[0][2]), ['@1x1d:A~ff00ff', '@1x1d:C~ff00ff', '@1x1d:D~ff00ff']);
  assert.equal(art({}).F.length, 2);
  assert.match(s, /frGrab\(e,ev,\(\)=>dollAct\(o,'poke'\)\)/); assert.match(s, /if\(way!=='ride'\)el\._gone=true/); assert.ok(s.indexOf('el._gone=true') < s.indexOf('el._gone=false; /* 要回来了'));
  assert.match(s, /n\.r=el\._gone\?0:w/); assert.match(s, /o\.r=o\.e\._gone\?0:o\.w\/2/);
});

test('小人偶显示上限：朋友至少一只，总数不超，先给自己', () => {
  const f = new Function(s.slice(s.indexOf('var dollShare='), s.indexOf('/*/DOLL-PURE*/')) + ';return dollShare')();
  assert.deepEqual(f(20, [5, 5, 3], 12), { m: 9, f: [1, 1, 1] }); assert.deepEqual(f(2, [5, 5, 1], 12), { m: 2, f: [5, 4, 1] });
  assert.deepEqual(f(0, [5, 0], 12), { m: 0, f: [5, 0] }); assert.deepEqual(f(20, [], 5), { m: 5, f: [] }); assert.deepEqual(f(9, [2, 2, 2, 2, 2, 2], 5), { m: 1, f: [1, 1, 1, 1, 1, 1] });
  assert.match(s, /DOLL_PUB=5,/);
});

test('单独收起一只：记得住、不发给朋友、不占位子', () => {
  const f = new Function(s.slice(s.indexOf('/*DOLL-PURE*/'), s.indexOf('/*/DOLL-PURE*/')) + ';return{cleanDolls}')();
  const c = f.cleanDolls([{ id: 'a', n: 'x', look: {}, off: 1 }, { id: 'b', n: 'y', look: {} }], 20, x => x, x => x); assert.equal(c[0].off, 1); assert.ok(!('off' in c[1]));
  assert.match(s, /dollPack\(dollsOut\(\)/); assert.match(s, /mine=DOLLON\?dollsOut\(\):\[\]/); assert.match(s, /💤 收起这一只/); assert.match(s, /look:x\.look,\.\.\.\(x\.off\?\{off:1\}:\{\}\)\},z=/);
});

test('跟随快慢五档越来越快，远近五档越来越远', () => {
  const F = new Function(s.slice(s.indexOf('/*FOLLOW-PURE*/'), s.indexOf('/*/FOLLOW-PURE*/')) + ';return{flwStep,FLW_SPD}')(), T = F.FLW_SPD.map(k => { let l = 900, v = 0, n = 0; while (n < 2000) { const q = F.flwStep(l, 0, 0, v, 1 / 60, k); if (q.done) break; l -= q.x; v = q.v; n++ } return n });
  for (let i = 1; i < 5; i++) assert.ok(T[i] < T[i - 1], T.join()); const g = JSON.parse(/FLW_GAP=(\[[^\]]+\])/.exec(s)[1]); for (let i = 1; i < 5; i++) assert.ok(g[i] > g[i - 1]);
});

test('跟得近不抢点击：跑着或停在手边时穿过去，特意挪上去才点得到', () => {
  const src = /function flwYield\([\s\S]*?return flwOn\|\|near\}/.exec(s)[0], el = { closest: () => ({}) }, pet = me => ({ contains: () => me, getBoundingClientRect: () => ({ left: 0, top: 0, width: 48, height: 30 }) });
  const run = (me, gap, on, at, x, F = true) => new Function('FOLLOW', 'mode', 'pet', 'FGAP', 'flwOn', 'flwHere', 'WA', 'el', 'x', 'const flwNear=()=>23;' + src + ';return flwYield(el,x,15)')(F, 'pet', pet(me), gap, on, at, () => ({ x: 100, y: 0 }), el, x);
  const H = { x: 105, y: 15 };
  assert.equal(run(false, 1, true, null, 0), true); assert.equal(run(false, 1, false, H, 0), true); assert.equal(run(false, 1, false, H, 25), false); assert.equal(run(false, 1, true, null, 0, false), false);
  assert.equal(run(true, 1, false, { x: 124, y: 15 }, 24), false, '压在身上就是点它，刚停下也算'); assert.equal(run(true, 1, true, null, 24), false); assert.equal(run(true, 1, false, H, 1), true, '边缘擦到的不算'); assert.equal(run(true, 0, false, { x: 124, y: 15 }, 24), true);
});

test('前台是游戏：鼠标停中间 3 秒就让开，能自由动就回来，不会一直赖在角落', () => {
  const F = new Function(s.slice(s.indexOf('/*FOLLOW-PURE*/'), s.indexOf('/*/FOLLOW-PURE*/')) + ';return flwLock')(), ctr = [{ x: 960, y: 540 }], S = {}; let t = 0, on;
  for (let i = 0; i < 60; i++) on = F(S, { x: 500 + i * 10, y: 400 }, t += 40, ctr, true, true); assert.equal(on, false, '游戏在前台但鼠标自由动：照样跟着');
  for (let k = 0; k < 8; k++) { for (let i = 0; i < 90; i++) on = F(S, { x: 700, y: 400 }, t += 40, ctr, true, true); assert.equal(on, true); let n = 0; while (on && n < 200) on = F(S, { x: 760 + n * 5, y: 420 + n }, t += 40, ctr, true, true), n++; assert.ok(n * 40 <= 1400, '第' + k + '次等了 ' + n * 40 + ' 毫秒') }
});
test('说是在跑其实早停了，会自己重新开始', () => { assert.match(s, /if\(flwOn&&\(!walking\|\|!walkT\?\.on\|\|performance\.now\(\)-walkT\.last>1500\)\)\{flwOn=false/) });

test('跑的时候不晃，停下来照样会动', () => { assert.match(s, /flwOn=true;flwGoSet\(true\)/); assert.match(s, /function followEnd\(\)\{flwOn=false;flwGoSet\(false\)/); assert.ok(!/html\.flw (\.fr|#pet\.bob) svg[^{]*\{animation:none/.test(s)) });
