// download / tip / privacy 三页视觉统一的回归测试：
// 橘色变量、奶白纸面、深色模式变量、顶栏与语言切换写法、圆角收敛，
// 以及改样式时不许顺手改掉下载/打赏链接和版本号（与 git HEAD 对比）。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const PAGES = ['download.html', 'tip.html', 'privacy.html'];
const html = Object.fromEntries(PAGES.map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]));

function headVersion(file) {
  try {
    return execFileSync('git', ['show', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' });
  } catch {
    return null; // 没有 git 历史时跳过对比类断言
  }
}

// 页面里所有链接：href/src 属性值 + 正文/脚本里的完整 URL（下载链接在 JS 字符串里）
function links(s) {
  const out = [];
  for (const m of s.matchAll(/(?:href|src)=["']([^"']+)["']/g)) out.push(m[1]);
  for (const m of s.matchAll(/https?:\/\/[^\s"'<>\\]+/g)) out.push(m[0]);
  return out.sort();
}

test('三页橘色变量统一为 #d97757，没有旧橘 #cf6a45', () => {
  for (const f of PAGES) {
    assert.match(html[f], /--c:#d97757;/, f);
    assert.match(html[f], /<meta name="theme-color" content="#d97757">/, f);
    assert.doesNotMatch(html[f], /#cf6a45/i, f);
  }
});

test('三页 :root 变量逐字一致（奶白纸面 + 深色模式 light-dark）', () => {
  const roots = PAGES.map(f => {
    const m = html[f].match(/:root\{[^}]*\}/);
    assert.ok(m, f + ' 应有 :root 变量块');
    return m[0];
  });
  assert.equal(roots[1], roots[0]);
  assert.equal(roots[2], roots[0]);
  assert.match(roots[0], /color-scheme:light dark/);
  assert.match(roots[0], /--paper:light-dark\(#fffdf9,#1f1c25\)/); // 奶白纸面 / 深色纸面
  assert.match(roots[0], /--bg:light-dark\(#f8f4ee,#15131a\)/);
});

test('三页顶栏与语言切换样式写法一致（仅顶栏宽度随正文）', () => {
  const bars = PAGES.map(f => html[f].split('\n')
    .filter(l => /^\.(top|brand|langs)\b/.test(l) || l.startsWith('::selection')
      || (l.startsWith('@media (max-width:560px)') && l.includes('.top .in')))
    .map(l => l.replace(/max-width:\d+px/, 'max-width:W')));
  assert.ok(bars[0].length >= 10, '应抽到完整的顶栏规则');
  assert.deepEqual(bars[1], bars[0]);
  assert.deepEqual(bars[2], bars[0]);
});

test('圆角收敛：只有 14px / 999px，圆形按钮 50% 除外', () => {
  for (const f of PAGES) {
    const values = [...html[f].matchAll(/border-radius:([^;}]+)/g)].map(m => m[1].trim());
    assert.ok(values.length > 0, f);
    for (const v of values) assert.ok(['14px', '999px', '50%'].includes(v), `${f} 出现未收敛圆角 ${v}`);
  }
});

test('链接与版本号文字与 git HEAD 一致（下载/打赏链接没被顺手改掉）', (t) => {
  for (const f of PAGES) {
    const head = headVersion(f);
    if (head == null) return t.skip('无 git HEAD 可对比');
    // '/shots/' 旧轮播残片与功能卡真实截图不是下载链接，排除后比对
    const noShots = a => a.filter(u => u !== '/shots/' && !/(^|\/)shots\/[a-z0-9-]+\.jpg$/.test(u));
    // 升版时链接/文案里的版本号会整体变，归一化后比对，只守链接结构不守具体版本
    const norm = a => a.map(u => u.replace(/v?\d+\.\d+\.\d+/g, 'vX.Y.Z'));
    assert.deepEqual(norm(noShots(links(html[f]))), norm(noShots(links(head))), f + ' 链接集合变了');
    const versions = s => [...s.matchAll(/v\d+\.\d+\.\d+/g)].map(m => m[0]).sort();
    assert.equal(versions(html[f]).length, versions(head).length, f + ' 版本号出现次数变了');
  }
});

test('用户可见文案无 Clawd；卸载说明里的真实存档路径 %APPDATA%\\Clawd 保留原文', () => {
  assert.ok(html['download.html'].includes('%APPDATA%\\Clawd'));
  for (const f of PAGES) {
    const visible = html[f]
      .replace(/https?:\/\/[^\s"'<>\\]+/g, '')        // 仓库 URL 不是可见文案
      .replace(/%APPDATA%\\{1,2}Clawd/g, '');          // 真实存档文件夹名，必须保留
    assert.doesNotMatch(visible, /clawd/i, f);
  }
});

test('三页内嵌脚本都能解析（改样式没碰坏 JS）', () => {
  for (const f of PAGES) {
    const scripts = [...html[f].matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
    assert.ok(scripts.length > 0, f);
    for (const code of scripts) new vm.Script(code, { filename: f });
  }
});
