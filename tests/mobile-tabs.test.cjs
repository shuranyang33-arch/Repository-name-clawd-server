const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
const core = html.slice(html.indexOf('/*MOBILE-TABS*/'), html.indexOf('/*/MOBILE-TABS*/'));
const ctx = {};
vm.createContext(ctx);
vm.runInContext(core + ';this.TABS=TABS;this.CHAT_SUBS=CHAT_SUBS;this.topTab=topTab;', ctx);
const { TABS, CHAT_SUBS, topTab } = ctx;

test('top tabs are home/friends/market/create/chat/focus, in order', () => {
  assert.deepEqual([...TABS], ['home', 'fr', 'mk', 'cr', 'ch', 'pomo']);
  const nav = html.slice(html.indexOf('<nav>'), html.indexOf('</nav>'));
  assert.deepEqual([...nav.matchAll(/data-t="(\w+)"[^>]*><svg.*?<\/svg>([^<]+)</g)].map(m => m[1] + ':' + m[2]),
    ['home:首页', 'ch:好友', 'mk:贝壳街', 'pomo:专注']);
  for (const id of ['s-home', 's-pomo', 's-fr', 's-mk', 's-cr', 's-ch']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /let tab='home',chatSub='ls'/);
});

test('home holds day/mine/allowance/alerts/install; friends tab only the friend list', () => {
  const home = html.slice(html.indexOf('id="s-home"'), html.indexOf('id="s-pomo"'));
  for (const k of ['day', 'mine', 'allow', 'push', 'install']) assert.ok(home.includes(`data-blk="${k}"`), k);
  const fr = html.slice(html.indexOf('id="s-fr"'), html.indexOf('id="s-mk"'));
  assert.ok(fr.includes('data-blk="fr"') && fr.includes('id="frList"'));
  assert.ok(!fr.includes('data-blk="day"') && !fr.includes('data-blk="allow"'));
});

test('chat tab is one list: my crab, lobby, every friend; tapping opens the conversation', () => {
  assert.deepEqual([...CHAT_SUBS], ['ls', 'dm', 'gc', 'nt']);
  const ch = html.slice(html.indexOf('id="s-ch"'), html.indexOf('id="dmBar"'));
  for (const id of ['chHead', 'chBack', 'chList', 'p-ls', 'p-dm', 'p-gc', 'p-nt', 'dmlog', 'log', 'notes']) assert.ok(ch.includes(`id="${id}"`), id);
  assert.match(html, /gcBar'\)\.hidden=!\(tab==='ch'&&\(chatSub==='gc'\|\|chatSub==='nt'\)\)/); // 大厅和好友共用输入框
  assert.match(html, /dmBar'\)\.hidden=!\s*\(tab==='ch'&&chatSub==='dm'\)/);
  assert.match(html, /function setChatSub\(c\)/);
  for (const k of ['ls', 'dm', 'gc', 'nt']) assert.equal(topTab(k), 'ch');
  assert.equal(topTab('cr'), 'cr'); assert.equal(topTab('fr'), 'ch'); /* 2027-01-01 舒然：聊天和好友合成一页 */ assert.equal(topTab('junk'), 'home');
  assert.match(html, /if\(CHAT_SUBS\.includes\(t\)\)chatSub=t;tab=topTab\(t\)/);
  assert.match(html, /mark\('gc'\)/); assert.match(html, /mark\('nt'\)/);
  assert.match(html, /notes\.unshift\(\{to:p\.by,/); // 发出去的记着是发给谁，对话才拼得起来
});

test('create is its own tab with the canvas inline, no modal', () => {
  const cr = html.slice(html.indexOf('id="s-cr"'), html.indexOf('id="s-ch"'));
  for (const id of ['creator', 'crCanvas', 'crTypes', 'crToolRow', 'crSave', 'crArts'])
    assert.ok(cr.includes(`id="${id}"`), id);
  assert.ok(!html.includes('crClose') && !html.includes('closeCreator'));
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  assert.ok(!/#creator\{position:fixed/.test(css));
  // lazy init once so switching tabs keeps the unsaved drawing
  assert.match(html, /let crInited=false/);
  assert.match(html, /if\(tab==='cr'\)initCreator\(\)/);
  assert.match(html, /function openCreator\(\)\{setTab\('cr'\)\}/);
});

test('new tab labels are translated in English and German', () => {
  for (const key of ['首页', '创作', '聊天', '群聊'])
    assert.ok(html.split(`"${key}":`).length - 1 >= 2, key);
});

test('创作在首页那排按钮里，画的时候底下亮着首页', () => {
  assert.match(html, /\['brush',L3\('创作','Create','Malen'\),\(\)=>setTab\('cr'\)\]/);
  assert.match(html, /b\.dataset\.t===\(tab==='cr'\?'home':tab\)/);
});

test('好友页能直接看到好友的小钳，每个好友都有「互动」', () => {
  assert.match(html, /function frStrip\(box,sx\)/);
  assert.match(html, /el\('button','btn chp',L3\('互动'/);
});
