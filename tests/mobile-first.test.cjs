/* 2027-01-01 小鲨试玩后的修改：首页能直接聊天、首屏不空白、教人放到主屏幕和存找回链接 */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const m = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
test('首页右上角能直接和小钳聊天', () => { assert.match(m, /<button id="chB"/); assert.match(m, /c\.onclick=\(\)=>\{chHome=1;chatSub='dm';setTab\('ch'\)\}/); });
test('领养后只加载一次，脚本读完前就有海滩和它', () => {
  assert.doesNotMatch(m, /location\.replace\('\/m'\)/); assert.ok(m.indexOf("localStorage.getItem('m-boot')") < m.indexOf('const ls='));
  for (const k of ['day', 'dusk', 'night']) assert.match(m, new RegExp('data-sea0=' + k + '\\] header\\{background:linear-gradient')); assert.match(m, /<span id="conn"><\/span>/);
});
test('第一次喂完弹一次主屏幕卡片，已经在主屏幕的不弹', () => { assert.match(m, /!BORN\(\)\|\|atHome\(\)\|\|ls\.get\('homeCard',0\)/); assert.match(m, /r\.top\+20\);homeCard\(\)/); assert.match(m, /保存找回链接/); });
test('弹窗都有 ×；买不起时写明含手续费', () => { assert.match(m, /el\('button','shx','×'\)/); assert.match(m, /连手续费要/); });
