const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
const core = html.slice(html.indexOf('/*MOBILE-BLK*/'), html.indexOf('/*/MOBILE-BLK*/'));
const ctx = {};
vm.createContext(ctx);
vm.runInContext(core, ctx);
const { blkState, dayLines } = ctx;
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));

test('friends tab blocks: common ones open by default, alerts folded', () => {
  assert.deepEqual({ ...blkState(null) }, { feed: true, day: true, ward: false, look: false, castle: false, mine: false, allow: false, pomo: true, push: false, install: false, fr: true });
  assert.deepEqual({ ...blkState('junk') }, { feed: true, day: true, ward: false, look: false, castle: false, mine: false, allow: false, pomo: true, push: false, install: false, fr: true });
});

test('fold state is remembered and junk values fall back to defaults', () => {
  assert.deepEqual({ ...blkState({ push: true, fr: false, day: 'yes', other: true }) },
    { feed: true, day: true, ward: false, look: false, castle: false, mine: false, allow: false, pomo: true, push: true, install: false, fr: false });
  assert.match(html, /blkState\(ls\.get\('blk',null\)\)/); // restored on load
  assert.match(html, /ls\.set\('blk',blkOpen\)/); // saved on toggle
  assert.match(html, /aria-expanded/);
});

test('friends tab is four titled blocks with a one-line summary each, no nested fold', () => {
  for (const k of ['day', 'mine', 'allow', 'push', 'install', 'fr']) assert.match(html, new RegExp(`data-blk="${k}"`));
  for (const id of ['daySum', 'homeSum', 'allowSum', 'pushSum', 'installSum', 'frSum']) assert.ok(html.includes(`id="${id}"`), id);
  for (const title of ['🦀 小钳的一天', '我的小钳', '提醒', '好友列表']) assert.ok(html.includes(title), title);
  assert.match(html, /data-blk="push"><button class="blk-head" type="button" aria-expanded="false"/);
  assert.ok(!html.includes("details.dy") && !html.includes("createElement('details')")); // friend moments flattened
  const blocks = html.slice(html.indexOf('id="s-home"'), html.indexOf('id="s-mk"'));
  assert.ok(!/clawd/i.test(blocks)); // no user-visible internal name in the new blocks
});

test('day summary lines: own + friends moments, deduped, newest first, capped', () => {
  const out = dayLines(
    [{ t: '去赶海啦', at: 300 }, { t: '去赶海啦', at: 300 }, { t: '  ', at: 999 }, null, { t: '旧动态' }],
    [{ n: '阿月', ms: [{ t: '请朋友吃了冰淇淋', at: 500 }, { t: '去赶海啦', at: 400 }] }, { n: '坏数据', ms: 'junk' }, null]);
  assert.deepEqual([...out.map(x => x.who + ':' + x.t)], ['阿月:请朋友吃了冰淇淋', '阿月:去赶海啦', ':去赶海啦', ':旧动态']);
  const many = dayLines(Array.from({ length: 20 }, (_, i) => ({ t: '动态' + i, at: 100 - i })), []);
  assert.equal(many.length, 12);
  assert.equal(dayLines(null, null).length, 0);
  // cloud timeline: built from the synced save, sends nothing itself
  const renderDay = html.slice(html.indexOf('function renderDay()'), html.indexOf('function renderHome()'));
  assert.match(renderDay, /SV\.data\.mom/);
  assert.match(renderDay, /pocketLog/);
  assert.ok(!/emit\(|send\(|req\(/.test(renderDay));
});

test('dark mode follows the system with desktop-aligned variables', () => {
  assert.match(css, /color-scheme:light dark/);
  assert.match(css, /--c:#d97757;--paper:#fffaf2;--ink:#3a2e26;--soft:#f2e6d6;--line:#e6d6c2/); // same names/values as desktop
  const dark = css.slice(css.indexOf('@media(prefers-color-scheme:dark)'));
  for (const v of ['--paper:#26222d', '--ink:#efe6da', '--soft:#35303d', '--line:#463f50', '--bg:#1d1a24', '--field:#1f1b25'])
    assert.ok(dark.includes(v), v);
  // no hard-coded light surfaces left outside the variable definitions and the drawing canvas (paper in both modes)
  const surfaces = css.split('\n').filter(l => /background:#fff/.test(l) && !l.startsWith(':root'));
  assert.equal(surfaces.length, 1);
  assert.match(surfaces[0], /#crCanvas/);
});

test('corner radius converges to 14px / 999px (circles excepted)', () => {
  const values = [...css.matchAll(/border-radius:([^;}]+)/g)].flatMap(m => m[1].trim().split(/\s+/));
  assert.ok(values.length > 10);
  for (const v of values) assert.ok(['14px', '999px', '50%', '0'].includes(v), v);
});

test('new copy is translated in English and German', () => {
  for (const key of ['🦀 小钳的一天', '我的小钳', '好友列表', '展开更多', '收起',
    '还没有动态，等它活动活动就会出现在这里', '{0} 位好友在线 · 共 {1} 位',
    '还没打开，点开看看', '通知被关掉了', '这台手机还不能收提醒', '📣 动态 · {0} 条', '{0} 天前'])
    assert.ok(html.split(`"${key}":`).length - 1 >= 2, key); // one en entry + one de entry
  assert.ok(html.split('"提醒":').length - 1 >= 2);
});
