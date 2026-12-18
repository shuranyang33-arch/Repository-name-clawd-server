const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'download.html'), 'utf8');
const translations = html.slice(html.indexOf('const L10N='), html.indexOf('\nconst LANG='));
const start = html.indexOf('// 根据设备显示对应的下载和安装说明');
const end = html.indexOf('// 截图轮播', start);
assert.ok(start >= 0 && end > start);
const deviceScript = html.slice(start, end);

function render(userAgent, language = 'en', maxTouchPoints = 0) {
  const elements = {};
  function element() {
    return {
      hidden: false, children: [],
      append(...children) { this.children.push(...children); },
      appendChild(child) { this.children.push(child); },
      insertAdjacentHTML(_, text) { this.innerHTML = (this.innerHTML || '') + text; }
    };
  }
  for (const id of ['other', 'dl', 'send', 'note', 'meta', 'mac-install', 'mac-instructions', 'mac-install-title', 'windows-install', 'windows-install-title', 'cn']) {
    elements[id] = element();
  }
  elements['mac-install'].hidden = true;
  elements.cn.hidden = true;
  const context = {
    document: { getElementById: id => elements[id], createElement: element },
    navigator: { userAgent, maxTouchPoints }, location: { origin: 'https://example.test' },
    LANG: language
  };
  vm.createContext(context);
  vm.runInContext(translations.replace('const L10N=', 'var L10N='), context);
  context.D = context.L10N[language];
  vm.runInContext(deviceScript, context);
  return elements;
}

test('Mac visitors see Mac instructions instead of Windows instructions', () => {
  const el = render('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'de');
  assert.equal(el['windows-install'].hidden, true);
  assert.equal(el['mac-install'].hidden, false);
  assert.equal(el['mac-install-title'].textContent, 'Installation auf dem Mac');
  assert.match(el.dl.href, /xiaoqian-mac\.zip$/);
  assert.equal(el['mac-instructions'].children.length, 3);
});

test('Mac download and displayed version match in all three languages', () => {
  for (const language of ['zh', 'en', 'de']) {
    const el = render('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', language);
    assert.match(el.dl.href, /v1\.3\.16\/xiaoqian-mac\.zip$/);
    assert.match(el.meta.textContent, /v1\.3\.16/);
  }
});

test('phone visitors can find instructions for both computers', () => {
  const el = render('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 'zh');
  assert.equal(el.dl.hidden, true);
  assert.equal(el.send.hidden, false);
  assert.equal(el['windows-install'].hidden, false);
  assert.equal(el['mac-install'].hidden, false);
  assert.equal(el['windows-install-title'].textContent, 'Windows 怎么装');
  assert.equal(el['mac-install-title'].textContent, 'Mac 怎么装');
});

test('Windows keeps its installer and Linux does not offer a Windows download', () => {
  const windows = render('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
  assert.equal(windows.dl.hidden, false);
  assert.equal(windows['mac-install'].hidden, true);
  assert.equal(windows.cn.hidden, false);
  assert.match(windows.other.children[0].href, /v1\.3\.16\/xiaoqian-win\.zip$/);
  const linux = render('Mozilla/5.0 (X11; Linux x86_64)');
  assert.equal(linux.dl.hidden, true);
  assert.equal(linux.meta.hidden, true);
  assert.equal(linux.note.hidden, false);
});

test('China mirror link: Windows only, points at the real Gitee file, GitHub stays the default', () => {
  assert.match(html, /<a class="cn" id="cn"[^>]*href="https:\/\/gitee\.com\/XIAOQIANhome\/xiaoqian-download\/releases\/download\/v1\.3\.5\/xiaoqian-setup\.exe" hidden>/);
  assert.match(html, /<a class="dl" id="dl"[^>]*href="https:\/\/github\.com\/[^"]*\/v1\.3\.16\/xiaoqian-setup\.exe"/);
  for (const ua of ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'Mozilla/5.0 (X11; Linux x86_64)']) assert.equal(render(ua).cn.hidden, true);
  assert.match(translations, /cn:'Slow download in China\?/);
  assert.match(translations, /cn:'In China zu langsam\?/);
});
