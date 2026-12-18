const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

// Regression guard (2026-12-18): one missing ')' in mobile.html killed the
// whole inline script, so the phone page sat on "连接中…" all day and its
// auto-update check never ran. Compile (never execute) every inline JS
// block of every shipped page so a syntax error fails tests, not users.
const pages = ['mobile.html', 'clawd2/index.html', 'download.html', 'admin.html', 'tip.html', 'privacy.html'];

function inlineJs(html) {
  const out = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[1];
    if (/\bsrc\s*=/.test(attrs)) continue;
    const type = (attrs.match(/\btype\s*=\s*["']([^"']*)["']/) || [])[1] || '';
    if (type && !/(?:java|ecma)script|module/.test(type)) continue; // e.g. application/json manifest
    out.push(m[2]);
  }
  return out;
}

for (const page of pages) {
  test(`inline scripts parse: ${page}`, () => {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const scripts = inlineJs(html);
    assert.ok(scripts.length > 0, `${page} should have inline JS`);
    scripts.forEach((code, i) => {
      assert.doesNotThrow(
        () => new vm.Script(code, { filename: `${page}#script${i}` }),
        `${page} script ${i} must parse`,
      );
    });
  });
}
