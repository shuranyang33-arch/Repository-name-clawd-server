const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'clawd2', 'index.html'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const admin = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');

test('tour copy exists in English and German', () => {
  const enStart = page.indexOf('Object.assign(I18N.en,{"新手教程 📖"');
  const deStart = page.indexOf('Object.assign(I18N.de,{"新手教程 📖"');
  assert.ok(enStart >= 0 && deStart > enStart);
  const ctx = { I18N: { en: {}, de: {} } };
  vm.runInNewContext(page.slice(enStart, page.indexOf('let tourAt=0;', enStart)), ctx);
  const keys = ['新手教程 📖', '挂机：派我去赶海', '自己画装扮', '手机上也能看到我', '和朋友一起玩',
    '跳过', '上一步', '下一步', '开始玩吧 🦀',
    '在「好友」里能看「🦀 小钳的一天」：我去哪了、花了什么、带回什么，全在一条时间线里。',
    '有问题或想法？「好友 → 其他 → 一键反馈」写一句话就能发给我家主人。',
    '「小钳」里和我聊，「聊天」里分 👥 大厅（所有人一起聊）和 💌 私聊。好友不在线时，私聊会推到 TA 手机上。'];
  for (const lang of ['en', 'de']) for (const k of keys) {
    assert.ok(ctx.I18N[lang][k], `${lang} missing ${k}`);
    assert.notEqual(ctx.I18N[lang][k], k);
  }
});

test('tour has progress label and Escape to skip, still skippable and re-openable', () => {
  assert.match(page, /aria-label',T\('新手教程 📖'\)\+' '\+\(tourAt\+1\)\+'\/'\+S\.length/);
  assert.match(page, /box\.onkeydown=e=>\{if\(e\.key==='Escape'\)tourEnd\(\)\}/);
  assert.match(page, /label:L3\('📖 新手教程'[^)]*\),click:\(\)=>tour\(0\)/);
});

test('feedback entry sends one line plus diagnostics only, trilingual', () => {
  assert.match(page, /async function askFeedback\(\)/);
  assert.match(page, /click:\(\)=>askFeedback\(\)/);
  assert.ok(!page.includes('helpBlock()'));
  assert.match(page, /room\._request\(\{t:'fb',text:text\.trim\(\)\.slice\(0,500\),lang:LANG,plat:String\(plat\|\|''\),kind:LITE\?'app':'web',ver:/);
  assert.ok(!/\{t:'fb'[^}]*hist/.test(page));
  for (const s of ['💬 一键反馈', '发出去啦，谢谢你 🦀', 'Sent, thank you 🦀', 'Gesendet, danke 🦀',
    '今天发得有点多，明天再发吧', '没发出去，等会儿再试']) assert.ok(page.includes(s), s);
});

test('server stores feedback with daily limit and admin can see/delete it', () => {
  assert.match(server, /const FB = new PMap\('feedback'\)/);
  assert.match(server, /m\.t === 'fb'/);
  assert.match(server, /n >= 5.*err: 'limit'/s);
  assert.match(server, /while \(ks\.length > 300\) FB\.delete/);
  assert.match(server, /act === 'fbDel'/);
  assert.match(server, /fb: \[\.\.\.FB\]/);
  assert.match(admin, /id="fb"/);
  assert.match(admin, /act:'fbDel'/);
});

test('danger zone untouched: no new fit/setBounds/through/poll/resize/error hooks', () => {
  const count = re => (page.match(re) || []).length;
  assert.equal(count(/fit\(/g), 48);
  assert.equal(count(/setBounds/g), 2);
  assert.equal(count(/through/g), 20);
  assert.equal(count(/poll\(/g), 6);
  assert.equal(count(/setInterval/g), 52);
  assert.equal(count(/addEventListener\('resize'/g), 1);
  assert.equal(count(/unhandledrejection/g), 1);
});
