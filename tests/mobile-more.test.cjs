// 手机搬电脑的功能（2027-01-01 舒然：希望手机上有电脑上的所有功能）
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mob = rd('mobile.html'), desk = rd('clawd2/index.html'), server = rd('server.js');
test('有电脑的人，礼物、收入、回信留给电脑，手机不抢', () => {
  assert.match(server, /const phoneSolo = c => !!c\.mob && .*born === 'phone' && !.*x\.by === c\.by && !x\.mob/);
  assert.match(server, /if \(c\.mob\) \{ if \(!phoneSolo\(c\)/); assert.match(server, /phoneSolo\(c\) \? SHOP_E\.get\(by\) : null/);
  assert.match(server, /if \(l\.length && \(!c\.mob \|\| phoneSolo\(c\)\)\) BTL_R\.delete\(by\)/);
  assert.match(mob, /async function soloPull\(\)\{if\(soloB\|\|!okConn\|\|!BORN\(\)\|\|deskPeer\(\)/);
});
test('价钱和次数和电脑一样', () => {
  const dj = [...desk.slice(desk.indexOf('const JOBS=['), desk.indexOf('];', desk.indexOf('const JOBS=['))).matchAll(/\],(\d),(\d)\]/g)].map(m => m[1] + '-' + m[2]);
  const mj = [...mob.slice(mob.indexOf('const JOBS_M=['), mob.indexOf(',JOB_MAX=')).matchAll(/',(\d),(\d)\]/g)].map(m => m[1] + '-' + m[2]);
  assert.deepEqual(mj, dj); assert.match(desk, /LIFE_MAX=5/); assert.match(mob, /JOB_MAX=5/); assert.match(desk, /BTL_COST=2/); assert.match(mob, /x\.manual\?2:0/);
});
test('同一份礼物只进账一次', () => { const f = mob.slice(mob.indexOf('async function takeGift('), mob.indexOf('/* ---- 漂流瓶 ---- */')); assert.ok(f.indexOf('rc.includes(x.rid)') < f.indexOf('svMutate')); assert.match(f, /h\.giftReceipts=\[/); });
test('别人送的、用码换的作品不能当自己的上架', () => { assert.match(mob, /MOBILE_ARTS\.find\(x=>x\.k===wdTab/); assert.doesNotMatch(mob, /listArt\(.*GOTS/); });
