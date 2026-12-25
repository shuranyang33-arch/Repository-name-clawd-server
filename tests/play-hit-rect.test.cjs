const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

// Regression class (2026-12-25): gift popup, fishing bobber, slingshot all
// "visible but unclickable". The real window is fullscreen, but poll() only
// accepts clicks inside `want` (the small box around the pet); anything
// clickable floating/protruding outside that box had its clicks pass
// through because hotRect() unioned only a hand-picked subset (.br-photo,
// .play-hit) while hitAt() knew a longer list. Fix: one HIT_SEL list shared
// by hitAt() and hotRect(); hotRect unions every visible element matching it.
function loadHotRect({ want, hits = [], mode = 'pet' }) {
  const sel = html.match(/const HIT_SEL='([^']+)';/);
  assert.ok(sel, 'HIT_SEL not found');
  const m = html.match(/function hotRect\(\)\{[\s\S]*?\n\}/);
  assert.ok(m, 'hotRect not found');
  const document = { querySelectorAll: s => (s === sel[1] ? hits : []) };
  const desktop = { window: { virtual: true } };
  const WA = () => ({ x: 0, y: 0, w: 1920, h: 1040 });
  const pet = { getBoundingClientRect: () => ({ left: want.x, top: want.y, right: want.x + want.width, bottom: want.y + want.height, width: want.width, height: want.height }) };
  const $ = () => null;
  return eval(`(function(){ const HIT_SEL=${JSON.stringify(sel[1])}; ${m[0]}; return hotRect; })()`);
}
const el = (left, top, right, bottom) => ({
  getBoundingClientRect: () => ({ left, top, right, bottom, width: right - left, height: bottom - top }),
});
const covers = (r, e) => { const q = e.getBoundingClientRect(); return r.x <= q.left && r.y <= q.top && r.x + r.width >= q.right && r.y + r.height >= q.bottom; };

test('bobber outside the pet box is inside the clickable rect while fishing', () => {
  const want = { x: 900, y: 900, width: 112, height: 90 };
  const bobber = el(760, 940, 805, 985);
  const r = loadHotRect({ want, hits: [bobber] })();
  assert.ok(covers(r, bobber), `bobber not covered: ${JSON.stringify(r)}`);
  assert.ok(r.x <= want.x && r.x + r.width >= want.x + want.width, 'pet box still covered');
});

test('slingshot, reminder note, status menu, invite bubble, foe: all unioned in', () => {
  const want = { x: 900, y: 900, width: 112, height: 90 };
  const far = [el(1150, 800, 1240, 912), el(1010, 940, 1130, 990), el(820, 760, 1042, 890), el(860, 800, 1010, 870), el(300, 900, 380, 960)];
  const r = loadHotRect({ want, hits: far })();
  for (const e of far) assert.ok(covers(r, e), `not covered: ${JSON.stringify(e.getBoundingClientRect())} in ${JSON.stringify(r)}`);
});

test('nothing clickable visible: rect is exactly want (blank desktop still passes through)', () => {
  const want = { x: 900, y: 900, width: 112, height: 90 };
  assert.deepEqual(loadHotRect({ want, hits: [el(0, 0, 0, 0)] })(), want);
});

test('hitAt and hotRect share the one HIT_SEL list', () => {
  assert.match(html, /function hitAt\(x,y\)\{[^}]*el\.closest\(HIT_SEL\)/);
  assert.match(html, /function hotRect\(\)\{[\s\S]*?querySelectorAll\(HIT_SEL\)/);
  const sel = html.match(/const HIT_SEL='([^']+)';/)[1];
  for (const s of ['.sling', '.play-hit', '#ask', '.fr', '.castle', '#bub.invite', '#ground', '.pgrip', '#rangeDraw', '.br-photo', '#petst', '#stmenu', '#remnote', '#mailsign'])
    assert.ok(sel.split(',').includes(s), `HIT_SEL missing ${s}`);
});

test('bobber is a play-hit target with a 45px click box around the 25px art', () => {
  assert.match(html, /playArt\('bobber',45,'play-bobber'\),true\)/);
  assert.match(html, /\.play-bobber\{z-index:45;box-sizing:border-box;padding:10px\}/);
  assert.match(html, /\.play-hit\{pointer-events:auto!important/);
});
