const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

// 三语完整性（2026-12-23）：I18N 英/德词典键必须一一对应，
// 且代码里 T('中文') 的每句都必须在英/德词典里有译文，
// 不然英文/德文用户会看到中文原文（T 查不到就原样返回）。
function extractObj(s, i) {
  let d = 0, q = null, esc = false;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (q) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '{') d++;
    else if (c === '}') { d--; if (!d) return s.slice(i, j + 1); }
  }
  throw new Error('unbalanced object');
}
function dicts(file) {
  const s = fs.readFileSync(path.join(root, file), 'utf8');
  const out = { en: {}, de: {} };
  const i = s.indexOf('I18N=');
  const init = eval('(' + extractObj(s, s.indexOf('{', i)) + ')');
  Object.assign(out.en, init.en || {});
  Object.assign(out.de, init.de || {});
  const re = /Object\.assign\(I18N\.(en|de),/g;
  let m;
  while ((m = re.exec(s))) Object.assign(out[m[1]], eval('(' + extractObj(s, s.indexOf('{', m.index)) + ')'));
  return { s, out };
}
for (const file of ['clawd2/index.html', 'mobile.html']) {
  test(file + ' 英德词典键一一对应', () => {
    const { out } = dicts(file);
    const onlyEn = Object.keys(out.en).filter(k => !(k in out.de));
    const onlyDe = Object.keys(out.de).filter(k => !(k in out.en));
    assert.deepEqual(onlyEn, [], '只有英文没有德文: ' + onlyEn.join(' / '));
    assert.deepEqual(onlyDe, [], '只有德文没有英文: ' + onlyDe.join(' / '));
  });
  test(file + ' T() 中文都有英德译文', () => {
    const { s, out } = dicts(file);
    const miss = new Set();
    for (const m of s.matchAll(/(?<![\w$.])T\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1/g)) {
      const t = eval(m[1] + m[2] + m[1]);
      if (/[一-鿿]/.test(t) && (!(t in out.en) || !(t in out.de))) miss.add(t);
    }
    assert.deepEqual([...miss], [], 'T() 缺译文: ' + [...miss].join(' / '));
  });
}
