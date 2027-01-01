const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// 画得很细的大图以前会因为一份装不下被悄悄跳过，手机上永远看不到
test('computer art is split into batches instead of being dropped', () => {
  const desk = read('clawd2/index.html'), src = desk.slice(desk.indexOf('async function deskArtsPush()'), desk.indexOf('deskArtH=all}'));
  assert.match(src, /P\.find\(x=>x\.l\.length<200&&x\.n\+c<=480000\)/);
  assert.match(src, /p<P\.length/);
  const server = read('server.js'), max = +server.match(/DART_MAX = (\d+)/)[1], parts = +server.match(/DART_PARTS = (\d+)/)[1];
  assert.ok(max > 480000); assert.equal(parts, 8);
  // 一张图的体积上限（96x80、24 帧、满调色板）必须装得进一批
  assert.ok(96 * 80 * 24 + 23 + 17281 * 6 + 300 < 480000);
  assert.match(read('mobile.html'), /t:'deskArts',p,h:dartP\[p\]/);
});
