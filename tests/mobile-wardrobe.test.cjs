// 手机衣柜和电脑一样：自己画的、电脑上画的、大家画的（2027-01-01 舒然）
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mob = rd('mobile.html'), desk = rd('clawd2/index.html'), server = rd('server.js');
test('手机看商店不能领走作者的收入和提醒，留给电脑', () => {
  const f = server.slice(server.indexOf("m.t === 'shopList'"), server.indexOf("m.t === 'shopList'") + 900);
  for (const k of ['SHOP_N', 'SHOP_E', 'PROP_N']) assert.match(f, new RegExp("!c\\.mob && " + k + "\\.get\\(by\\)"));
});
test('电脑作品抄给手机：只认自己身份、手机不能写', () => {
  const f = server.slice(server.indexOf("m.t === 'deskArts'"), server.indexOf("m.t === 'mobBackup' || m.t === 'mobGet'"));
  assert.ok(f.indexOf('if (c.mob) return send') < f.indexOf('DART.set(by')); assert.match(f, /itemOK\(x\.k/); assert.match(f, /DART_MAX/);
  assert.match(desk, /srvSaveTick\(\);deskArtsPush\(\)/);
});
test('上传存档途中又改的，不能当成已经存好', async () => {
  const a = mob.indexOf('async function svFlush(){'), code = mob.slice(a, mob.indexOf('async function svPull(){', a));
  const got = []; const ctx = vm.createContext({ savePatch: () => null, svBusy: false, okConn: true, svPersist: 0, svReady: false, setTimeout, SV: { data: { v: 1 }, baseData: { v: 0 }, baseRev: 1, dirty: true },
    svEq: (x, y) => JSON.stringify(x) === JSON.stringify(y), svClone: x => JSON.parse(JSON.stringify(x)), svPersistLocal() {}, render() {},
    req: async m => { got.push(m.data.v); if (got.length === 1) ctx.SV.data = { v: 2 }; return { ok: true, rev: got.length + 1 }; } });
  vm.runInContext(code + ';this.f=svFlush', ctx); await ctx.f();
  assert.deepEqual(got, [1, 2]); assert.equal(ctx.SV.baseData.v, 2); assert.equal(ctx.SV.dirty, false);
});
test('衣柜第一栏是角色，赶海默认在小框里', () => {
  assert.match(mob, /let wdTab='b'/); assert.match(mob, /place\(!land\.matches\);land/);
});
test('商店小图：很小、只一帧，画出来还是原来的位置和大小', () => {
  const ctx = vm.createContext({}); const a = server.indexOf('const TH_CUS'); vm.runInContext(server.slice(a, server.indexOf('const thCache', a)) + ';this.f=artThumb', ctx);
  const CUS = i => i < 8 ? 'ACDEFHIJ'[i] : String.fromCharCode(0x4000 + i - 8); let u = '@96x80e:', px = '', pal = '';
  for (let i = 0; i < 96 * 80; i++) { px += CUS(i % 300); } for (let i = 0; i < 300; i++) pal += (i * 50000 % 0xffffff).toString(16).padStart(6, '0');
  u += Array(8).fill(px).join('^') + '~' + pal; const t = ctx.f(u);
  assert.equal(t.w, 48); assert.equal(t.h, 40); assert.equal(t.f, 2); assert.equal(t.p.length, 48 * 40); assert.ok(t.c.length <= 62); assert.ok(JSON.stringify(t).length < 3000);
  const o = ctx.f('.'.repeat(255) + 'K'); assert.equal(o.w + 'x' + o.h, '16x16'); assert.equal(o.p[255], 'a'); assert.deepEqual([...o.c], ['K']);
});
