const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

test('avatars and item art merge same-colour neighbours instead of one rect per cell', () => {
  assert.doesNotMatch(html, /\.map\(rect\)\.join\(''\)/);
  assert.match(html, /a\.innerHTML='<svg viewBox="'\+avatarViewBox\(p\)\+'">'\+rects\(p\)/);
  assert.match(html, /function artSvg\(u\)\{[^]*?const o=rects\(list\)/);
  assert.match(html, /function pkSvg\(u\)\{[^]*?const o=rects\(list\)/);
});

test('folded blocks and unseen home views are built lazily, then kept', () => {
  // foldBlock: closed blocks do not build their body until first opened
  assert.match(html, /let built=false;const build=\(\)=>\{if\(built\)return;built=true;fill\(body\)\};\s*\n\s*if\(det\.open\)build\(\);/);
  assert.match(html, /det\.addEventListener\('toggle',\(\)=>\{if\(det\.open\)build\(\);/);
  // buildHome: only the visible view (castle/market/shop) is built up front
  assert.match(html, /const builtViews=new Set\(\)/);
  assert.match(html, /buildView\(HMVIEW\);/);
  assert.doesNotMatch(html, /box\.append\(nav,castle,market,shop\);lifeMarketView\(market\);/);
});

test('presence updates coalesce panel rebuilds instead of re-rendering every broadcast', () => {
  assert.match(html, /function presRefresh\(\)\{if\(presRefreshT\|\|mode!=='chat'\)return;presRefreshT=setTimeout/);
  assert.match(html, /presRefresh\(\);if\(memOpen&&grpMgr\)showMembers\(\);/);
  // solo chat no longer re-renders on every presence update
  assert.doesNotMatch(html, /tab==='solo'\|\|tab==='group'\|\|tab==='dm'\)setTab\(tab,false\)/);
});

test('timeline result is cached while its inputs are unchanged', () => {
  assert.match(html, /let tlCache=null;/);
  assert.match(html, /if\(!tlCache\|\|tlCache\.key!==tlKey\)tlCache=\{key:tlKey,items:timelineItems\(/);
});
