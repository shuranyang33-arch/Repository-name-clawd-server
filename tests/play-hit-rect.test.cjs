const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

// Regression (2026-12-25): fishing bobber could not be clicked. The real
// window is fullscreen, but poll() only accepts clicks inside `want`
// (the small box around the pet); the bobber floats ~110px beside the pet,
// outside that box, so clicks passed through. Same class as the gift popup.
// hotRect() must union the desktop-play click targets (.play-hit) in.
function loadHotRect({ want, photo = null, play = null, hits = [] }) {
  const m = html.match(/function hotRect\(\)\{[\s\S]*?\n\}/);
  assert.ok(m, 'hotRect not found');
  const document = {
    querySelector: sel => (sel === '.br-photo' ? photo : null),
    querySelectorAll: sel => (sel === '.play-hit' ? hits : []),
  };
  const desktop = { window: { virtual: true } };
  const WA = () => ({ x: 0, y: 0, w: 1920, h: 1040 });
  const PLAY = play;
  return eval(`(function(){ ${m[0]}; return hotRect; })()`);
}
const el = (left, top, right, bottom) => ({
  getBoundingClientRect: () => ({ left, top, right, bottom, width: right - left, height: bottom - top }),
});

test('bobber outside the pet box is inside the clickable rect while fishing', () => {
  const want = { x: 900, y: 900, width: 112, height: 90 };
  const bobber = el(760, 940, 805, 985); // left of the pet, outside want
  const hotRect = loadHotRect({ want, play: { kind: 'fish' }, hits: [bobber] });
  const r = hotRect();
  assert.ok(r.x <= 760 && r.y <= 940 && r.x + r.width >= 805 && r.y + r.height >= 985,
    `bobber not covered: ${JSON.stringify(r)}`);
  assert.ok(r.x <= want.x && r.x + r.width >= want.x + want.width, 'pet box still covered');
});

test('no play and no popup: rect is exactly want (blank desktop still passes through)', () => {
  const want = { x: 900, y: 900, width: 112, height: 90 };
  assert.deepEqual(loadHotRect({ want })(), want);
});

test('gift/photo popup still unioned in', () => {
  const want = { x: 900, y: 900, width: 112, height: 90 };
  const r = loadHotRect({ want, photo: el(700, 300, 1100, 700) })();
  assert.ok(r.x <= 700 && r.y <= 300 && r.x + r.width >= 1100 && r.y + r.height >= 990);
});

test('bobber is a play-hit target with a 45px click box around the 25px art', () => {
  assert.match(html, /playArt\('bobber',45,'play-bobber'\),true\)/);
  assert.match(html, /\.play-bobber\{z-index:45;box-sizing:border-box;padding:10px\}/);
  assert.match(html, /\.play-hit\{pointer-events:auto!important/);
});
