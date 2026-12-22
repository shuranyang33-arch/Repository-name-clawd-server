const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'app/main.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'clawd2/index.html'), 'utf8');

test('shell streams app update and reports progress', () => {
  assert.match(main, /r\.body\.getReader\(\)/);assert.match(main,/createWriteStream/);assert.doesNotMatch(main,/Buffer\.concat\(chunks\)/);
  assert.match(main, /tellProg\(m\.appv, got, m\.size\)/);
  assert.match(main, /tellProg\(m\.appv, 0, m\.size, 'dl', true\)/);
  assert.match(main, /'unzip'/);
  assert.match(main, /progErr/);
  assert.match(main, /now - progAt < 500/); // throttled
});
test('page shows progress pill, trilingual, no pointer capture', () => {
  assert.match(page, /function updProg\(d\)/);
  assert.match(page, /正在下载新版本/);
  assert.match(page, /Downloading the new version/);
  assert.match(page, /Neue Version wird geladen/);
  assert.match(page, /#updprog\{[^}]*pointer-events:none/);
  assert.match(page, /d\?\.prog\)\{updProg\(d\.prog\)/);
  assert.match(page, /updProgHide\(\);liteAskApp\(\)/);
});
test('version prepared 1.3.21 / APPV 151', () => {
  assert.match(main, /const APPV = 151/);
  for (const f of ['app/package.json', 'app/installer/package.json'])
    assert.match(fs.readFileSync(path.join(root, f), 'utf8'), /1\.3\.21/, f);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'app/preload.js'), 'utf8'), /version: '\d+\.\d+\.\d+'/);
});
