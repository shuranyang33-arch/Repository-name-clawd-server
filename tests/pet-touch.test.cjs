const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const m = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');

// 2027-01-02：每点一下先花 300ms 摆正姿势，点快了它一动不动，只有星星在冒
test('petting reacts at once, without the 300ms settle first', () => {
  assert.match(m, /const pk=n\.startsWith\('poked'\)/);
  assert.match(m, /const bl=!pk&&from/);
  assert.match(m, /RO\.until=Date\.now\(\)\+1500;prIn\(\);/);
  assert.match(m, /const grEnd=\(\)=>\{clearTimeout\(grT\);prOut\(\);/);
});
