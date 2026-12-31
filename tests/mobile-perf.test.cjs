const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');

// 2026-12-23 手机版卡：peers 一动就全页重建、每张动画贴纸一个定时器、
// 主宠每 500ms 重解析装扮调色板。修法是只刷当前页签 + 合并突发 render +
// 贴纸共用定时器（隐藏/离屏不画）+ 调色板/帧/自己外观缓存。

test('render only rebuilds the visible tab and coalesces bursts', () => {
  const start = html.indexOf('let renderReq=0;');
  const end = html.indexOf('function hereOf', start);
  assert.ok(start > 0 && end > start);
  const calls = [];
  const rec = n => () => calls.push(n);
  let rafCb = null;
  const ctx = {
    tab: 'fr', chatSub: 'dm',
    $: id => id === 'shells' || id === 'myDev' ? null : ({ set textContent(v) { calls.push('name:' + v); } }),
    T: (s, a, b) => s.replace('{0}', a).replace('{1}', b),
    ME: { n: '我', p: '小钳' },
    renderHome: rec('home'), renderFeed: rec('feed'), renderWard: rec('ward'), renderLook: rec('look'), dockDraw() {}, seaBtn() {}, BM: null, okConn: false, renderChats: rec('chats'), chatHead() {}, svCoinsText: () => '1', renderCastle: rec('castle'), renderDay: rec('day'), renderAllow: rec('allow'),
    renderPush: rec('push'), renderInstall: rec('install'), renderPomo: rec('pomo'),
    pomoTickM: rec('pomoTick'), renderFr: rec('fr'), renderChips: rec('chips'),
    renderLog: rec('log'), renderDM: rec('dm'), renderNotes: rec('notes'),
    renderMk: rec('mk'), drawMe: rec('drawMe'),
    requestAnimationFrame: cb => { rafCb = cb; return 1; },
  };
  vm.createContext(ctx);
  vm.runInContext(html.slice(start, end) + ';this.render=render;', ctx);
  // burst of renders (peers updates) -> one frame, friends tab only
  ctx.render(); ctx.render(); ctx.render();
  assert.deepEqual(calls, []);
  rafCb();
  assert.deepEqual(calls, ['name:我 和 小钳', 'pomoTick', 'fr', 'drawMe']);
  // home tab gets its blocks, pomo tab renders pomo instead of just ticking
  calls.length = 0; ctx.tab = 'home'; ctx.render(); rafCb();
  assert.deepEqual(calls, ['name:我 和 小钳', 'home', 'feed', 'ward', 'look', 'castle', 'day', 'allow', 'push', 'install', 'pomoTick', 'drawMe']);
  calls.length = 0; ctx.tab = 'pomo'; ctx.render(); rafCb();
  assert.deepEqual(calls, ['name:我 和 小钳', 'pomo', 'drawMe']);
  calls.length = 0; ctx.tab = 'ch'; ctx.chatSub = 'gc'; ctx.render(); rafCb();
  assert.deepEqual(calls, ['name:我 和 小钳', 'pomoTick', 'chips', 'log', 'drawMe']);
});

test('animated stickers share one timer; hidden/offscreen/disconnected are skipped', () => {
  const start = html.indexOf('const PK_ANIM=new Set();');
  const end = html.indexOf('/* 表情包贴纸', start);
  assert.ok(start > 0 && end > start);
  // pkCv itself must not create a per-sticker interval any more
  const pkCv = html.slice(html.indexOf('function pkCv'), html.indexOf("if(!ME){$('pair')"));
  assert.ok(!pkCv.includes('setInterval'), 'pkCv has its own interval');
  assert.ok(pkCv.includes('pkAnimAdd(cv,draw,frames)'));

  let tick = null, intervals = 0;
  const drawn = [];
  const ctx = {
    document: { hidden: false },
    setInterval: cb => { intervals++; tick = cb; return intervals; },
    clearInterval: () => {},
  };
  vm.createContext(ctx);
  vm.runInContext(html.slice(start, end) + ';this.pkAnimAdd=pkAnimAdd;this.PK_ANIM=PK_ANIM;', ctx);
  const mk = name => ({ isConnected: true, name });
  const a = mk('a'), b = mk('b'), c = mk('c');
  ctx.pkAnimAdd(a, i => drawn.push('a' + i), [0, 1]);
  ctx.pkAnimAdd(b, i => drawn.push('b' + i), [0, 1, 2]);
  ctx.pkAnimAdd(c, i => drawn.push('c' + i), [0, 1]);
  assert.equal(intervals, 1, 'three stickers, one timer');
  tick();
  assert.deepEqual(drawn, ['a1', 'b1', 'c1']);
  // page hidden: nothing drawn
  ctx.document.hidden = true; tick();
  assert.deepEqual(drawn, ['a1', 'b1', 'c1']);
  ctx.document.hidden = false;
  // offscreen (IntersectionObserver flag) and disconnected are skipped/cleaned
  [...ctx.PK_ANIM].find(it => it.cv === b).vis = false;
  c.isConnected = false;
  tick();
  assert.deepEqual(drawn, ['a1', 'b1', 'c1', 'a0']);
  assert.equal(ctx.PK_ANIM.size, 2);
});

test('palette/frame parsing is cached; main pet does not redraw while hidden', () => {
  const start = html.indexOf('const CXFR_C=new Map()');
  const end = html.indexOf('const UOK=', start);
  assert.ok(start > 0 && end > start);
  const ctx = { PAL: { W: '#ffffff' } };
  vm.createContext(ctx);
  vm.runInContext(html.slice(start, end) + ';this.cxFr=cxFr;this.cxPal=cxPal;this.cxCol=cxCol;', ctx);
  const u = 'AW'.repeat(240) + '^' + 'WA'.repeat(240) + '~ff0000' + '00ff00';
  assert.equal(ctx.cxFr(u), ctx.cxFr(u), 'frames cached by identity');
  assert.equal(ctx.cxPal(u), ctx.cxPal(u), 'palette cached by identity');
  assert.equal(ctx.cxCol(u)('A'), '#ff0000');
  assert.equal(ctx.cxCol(u)('W'), '#ffffff');
  assert.match(html, /function drawMe\(\)\{if\(document\.hidden\)return;/);
  assert.match(html, /let myLookSrc=null,myLookC='',myLookOut=null;/);
  assert.match(html, /if\(src!==myLookSrc\|\|ME\.c!==myLookC\)/);
});
