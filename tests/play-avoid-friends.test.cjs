const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

// Desktop play props (fishing pond/bobber, snowman, focus castle, bubbles)
// sit at z-index 42-45, above yard friends, and the fixed ones were placed
// right beside the pet -- exactly where friends stand -- so they could
// cover a friend and steal the click. Fix: fixed props pick a spot clear
// of the friend row (other side of the pet if that side is full), and any
// prop that still overlaps a friend (or one walks in later) fades so the
// friend stays visible.
function load(name) {
  const m = html.match(new RegExp('function ' + name + '\\([\\s\\S]*?\\n\\}'));
  assert.ok(m, name + ' not found');
  return eval('(function(){ ' + m[0] + '; return ' + name + '; })()');
}
const playClearX = load('playClearX');
const playOver = load('playOver');
const rect = (left, right) => ({ left, right, top: 900, bottom: 980, width: right - left, height: 80 });

test('no friends: preferred spot is kept', () => {
  assert.equal(playClearX(1166, 78, 1, [], 1920, 1000), 1166);
});

test('pond spot occupied by a friend: shifts beyond that friend', () => {
  // pet centre 1000, pond prefers 1166 (half 78); friend stands 1120-1210
  const x = playClearX(1166, 78, 1, [rect(1120, 1210)], 1920, 1000);
  assert.ok(x - 78 >= 1210 + 10, `pond still on friend: centre ${x}`);
});

test('a whole row of friends: lands beyond the farthest one', () => {
  const row = [rect(1080, 1170), rect(1200, 1290), rect(1320, 1410)];
  const x = playClearX(1166, 78, 1, row, 1920, 1000);
  assert.ok(x - 78 >= 1410 + 10, `pond still on the row: centre ${x}`);
});

test('friends on the left: shifts left past them', () => {
  const x = playClearX(834, 78, -1, [rect(790, 880)], 1920, 1000);
  assert.ok(x + 78 <= 790 - 10, `pond still on friend: centre ${x}`);
});

test('play side full to the screen edge: uses the other side of the pet', () => {
  const row = [rect(1080, 1500), rect(1530, 1880)];
  const x = playClearX(1166, 78, 1, row, 1920, 1000);
  assert.ok(x < 1000, `expected other side, got centre ${x}`);
  assert.ok(x - 78 >= 4 && x + 78 <= 1916, 'stays on screen');
});

test('both sides full: clamped on screen (fade fallback covers the rest)', () => {
  const row = [rect(40, 900), rect(1100, 1880)];
  const x = playClearX(1166, 78, 1, row, 1920, 1000);
  assert.ok(x - 78 >= 4 && x + 78 <= 1916, `off screen: centre ${x}`);
});

test('playOver: real overlap counts, a 6px graze does not', () => {
  const friend = { left: 100, right: 200, top: 100, bottom: 200 };
  assert.equal(playOver({ left: 150, right: 250, top: 150, bottom: 250 }, friend), true);
  assert.equal(playOver({ left: 196, right: 260, top: 100, bottom: 200 }, friend), false);
  assert.equal(playOver({ left: 300, right: 360, top: 100, bottom: 200 }, friend), false);
  assert.equal(playOver({ left: 120, right: 180, top: 300, bottom: 360 }, friend), false);
});

test('fixed props pick a clear spot; moving props fade over friends', () => {
  assert.match(html, /fish\(c,b\)\{const bx=playClearX\(/);
  assert.match(html, /const sx=playClearX\(b\.cx\+dir\*\(b\.w\/2\+170\),40,dir,fr0/);
  assert.match(html, /playClearX\(b\.cx\+b\.side\*\(b\.w\/2\+59\),45,b\.side,twGuests\(\)/);
  assert.match(html, /c\.every\(300,\(\)=>playFade\(c\)\)/);
  assert.match(html, /\.play-fade\{opacity:\.3!important\}/);
  // things that must stay solid / clickable are exempt from fading
  for (const cls of ['play-end', 'play-score', 'play-hp', 'play-combo', 'play-lay', 'play-ball'])
    assert.ok(html.includes("classList.contains('" + cls + "')"), cls + ' not exempt from fade');
  assert.match(html, /playArt\('ball',d,'play-ball'\)/);
});
