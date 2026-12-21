const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const a = html.indexOf('// ===沙滩现场===');
const b = html.indexOf('// ===/沙滩现场===');
assert.ok(a > 0 && b > a, 'plaza live helpers must exist');

function setup(stored, lang = 0) {
  const saved = {};
  const ctx = vm.createContext({
    LOG_MAX: 5000,
    L3: (...a) => a[lang],
    store: { get: (k, d) => (k in (stored || {}) ? stored[k] : d), set: (k, v) => { saved[k] = v; return true; } },
  });
  vm.runInContext(html.slice(a, b), ctx);
  return { ctx, saved };
}
const get = (ctx, e) => vm.runInContext(e, ctx);

test('postcards are stored newest first and saved, with no 40-item limit', () => {
  const { ctx, saved } = setup();
  for (let i = 0; i < 45; i++) vm.runInContext(`plazaLogAdd('pal','第${i}次\\n遇到了小钳')`, ctx);
  assert.equal(get(ctx, 'PLAZALOG.length'), 45, 'older postcards are kept, not dropped');
  assert.equal(get(ctx, 'PLAZALOG[0].t'), '第44次 · 遇到了小钳');
  assert.equal(get(ctx, 'PLAZALOG[44].t'), '第0次 · 遇到了小钳');
  assert.equal(saved['clawd-plazalog'].length, 45);
  vm.runInContext(`plazaLogAdd('pal','   ')`, ctx);
  assert.equal(get(ctx, 'PLAZALOG.length'), 45, 'blank text is ignored');
  vm.runInContext(`plazaLogAdd('pal','x'.repeat(500))`, ctx);
  assert.equal(get(ctx, 'PLAZALOG[0].t.length'), 140);
});

test('damaged saved postcards are dropped on load', () => {
  const { ctx } = setup({ 'clawd-plazalog': [{ t: 'ok', at: 1 }, null, { t: 5, at: 2 }, { t: 'no time' }, 'x'] });
  assert.equal(get(ctx, 'PLAZALOG.length'), 1);
  const bad = setup({ 'clawd-plazalog': { not: 'array' } });
  assert.equal(get(bad.ctx, 'PLAZALOG.length'), 0);
});

test('relative time reads naturally', () => {
  const { ctx } = setup();
  const now = 1_000_000_000_000;
  assert.equal(get(ctx, `plazaAgo(${now - 5_000},${now})`), '刚刚');
  assert.equal(get(ctx, `plazaAgo(${now - 5 * 60_000},${now})`), '5 分钟前');
  assert.equal(get(ctx, `plazaAgo(${now - 3 * 3600_000},${now})`), '3 小时前');
  assert.equal(get(ctx, `plazaAgo(${now - 2 * 86400_000},${now})`), '2 天前');
  assert.equal(get(ctx, `plazaAgo(${now + 9_000},${now})`), '刚刚', 'clock skew never shows a negative time');
});

test('crabs are spread evenly across the scene in two rows', () => {
  const { ctx } = setup();
  const one = JSON.parse(JSON.stringify(get(ctx, 'plazaSlots(1)')));
  assert.deepEqual(one, [{ x: 50, row: 0 }]);
  const five = JSON.parse(JSON.stringify(get(ctx, 'plazaSlots(5)')));
  assert.equal(five.length, 5);
  assert.equal(five[0].x, 12);
  assert.equal(five[4].x, 88);
  assert.deepEqual(five.map(x => x.row), [0, 1, 0, 1, 0]);
  assert.ok(five.every((s, i) => i === 0 || s.x > five[i - 1].x));
});

test('there are ten residents with a personality that exists in the page', () => {
  const { ctx } = setup();
  const ids = JSON.parse(JSON.stringify(get(ctx, 'RESIDENTS.map(r=>[r.id,r.ps])')));
  assert.equal(ids.length, 10);
  for (const [, ps] of ids) assert.ok(new RegExp(`\\b${ps}:\\{n:T\\(`).test(html), 'personality ' + ps + ' exists');
});

test('a friend without a beach record is never shown as not met yet', () => {
  const { ctx } = setup();
  assert.equal(get(ctx, 'plazaMetText(undefined,true)'), '', 'friend added outside the beach: no contradictory label');
  assert.equal(get(ctx, 'plazaMetText({n:0},true)'), '');
  assert.equal(get(ctx, 'plazaMetText(undefined,false)'), '还没见过', 'stranger still reads not met yet');
  assert.equal(get(ctx, 'plazaMetText({n:3},true)'), '见过 3 次', 'beach count still shows for friends met there');
  assert.equal(get(ctx, 'plazaMetText({n:3},false)'), '见过 3 次');
  assert.ok(html.includes('plazaMetText(o,!!FRIENDS[p.by])'), 'beach-live detail card uses the friend-aware label');
});

test('met label is consistent in English and German', () => {
  const en = setup(null, 1).ctx;
  assert.equal(get(en, 'plazaMetText(undefined,true)'), '');
  assert.equal(get(en, 'plazaMetText(undefined,false)'), 'not met yet');
  assert.equal(get(en, 'plazaMetText({n:2},true)'), 'met 2×');
  const de = setup(null, 2).ctx;
  assert.equal(get(de, 'plazaMetText(undefined,true)'), '');
  assert.equal(get(de, 'plazaMetText(undefined,false)'), 'noch nicht getroffen');
  assert.equal(get(de, 'plazaMetText({n:2},true)'), 'schon 2× getroffen');
});
