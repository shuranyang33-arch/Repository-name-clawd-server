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
test('换动作顺着接，走停之间不闪；晃手机能选不再提示', () => { assert.match(m, /e\._bl=e\.animate\(\[\{transform:from\}/); assert.match(m, /wall-\(a\.ml\|\|0\)<420/); assert.match(m, /L3\('不再提示'/); assert.match(m, /p==='denied'&&v!==2/); for (const g of ['leap', 'rollR', 'rollL', 'run', 'runL', 'amble', 'peek']) assert.match(m, new RegExp('\\n  ' + g + ':\\[')); });
test('我和客人共用近大远小，站的时候挑空位', () => { assert.match(m, /style\.scale=depZ\(a\.d\)/); assert.match(m, /z=depZ\(RO\.d\)/); assert.match(m, /const hgW=d=>132\*depZ\(d\),meW=hgW/); assert.match(m, /spotFind\('me',meW/); });
test('领养页：会走、能试装扮，带回家的就是穿好的那身', () => {
  const i = m.indexOf("if(!ME){$('pair').hidden=false"), b = m.slice(i, m.indexOf("$('app').hidden=false", i));
  assert.ok(m.indexOf('const MV_K={') < i && m.indexOf('const OUTFIT_M={') < i && m.indexOf('const roStill=') < i, '领养页提前退出，用到的都得写在它前面');
  assert.match(b, /look=lookNow\(\);me\.look=look/); assert.match(b, /PART=\{h:HATS,x:GLASSES,s:SCARF,g:GLOVES,f:SHOES\}/); assert.match(b, /if\(document\.hidden\|\|frozen\)return/); assert.match(b, /if\(mvSoft\)g='stroll'/); assert.doesNotMatch(b, /roStill\(\)\)\{me0\.x=x/);
});
test('领养页走路不卡：位置整段交给显卡，走着不重画，半秒一次只动海浪', () => {
  assert.match(m, /if\(!me0\.w\)crab\(cv,mine,false,f\)/); assert.match(m, /f\+\+;paint\(\)\},500\)/); assert.match(m, /e\._go=e\.animate\(k,\{duration:ms\}\)/); assert.doesNotMatch(m, /transition:left var\(--wt/);
});
