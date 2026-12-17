const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const me = css.match(/#me\{([^}]*)\}/)[1];

test('my crab on mobile is clearly bigger than the old 88px, display and touch area together', () => {
  const m = me.match(/width:min\((\d+)vw,(\d+)px\);height:min\((\d+)vw,(\d+)px\)/);
  assert.ok(m, me);
  assert.equal(m[1], m[3]); // square
  assert.equal(m[2], m[4]);
  assert.ok(+m[2] >= 140, 'cap ' + m[2]); // ~1.6x the old 88px
  assert.ok(+m[1] >= 38 && +m[1] <= 46, 'vw ' + m[1]); // big, but leaves room for name/status on narrow phones
  assert.ok(!/margin:-/.test(me)); // no negative-margin shrink of the touch area
  assert.match(me, /touch-action:manipulation/);
  assert.match(me, /background:var\(--soft\)/); // visible petting stage, follows dark mode
  assert.match(me, /border-radius:14px/);
});

test('petting stays reachable: labelled, keyboard operable, reduced motion respected', () => {
  assert.match(html, /<canvas id="me"[^>]*role="button" tabindex="0" aria-label="摸摸它"/);
  assert.match(html, /meCv\.onkeydown/);
  assert.match(html, /meCv\.onclick/); // same pet handler / protocol as before
  assert.match(css, /#me\{transition:none\}#me\.hop\{transform:none\}/);
  const header = html.slice(html.indexOf('<header>'), html.indexOf('</header>'));
  assert.ok(!/clawd/i.test(header));
});
