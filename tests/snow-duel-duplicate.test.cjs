const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

// Snowball duel bug (Jiangyue, 2026-12-25): the same friend showed twice --
// once standing in the yard next to the pet, once as the big foe clone on
// the other side -- and hits did not drop HP ("lock HP"). Clicking the yard
// copy did nothing (tap handler only threw at the foe clone), and a hit
// addressed only by peer id is lost when the mate reconnects with a new
// peer id, so the authoritative HP reply never comes back.

test('yard copy of a duel mate is hidden, foe clone is the one you see', () => {
  // renderFriends hides it at creation (presence refresh recreates yard els)
  assert.match(html, /PLAY\?\.kind==='duel'&&PLAY\.duel&&\[\.\.\.PLAY\.duel\.mates\]\.some\(\(\[peer,q\]\)=>peer===p\.peer\|\|\(q\.by&&q\.by===p\.by\)\)\)\{el\.style\.visibility='hidden';el\.dataset\.duelHide='1'\}/);
  // duel sync re-hides periodically and restores on end
  assert.match(html, /const hideYard=\(\)=>frEls\(\)\.forEach/);
  assert.match(html, /sync\(\);hideYard\(\);c\.every\(1000,hideYard\);c\.ends\.push/);
});

test('clicking the yard copy still throws at the foe', () => {
  assert.match(html, /const foe=foes\.get\(fr\.dataset\.peer\)\|\|\[\.\.\.foes\.values\(\)\]\.find\(e=>e\._p\?\.by&&e\._p\.by===fr\._p\?\.by\);if\(foe\)throwFoe\(foe\)/);
});

test('hit is addressed by uid too, and accepted by uid match', () => {
  assert.match(html, /duelAll\(duel,'hit',\{t:foe\.dataset\.peer,tb:foe\._p\?\.by\|\|''\}\)/);
  assert.match(html, /const me=x\.t===myPeer\|\|\(!!x\.tb&&x\.tb===myBy\(\)\)/);
});

test('mate reconnecting with a new peer id is remapped by uid, not duplicated', () => {
  assert.match(html, /const old=\[\.\.\.d\.mates\]\.find\(\(\[,q\]\)=>q\.by&&q\.by===m\.by\);if\(!old\)return;d\.mates\.delete\(old\[0\]\);d\.mates\.set\(m\.peer,p\|\|old\[1\]\)/);
  // invite / yes / roster all dedup by uid
  assert.match(html, /const seenBy=new Set\(\);list=\(Array\.isArray\(list\)\?list:\[list\]\)\.filter\(p=>p\?\.by&&!seenBy\.has\(p\.by\)/);
  assert.match(html, /for\(const \[peer,q\] of d\.mates\)if\(peer!==m\.peer&&q\.by&&q\.by===mate\.by\)d\.mates\.delete\(peer\)/);
  assert.match(html, /q\.by!==myBy\(\)&&!\[\.\.\.d\.mates\.values\(\)\]\.some\(z=>z\.by&&z\.by===q\.by\)/);
});

test('hit arriving before the duel scene is ready is retried, not dropped', () => {
  assert.match(html, /const deliver=n=>\{if\(duelMine\(\)!==d\)return;if\(PLAY\.onmsg\)PLAY\.onmsg\(x,m\.peer\);else if\(n<3\)setTimeout\(\(\)=>deliver\(n\+1\),700\)\};deliver\(0\)/);
});

test('knocked-out state cannot stick forever (lock HP)', () => {
  // foe fly-back safety + pet cloud-return safety
  assert.match(html, /c\.after\(5000,\(\)=>\{if\(out\.has\(who\)\)/);
  assert.match(html, /c\.after\(7000,\(\)=>\{if\(out\.has\(pet\)\)\{reset\(\);back\(pet\)\}\}\)/);
  // returning pet broadcasts full HP; other side unlocks only while out
  assert.match(html, /if\(was&&duel&&who===pet\)duelAll\(duel,'hp',\{hp:HP\}\)/);
  assert.match(html, /x\.hp<=HP\)\{if\(x\.hp===HP\)\{if\(out\.has\(who\)\)/);
});

test('re-invite from the same duel replies yes instead of busy', () => {
  assert.match(html, /duelMine\(\)\.id===id&&\(duelMine\(\)\.mates\.has\(m\.peer\)\|\|\[\.\.\.duelMine\(\)\.mates\.values\(\)\]\.some\(q=>q\.by===m\.by\)\)\)\{duelTo\(m\.peer,id,'yes'\);return\}/);
});

test('danger zone counts unchanged', () => {
  const count = p => html.split(p).length - 1;
  assert.equal(count('through'), 20);
  assert.equal(count('setBounds'), 2);
  assert.equal(count('fit('), 48);
  assert.equal(count('poll'), 37);
  assert.equal(count('resize'), 12);
  assert.equal(count('setInterval'), 52);
});
