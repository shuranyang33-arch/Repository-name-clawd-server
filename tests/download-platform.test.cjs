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
      hidden: false, children: [], classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
      append(...children) { this.children.push(...children); },
      appendChild(child) { this.children.push(child); },
      insertAdjacentHTML(_, text) { this.innerHTML = (this.innerHTML || '') + text; }
    };
  }
  for (const id of ['other', 'portable', 'dl', 'dlmac', 'dllinux', 'dlrow', 'play', 'mplay', 'send', 'note', 'meta', 'mac-install', 'mac-instructions', 'mac-install-title', 'windows-install', 'windows-install-title', 'cn', 'cnline']) {
    elements[id] = element();
  }
  elements['mac-install'].hidden = true;
  const context = {
    document: { getElementById: id => elements[id], createElement: element },
    navigator: { userAgent, maxTouchPoints }, location: { origin: 'https://example.test', search: '' }, URLSearchParams,
    LANG: language
  };
  vm.createContext(context);
  vm.runInContext(translations.replace('const L10N=', 'var L10N='), context);
  context.D = context.L10N[language];
  vm.runInContext(deviceScript, context);
  return elements;
}

test('Mac visitors see both download buttons and both install guides, Mac emphasized', () => {
  const el = render('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'de');
  assert.equal(el['windows-install'].hidden, false);
  assert.equal(el['mac-install'].hidden, false);
  assert.equal(el['mac-install-title'].textContent, 'Installation auf dem Mac');
  assert.equal(el.dl.hidden, false);
  assert.equal(el.dlmac.hidden, false);
  assert.equal(el.dl.classList.contains('ghost'), true);
  assert.equal(el.dlmac.classList.contains('ghost'), false);
  assert.equal(el['mac-instructions'].children.length, 3);
  assert.match(html, /id="dlmac"[^>]*href="https:\/\/dl\.xiaoqian\.app\/xiaoqian-mac\.zip"/);
});

test('Mac download and displayed version match in all three languages', () => {
  for (const language of ['zh', 'en', 'de']) {
    const el = render('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', language);
    assert.match(html, /id="dlmac"[^>]*dl\.xiaoqian\.app\/xiaoqian-mac\.zip/);
    assert.match(translations, /metaBoth:'[^']*v1\.3\.22/);
  }
});

test('phone visitors can find instructions for both computers', () => {
  const el = render('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 'zh');
  assert.equal(el.dlrow.hidden, true);
  assert.equal(el.send.hidden, false);
  assert.equal(el.play.hidden, false); // 手机能直接玩，不再劝人去找电脑
  assert.match(html, /id="play" href="\/m"/);
  assert.equal(el['windows-install'].hidden, false);
  assert.equal(el['mac-install'].hidden, false);
  assert.equal(el['windows-install-title'].textContent, 'Windows 怎么装');
  assert.equal(el['mac-install-title'].textContent, 'Mac 怎么装');
});

test('Windows keeps its installer and Linux gets AppImage emphasized', () => {
  const windows = render('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
  assert.equal(windows.dl.hidden, false);
  assert.equal(windows.dlmac.hidden, false);
  assert.equal(windows['mac-install'].hidden, false);
  assert.equal(windows.cn.hidden, false); // 国内直链已实测，放出按钮
  assert.match(windows.portable.innerHTML, /Portable version · just unzip and run/); assert.match(windows.portable.innerHTML, /dl\.xiaoqian\.app\/xiaoqian-win\.zip/); assert.match(windows.portable.innerHTML, /v1\.3\.22/); // 免安装 dl 包已更新到 1.3.22
  const linux = render('Mozilla/5.0 (X11; Linux x86_64)');
  assert.equal(linux.dlrow.hidden, false);
  assert.equal(linux.dl.classList.contains('ghost'), true);
  assert.equal(linux.dllinux.classList.contains('ghost'), false);
  assert.equal(linux.note.hidden, false);
});

test('Main button dl direct link v1.3.22, backup GitHub v1.3.22', () => {
  assert.match(html, /<a class="dl" id="dl"[^>]*href="https:\/\/dl\.xiaoqian\.app\/xiaoqian-setup-1\.3\.22\.exe">/); // dl 1.3.22 包已传齐，主按钮指直链
  assert.doesNotMatch(html, /v1\.3\.5/);
  assert.match(html, /id="dllinux"[^>]*href="https:\/\/dl\.xiaoqian\.app\/xiaoqian-linux-1\.3\.22\.AppImage"/); // Linux dl 1.3.22 包已传齐
  assert.doesNotMatch(html, /1\.3\.19/); assert.doesNotMatch(html, /1\.3\.20/);
  assert.match(html, /<a class="cn" id="cn"[^>]*href="https:\/\/github\.com\/shuranyang33-arch\/Repository-name-clawd-server\/releases\/download\/v1\.3\.22\/xiaoqian-setup\.exe">备用下载 v1\.3\.22（GitHub）<\/a>/);
  for (const ua of ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'Mozilla/5.0 (X11; Linux x86_64)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)']) assert.equal(render(ua).cn.hidden, false);
  assert.match(translations, /cn:'Backup download v1\.3\.22 \(GitHub\)'/);
  assert.match(translations, /cn:'Backup-Download v1\.3\.22 \(GitHub\)'/);
});

test('feedback email address is written out and clickable', () => {
  assert.match(html, /id="mailaddr" href="mailto:shuranyang33@gmail\.com">shuranyang33@gmail\.com</);
});

test('screenshot alt text in all three languages, hero crab strolls', () => {
  assert.doesNotMatch(html, /<img data-shot="[a-z]+" alt=""/);
  assert.match(html, /alt="Private chat with Xiaoqian, real screenshot"/);
  assert.match(html, /alt="Muschelstraße, echter Screenshot"/);
  assert.match(html, /@keyframes stroll/);
});

test('server swaps download head by ?lang= for share previews', () => {
  const srv = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(srv, /downloadLang\(b, lang\)/);
  assert.match(srv, /eine kleine Desktop-Krabbe, die Freunde besucht/);
  assert.match(srv, /a little desktop crab that visits friends/);
});

test('hero interactive dress-up with original outfits, trilingual', () => {
  for (const k of ['top','bow','beanie','frog','sun','scarf']) assert.match(html, new RegExp(`data-wear="${k}"`));
  assert.match(html, /aria-pressed="false"/);
  assert.match(html, /Tap one to dress it up/);
  assert.match(html, /Tippe eins an/);
  assert.match(html, /点一件，给它穿上/);
});
