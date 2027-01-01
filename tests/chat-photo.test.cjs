// 好友聊天发图片：只有互相加了好友才能发，只有双方能取，看过 1 天、没看 7 天就删
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const a = src.indexOf("const CIMG = new PMap('cimg')"), b = src.indexOf('setInterval(() => cimgSweep(), 3600e3)');
assert.ok(a > 0 && b > a);
const A = 'aaaaaaaa1', B = 'bbbbbbbb2', C = 'cccccccc3', JPG = '/9j/' + 'A'.repeat(400), DAY = 864e5;
function make() { const ctx = { PMap: class extends Map { constructor() { super(); } }, crypto, Map, Date, Object, out: {}, saveRecord: by => by === B ? { data: { friends: { [A]: {} } } } : null };
  vm.runInNewContext(src.slice(a, b) + ';out.put=cimgPut;out.get=cimgGet;out.sweep=cimgSweep;out.m=CIMG;', ctx); return ctx.out; }
test('加了好友才能发，只有双方能看', () => { const o = make(), r = o.put(A, B, JPG, '1', 1000); assert.equal(r.ok, true); assert.match(r.img, /^[a-f0-9]{24}$/);
  assert.equal(o.put(C, B, JPG, '1', 1000).err, 'friend'); assert.equal(o.put(B, A, JPG, '1', 1000).err, 'friend');
  assert.equal(o.get(B, r.img, 2000).d, JPG); assert.equal(o.get(A, r.img, 2000).ok, true); assert.equal(o.get(C, r.img, 2000).ok, false); });
test('不是 JPG、太大的不收', () => { const o = make(); for (const d of ['<svg>', 'iVBOR' + 'A'.repeat(400), JPG + '"', null]) assert.equal(o.put(A, B, d, '1').ok, false); assert.equal(o.put(A, B, '/9j/' + 'A'.repeat(300000), '1').err, 'big'); });
test('看过 1 天删，没看 7 天删', () => { const o = make(), x = o.put(A, B, JPG, '1', 1000).img, y = o.put(A, B, JPG, '1', 1000).img; o.get(A, y, 2000); o.get(B, x, 2000);
  o.sweep(2000 + DAY - 1); assert.equal(o.m.size, 2); o.sweep(2000 + DAY); assert.equal(o.m.has(x), false); assert.equal(o.m.has(y), true); o.sweep(1000 + 7 * DAY); assert.equal(o.m.size, 0); });
test('一小时最多 40 张，总量封顶', () => { const o = make(); let n = 0; for (let i = 0; i < 50; i++) if (o.put(A, B, JPG, '1', 1000).ok) n++; assert.equal(n, 40);
  const p = make(); for (let i = 0; i < 60; i++) p.put(A, B, '/9j/' + 'A'.repeat(250000), '1', 1000 + i * 3600e3 / 30); let s = 0; for (const v of p.m.values()) s += v.d.length; assert.ok(s <= 10000000 && p.m.size > 30); });
