const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');

// 小人身上的拖动：只有 pointerup 能清掉 d 的话，松开事件丢一次就永远卡在「拖动中」
// （小人没按键也跟着鼠标走，而且穿透轮询在 d 不为空时整个停掉，窗口可能一直穿透）。这里守住几条收尾路径。
const m = /function endDrag\(\)\{[^\n]*\}\n/.exec(src);

function runEnd(d0) {
  assert.ok(m, '找不到 endDrag');
  const calls = [];
  const ctx = vm.createContext({
    d: d0, raf: 5, calls, cancelAnimationFrame: id => calls.push('cancelRaf:' + id),
    savePos: () => calls.push('savePos'), fit: () => calls.push('fit'), lastSize: 'x',
  });
  vm.runInContext(m[0] + '\nendDrag();', ctx);
  return { d: ctx.d, calls, raf: ctx.raf, lastSize: ctx.lastSize };
}
test('拖动被打断：状态清掉、取消待执行的动画帧', () => {
  const r = runEnd({ moved: false });
  assert.equal(r.d, null);
  assert.equal(r.raf, 0);
  assert.ok(r.calls.includes('cancelRaf:5'));
});
test('拖动过的被打断：位置要存下来；没拖动过的不存', () => {
  const moved = runEnd({ moved: true });
  assert.ok(moved.calls.includes('savePos') && moved.calls.includes('fit'));
  assert.equal(moved.lastSize, '');
  const still = runEnd({ moved: false });
  assert.equal(still.calls.includes('savePos'), false);
});
test('没有在拖时调用 endDrag 什么也不做', () => {
  const r = runEnd(null);
  assert.deepEqual(r.calls, []);
});

test('所有会打断拖动的事件都接上了 endDrag', () => {
  assert.match(src, /pet\.addEventListener\('pointercancel',endDrag\)/);
  assert.match(src, /pet\.addEventListener\('lostpointercapture',endDrag\)/);
  assert.match(src, /addEventListener\('blur',endDrag\)/);
});
test('鼠标早就松开却还在移动：当作松开收尾', () => {
  assert.match(src, /pet\.addEventListener\('pointermove',e=>\{\n  if\(d&&!\(e\.buttons&1\)\)\{endDrag\(\);return\}/);
});
test('拖动状态长时间没动静：穿透轮询里自己清掉，轮询不会被一直卡住', () => {
  assert.match(src, /async function poll\(force\)\{\n  if\(d&&Date\.now\(\)-\(d\.t\|\|0\)>30000\)d=null;/);
  assert.equal((src.match(/moved:false,t:Date\.now\(\),p:/g) || []).length, 3, '三处创建 d 的地方都要带时间戳（含赶海轻点/拖动区分）');
});

// 切换"点击穿透"的 IPC 偶尔失败一次：以前会永久放弃管理（overlayOK=false），窗口若停在穿透状态就再也点不了、拖不动
test('穿透切换失败一次：不会永久放弃，会按当前位置重试', async () => {
  const m2 = /let thruRetryAt=0,thruSeq=0,thruSentAt=0,beatSentAt=0;\nfunction setThrough[\s\S]*?\n(?=function hitAt)/.exec(src);
  assert.ok(m2, '找不到 setThrough');
  const calls = [], errors = [];
  let n = 0;
  const ctx = vm.createContext({
    through: null, overlayOK: true, isPicking: () => false, Date,
    console: { error: (...args) => errors.push(args) },
    desktop: { window: { setIgnoreMouseEvents: (v) => { calls.push(v); return ++n === 1 ? Promise.reject(new Error('forbidden')) : Promise.resolve(); } } },
  });
  vm.runInContext(m2[0].replace('let thruRetryAt', 'var thruRetryAt'), ctx);
  vm.runInContext('setThrough(true)', ctx);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(ctx.overlayOK, true, '失败后仍要继续管理窗口');
  assert.equal(ctx.through, null, '状态要重置，让下一次轮询重新设置');
  assert.equal(errors.length, 1);
  assert.deepEqual(calls, [true]);
  vm.runInContext('setThrough(true)', ctx); // 退避期内不重复请求
  assert.equal(calls.length, 1);
  vm.runInContext('thruRetryAt=0;setThrough(false)', ctx);
  assert.deepEqual(calls, [true, false]);
  assert.equal(ctx.through, false);
});

test('旧请求失败不会覆盖新的鼠标穿透状态', async () => {
  const code = /let thruRetryAt=0,thruSeq=0,thruSentAt=0,beatSentAt=0;\nfunction setThrough[\s\S]*?\n(?=function hitAt)/.exec(src);
  assert.ok(code);
  const calls = [];
  let rejectOld;
  const ctx = vm.createContext({
    through: null, overlayOK: true, isPicking: () => false, Date, console: { error() {} },
    desktop: { window: { setIgnoreMouseEvents: v => { calls.push(v); return calls.length === 1 ? new Promise((_, reject) => { rejectOld = reject; }) : Promise.resolve(); } } },
  });
  vm.runInContext(code[0], ctx);
  vm.runInContext('setThrough(false);setThrough(true)', ctx);
  rejectOld(new Error('late failure'));
  await new Promise(r => setImmediate(r));
  assert.deepEqual(calls, [false, true]);
  assert.equal(ctx.through, true);
});

test('鼠标位置请求超时后，迟到的结果不会干扰新的查询', async () => {
  const start = src.indexOf('async function poll(');
  const end = src.indexOf('\n/*HEAL*/', start);
  assert.ok(start >= 0 && end > start);
  const pending = [], calls = [];
  const ctx = vm.createContext({
    d: null, dragOS: false, hdrag: false, overlayOK: true, polling: false, pollT: 0, pollSeq: 0,
    document: { hidden: false }, Date, performance: { now: () => 1000 },
    want: { x: 0, y: 0, width: 100, height: 100 }, beatSentAt: 0, through: null, pLX: -1, pLY: -1, pLT: 0,
    desktop: { window: { virtual: true }, screen: { getCursorScreenPoint: () => new Promise(resolve => pending.push(resolve)) } },
    WA: () => ({ x: 0, y: 0 }), hitAt: () => true, setThrough: v => calls.push(v), console,
  });
  vm.runInContext('var hotRect=()=>typeof want==="undefined"?null:want;' + src.slice(start, end), ctx);
  const old = vm.runInContext('poll()', ctx);
  vm.runInContext('pollSeq++;polling=false', ctx);
  const current = vm.runInContext('poll()', ctx);
  pending[0]({ x: 10, y: 10 });
  await old;
  assert.equal(ctx.polling, true);
  assert.deepEqual(calls, []);
  pending[1]({ x: 10, y: 10 });
  await current;
  assert.equal(ctx.polling, false);
  assert.deepEqual(calls, [false]);
});

// 小人按下时 setPointerCapture 对"不是活动指针"的事件（叠加层/VR/截图工具注入的鼠标）会抛 NotFoundError，
// 没有 try/catch 就会让 d 永远设不上：双击、拖动全没反应，只有右键还能用。
test('小人 pointerdown 的 setPointerCapture 必须有 try/catch 保护', () => {
  const i = src.indexOf("pet.addEventListener('pointerdown'");
  assert.ok(i > 0, '找不到小人的 pointerdown');
  const seg = src.slice(i, src.indexOf("pet.addEventListener('pointermove'", i));
  const all = seg.split('pet.setPointerCapture(').length - 1;
  const guarded = seg.split('try{pet.setPointerCapture(e.pointerId)}catch(_){}').length - 1;
  assert.ok(all >= 2);
  assert.equal(guarded, all, '每一处 pet.setPointerCapture 都要被 try/catch 包住');
});

// 页面被系统标成 hidden（被盖住 / 切走又切回来）时，穿透开着就收不到鼠标事件：界面看得见却点不动。
// 普通轮询在 hidden 时跳过，但「强制」轮询（2 秒自救 / 切回来时）必须照样查鼠标并更新穿透。
test('页面 hidden 时强制轮询仍会按鼠标位置更新穿透', async () => {
  const start = src.indexOf('async function poll(');
  const end = src.indexOf('\n/*HEAL*/', start);
  const calls = [];
  const ctx = vm.createContext({
    d: null, dragOS: false, hdrag: false, overlayOK: true, polling: false, pollT: 0, pollSeq: 0,
    document: { hidden: true }, Date, performance: { now: () => 1000 },
    want: { x: 0, y: 0, width: 100, height: 100 }, beatSentAt: 0, through: true, pLX: -1, pLY: -1, pLT: 0,
    desktop: { window: { virtual: true }, screen: { getCursorScreenPoint: async () => ({ x: 10, y: 10 }) } },
    WA: () => ({ x: 0, y: 0 }), hitAt: () => true, setThrough: v => calls.push(v), console,
  });
  vm.runInContext('var hotRect=()=>typeof want==="undefined"?null:want;' + src.slice(start, end), ctx);
  await vm.runInContext('poll()', ctx);
  assert.deepEqual(calls, [], '普通轮询在 hidden 时不查');
  await vm.runInContext('poll(true)', ctx);
  assert.deepEqual(calls, [false], '强制轮询要把穿透关掉，让小人能点');
});

// 连着戳两个朋友、或朋友同时戳我，走位互相打断会让朋友偏离自己的格子（和别人叠在一起不分开）。
// 兜底：全都静止 2.5 秒以后，偏离的朋友自己回格子；还在动、或还在互动 / 叠罗汉时不碰。
test('朋友们静止后偏离格子的会被放回，互动中不动', () => {
  const start = src.indexOf('function yardSettle(){');
  const end = src.indexOf('\nsetInterval(()=>{yardSettle();', start);
  assert.ok(start >= 0 && end > start);
  const mk = () => {
    const a = { _st: { ox: 0, oy: 0, tx: null, walk: 0 } }, b = { _st: { ox: 40, oy: 0, tx: null, walk: 0, jump: 40, done: () => {} } };
    const ctx = vm.createContext({ yardIdleT: 0, meeting: false, TOWER: 0, Date: { now: () => ctx.now }, now: 1000, frEls: () => [a, b] });
    vm.runInContext(src.slice(start, end), ctx);
    return { a, b, ctx };
  };
  let t = mk();
  vm.runInContext('yardSettle()', t.ctx); t.ctx.now = 2000; vm.runInContext('yardSettle()', t.ctx);
  assert.equal(t.b._st.tx, null, '才静止 1 秒，不动');
  t.ctx.now = 4000; vm.runInContext('yardSettle()', t.ctx);
  assert.equal(t.b._st.tx, 0, '静止超过 2.5 秒，偏离的放回格子');
  assert.equal(t.b._st.jump, null);
  assert.equal(t.a._st.tx, null, '没偏离的不碰');
  t = mk(); t.ctx.meeting = true;
  vm.runInContext('yardSettle()', t.ctx); t.ctx.now = 9000; vm.runInContext('yardSettle()', t.ctx);
  assert.equal(t.b._st.tx, null, '互动中不动');
  t = mk(); t.a._st.tx = 0;
  vm.runInContext('yardSettle()', t.ctx); t.ctx.now = 9000; vm.runInContext('yardSettle()', t.ctx);
  assert.equal(t.b._st.tx, null, '有人还在走时不动');
});
