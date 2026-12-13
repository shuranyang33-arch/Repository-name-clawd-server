const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
const a = html.indexOf('// ===居民漂流瓶===');
const b = html.indexOf('// ===/居民漂流瓶===');
assert.ok(a > 0 && b > a, 'resident bottle block must exist');
const pa = html.indexOf('// ===广场现场===');
const pb = html.indexOf('// ===/广场现场===');

function setup(stored) {
  const saved = {};
  const ctx = vm.createContext({
    LOG_MAX: 5000,
    L3: (zh) => zh,
    store: { get: (k, d) => (k in (stored || {}) ? stored[k] : d), set: (k, v) => { saved[k] = JSON.parse(JSON.stringify(v)); return true; } },
  });
  vm.runInContext(html.slice(pa, pb) + html.slice(a, b), ctx);
  return { ctx, saved };
}
const run = (ctx, e) => vm.runInContext(e, ctx);

test('every personality used by a resident has 3 canned bottles and 3 canned replies in three languages', () => {
  const { ctx } = setup();
  const used = new Set(JSON.parse(JSON.stringify(run(ctx, 'RESIDENTS.map(r=>r.ps)'))));
  const all = JSON.parse(JSON.stringify(run(ctx, 'RB_CANNED')));
  for (const ps of used) {
    assert.ok(all[ps], 'canned lines for ' + ps);
    for (const k of ['b', 'r']) {
      assert.equal(all[ps][k].length, 3);
      for (const x of all[ps][k]) { assert.equal(x.length, 3); x.forEach(y => assert.ok(typeof y === 'string' && y.length > 0 && y.length <= 120)); }
    }
  }
});

test('canned line picks by index and never goes out of range', () => {
  const { ctx } = setup();
  assert.equal(run(ctx, 'rbCanned(6,"r",()=>0)'), '看到了。');
  assert.equal(run(ctx, 'rbCanned(0,"b",()=>0.999)'), '今天的浪花特别大，好玩！你也来广场玩呀！');
  assert.ok(run(ctx, 'rbCanned(99,"b")').length > 0, 'unknown resident falls back');
});

test('AI output is reduced to one clean short line', () => {
  const { ctx } = setup();
  assert.equal(run(ctx, 'rbClean("「今天天气真好」\\n第二行",50)'), '今天天气真好');
  assert.equal(run(ctx, 'rbClean("\\"hi there\\"",50)'), 'hi there');
  assert.equal(run(ctx, 'rbClean("x".repeat(200),40).length'), 40);
  assert.equal(run(ctx, 'rbClean(null,40)'), '');
});

test('throwing schedules a reply 3-23 minutes later, with a 70% chance and a daily cap of 6', () => {
  const { ctx, saved } = setup();
  const now = 1_000_000_000_000;
  assert.equal(run(ctx, `rbSchedule("abc123abc123","你好海","throw",1,${now},()=>0.9)`), false, 'unlucky roll: no reply');
  assert.equal(run(ctx, 'BTLRES.length'), 0);
  assert.equal(run(ctx, `rbSchedule("abc123abc123","你好海","throw",1,${now},()=>0.0)`), true);
  const due = run(ctx, 'BTLRES[0].due');
  assert.equal(due, now + 3 * 60000);
  assert.equal(run(ctx, 'BTLRES[0].ri'), 1);
  assert.equal(saved['clawd-btlres'].length, 1);
  assert.equal(run(ctx, `rbSchedule("x","hi","reply",2,${now},()=>0.999999)`), true);
  assert.ok(run(ctx, 'BTLRES[1].due') <= now + 6 * 60000, 'reply to a resident bottle is quicker');
  for (let i = 0; i < 10; i++) run(ctx, `rbSchedule("y${i}","t","reply",0,${now},()=>0.5)`);
  assert.equal(run(ctx, `rbSchedule("z","t","reply",0,${now},()=>0.5)`), false, 'daily cap reached');
  assert.ok(run(ctx, 'BTLRES.length') <= 10);
});

test('rbTake only hands out due replies, one at a time, and removes them', () => {
  const { ctx, saved } = setup();
  run(ctx, 'BTLRES.push({id:"a",text:"t",ri:0,due:100,src:"throw"},{id:"b",text:"t",ri:1,due:5000,src:"reply"})');
  assert.equal(run(ctx, 'rbTake(50)'), null);
  assert.equal(run(ctx, 'rbTake(200).id'), 'a');
  assert.equal(run(ctx, 'BTLRES.length'), 1);
  assert.equal(saved['clawd-btlres'].length, 1);
  assert.equal(run(ctx, 'rbTake(200)'), null);
});

test('damaged saved reply queue entries are dropped, counters reset each day', () => {
  const bad = setup({ 'clawd-btlres': [{ id: 'ok', text: 't', ri: 0, due: 1, src: 'throw' }, null, { id: 'x', text: 't', ri: 99, due: 1, src: 'throw' }, { id: 'y', text: 't', ri: 0, due: 'soon', src: 'throw' }, { id: 'z', text: 't', ri: 0, due: 1, src: 'hack' }] });
  assert.equal(run(bad.ctx, 'BTLRES.length'), 1);
  const old = setup({ 'clawd-rbd': { d: 'Mon Jan 01 2001', b: 6, r: 6, g: 3 } });
  assert.equal(run(old.ctx, 'rbd().b'), 0);
  assert.equal(run(old.ctx, 'rbd().r'), 0);
});

// ---------- villagers: affinity, stories, earning and buying gear ----------
test('there are 10 villagers with unique ids, 3 story chapters in 3 languages and a wish list', () => {
  const { ctx } = setup();
  const l = JSON.parse(JSON.stringify(run(ctx, 'RESIDENTS')));
  assert.equal(l.length, 10);
  assert.equal(new Set(l.map(r => r.id)).size, 10);
  for (const r of l) {
    assert.equal(r.n.length, 3);
    assert.equal(r.story.length, 3);
    r.story.forEach(c => { assert.equal(c.length, 3); c.forEach(x => assert.ok(x.length > 10)); });
    assert.ok(r.wish.length >= 3);
    assert.ok(r.rate >= 1);
    r.wish.forEach(([slot, , price]) => { assert.ok('hxsgf'.includes(slot)); assert.ok(price > 0); });
  }
});

test('every wished item exists in the page gear tables', () => {
  const { ctx } = setup();
  const wish = JSON.parse(JSON.stringify(run(ctx, 'RESIDENTS.flatMap(r=>r.wish)')));
  const tables = { h: 'HATS', x: 'GLASSES', s: 'SCARF', g: 'GLOVES', f: 'SHOES' };
  for (const [slot, key] of wish) {
    const start = html.indexOf('const ' + tables[slot] + '={');
    const end = html.indexOf('\nconst ', start + 10);
    assert.ok(start > 0 && html.slice(start, end).includes(key + ':['), slot + ':' + key + ' must exist');
  }
});

test('affinity levels and story chapters unlock at the right thresholds', () => {
  const { ctx } = setup();
  assert.equal(run(ctx, 'villLevel(0)'), 0);
  assert.equal(run(ctx, 'villLevel(10)'), 1);
  assert.equal(run(ctx, 'villLevel(59)'), 2);
  assert.equal(run(ctx, 'villLevel(60)'), 3);
  assert.equal(run(ctx, 'villLevel(100)'), 4);
  assert.equal(run(ctx, 'villChapters(0)'), 1);
  assert.equal(run(ctx, 'villChapters(25)'), 2);
  assert.equal(run(ctx, 'villChapters(60)'), 3);
});

test('affinity gains are capped per kind per day and never exceed 100', () => {
  const { ctx } = setup();
  const now = Date.now();
  assert.equal(run(ctx, `villGain(0,'hi',${now})`), 2);
  run(ctx, `villGain(0,'hi',${now})`); run(ctx, `villGain(0,'hi',${now})`);
  assert.equal(run(ctx, `villGain(0,'hi',${now})`), 0, 'fourth greeting today gives nothing');
  assert.equal(run(ctx, `vs(0,${now}).aff`), 6);
  assert.equal(run(ctx, `villGain(0,'hi',${now + 86400000})`), 2, 'new day resets the cap');
  run(ctx, 'vs(1).aff=99'); assert.equal(run(ctx, `villGain(1,'btl',${now})`), 1);
  assert.equal(run(ctx, `villGain(1,'nope',${now})`), 0);
});

test('villagers earn by the hour, buy wished items in order and look different afterwards', () => {
  const { ctx, saved } = setup();
  const t0 = 1_800_000_000_000;
  run(ctx, `villAdvance(${t0})`); // first run only starts the clock
  assert.deepEqual(JSON.parse(JSON.stringify(run(ctx, `villAdvance(${t0 + 3600000})`))), []);
  assert.equal(run(ctx, 'Object.keys(villLookSpec(0)).join()'), 'c,e,g,f', 'a new villager arrives with body colour, eye colour and a starter outfit (not bare)');
  assert.equal(run(ctx, 'RESIDENTS.every((r,i)=>Object.keys(r.base||{}).length>0&&villLookSpec(i).c===r.c)'), true, 'every villager has a starter outfit');
  const ev = JSON.parse(JSON.stringify(run(ctx, `villAdvance(${t0 + 3600000 * 14})`))); // 阿沙 earns 3/h, first wish costs 40
  assert.ok(ev.some(e => e.i === 0 && e.w[1] === 'sun'));
  assert.equal(run(ctx, 'vs(0).bought'), 1);
  assert.equal(run(ctx, 'villLookSpec(0).x'), 'sun');
  assert.ok(saved['clawd-vill'].sha.bought >= 1);
  for (let k = 2; k < 12; k++) run(ctx, `villAdvance(${t0 + 3600000 * 14 + 86400000 * k})`);
  assert.equal(run(ctx, 'vs(0).bought'), 3, 'everything bought, never more than the list');
  assert.ok(run(ctx, 'vs(0).acc') <= 999);
});

test('offline for days only counts 24 hours of pay, and damaged saved data is repaired', () => {
  const t0 = 1_800_000_000_000;
  const { ctx } = setup({ 'clawd-vill': { sha: { aff: 500, acc: 'x', bought: -4, last: t0 }, jiao: 'junk' } });
  assert.equal(run(ctx, 'vs(0).aff'), 100);
  assert.equal(run(ctx, 'vs(0).acc'), 0);
  assert.equal(run(ctx, 'vs(0).bought'), 0);
  const i = run(ctx, 'RESIDENTS.findIndex(r=>r.id==="jiao")');
  assert.equal(run(ctx, `vs(${i}).aff`), 0);
  run(ctx, `villAdvance(${t0 + 3600000 * 24 * 30})`);
  assert.equal(run(ctx, 'vs(0).bought'), 1, '24 h × 3 = 72 shells: buys the 40 one, not the next 60');
});

test('exactly six of ten villagers are on the plaza at any hour and the group rotates', () => {
  const { ctx } = setup();
  const seen = new Set();
  for (let h = 0; h < 10; h++) {
    const l = JSON.parse(JSON.stringify(run(ctx, `villOnPlaza(${h * 3600000})`)));
    assert.equal(l.length, 6); assert.equal(new Set(l).size, 6); l.forEach(i => seen.add(i));
  }
  assert.equal(seen.size, 10, 'everybody shows up sometime');
});

// ---------- residents wear outfits from your bottles ----------
const hat = { k: 'h', u: '.'.repeat(32) + 'R'.repeat(16) + '.'.repeat(208), z: 'm', n: '红帽子' };

test('only the five wearable slots are accepted, and sizes are checked', () => {
  const { ctx } = setup();
  const ok = g => run(ctx, `villGiftOK(${JSON.stringify(g)})`);
  assert.equal(ok(hat), true);
  for (const k of ['x', 's', 'g', 'f']) assert.equal(ok({ ...hat, k }), true);
  for (const k of ['b', 'u', 'e', 'd', 'q', 'v']) assert.equal(ok({ ...hat, k }), false, k + ' is not wearable');
  assert.equal(ok({ ...hat, u: '' }), false);
  assert.equal(ok({ ...hat, u: 5 }), false);
  assert.equal(ok(null), false);
  assert.equal(ok({ k: 'h', u: 'x'.repeat(60001) }), false);
});

test('a villager wears a gifted outfit for three days, then goes back to their own look', () => {
  const { ctx, saved } = setup();
  const now = 1_800_000_000_000;
  run(ctx, `vs(0,${now}).bought=1`);
  assert.equal(run(ctx, 'villLookSpec(0).x'), 'sun', 'bought glasses show before');
  run(ctx, `vs(0,${now}).bought=0`);
  assert.equal(run(ctx, `villWear(0,${JSON.stringify(hat)},${now})`), true);
  const spec = JSON.parse(JSON.stringify(run(ctx, `(()=>{const o=vs(0,${now});return {w:o.worn,until:o.worn.until}})()`)));
  assert.equal(spec.until, now + 3 * 86400000);
  assert.equal(saved['clawd-vill'].sha.worn.n, '红帽子');
  assert.equal(run(ctx, 'villLookSpec(0).cx.h'), hat.u);
  assert.equal(run(ctx, 'villLookSpec(0).cxZ.h'), 'm');
  assert.equal(run(ctx, `vs(0,${now + 2 * 86400000}).worn.n`), '红帽子', 'still worn after two days');
  assert.equal(run(ctx, `vs(0,${now + 4 * 86400000}).worn`), undefined, 'gone after four days');
  assert.equal(run(ctx, 'villLookSpec(0).cx'), undefined);
});

test('a worn outfit replaces what the villager bought for that slot, and only one outfit at a time', () => {
  const { ctx } = setup();
  const now = Date.now();
  run(ctx, `vs(0,${now}).bought=3`); // 阿沙's glasses 'x', scarf 's', gloves 'f'
  assert.equal(run(ctx, 'villLookSpec(0).s'), 'red');
  assert.equal(run(ctx, `villWear(0,${JSON.stringify({ ...hat, k: 's' })},${now})`), true);
  assert.equal(run(ctx, 'villLookSpec(0).s'), undefined, 'bought scarf hidden under the gift');
  assert.equal(run(ctx, 'villLookSpec(0).x'), 'sun', 'other slots untouched');
  assert.equal(run(ctx, `villWear(0,${JSON.stringify(hat)},${now})`), false, 'already wearing one');
  assert.equal(run(ctx, `villWear(1,${JSON.stringify({ ...hat, k: 'b' })},${now})`), false, 'not a wearable slot');
});

test('a scheduled reply carries the outfit only when it is valid', () => {
  const { ctx } = setup();
  const now = Date.now();
  assert.equal(run(ctx, `rbSchedule("aa","hi","throw",0,${now},()=>0,${JSON.stringify(hat)})`), true);
  assert.equal(run(ctx, 'BTLRES[0].gift.n'), '红帽子');
  assert.equal(run(ctx, `rbSchedule("bb","hi","throw",1,${now},()=>0,{k:"b",u:"zzz"})`), true);
  assert.equal(run(ctx, 'BTLRES[1].gift'), undefined);
  assert.equal(run(ctx, `rbSchedule("cc","hi","reply",1,${now},()=>0)`), true);
  assert.equal(run(ctx, 'BTLRES[2].gift'), undefined);
});

test('damaged saved outfits are dropped on load', () => {
  const t0 = Date.now();
  const { ctx } = setup({
    'clawd-vill': { sha: { worn: { k: 'b', u: 'x', until: t0 + 1e9 } }, lang: { worn: { ...hat, until: t0 - 1 } }, chao: { worn: { ...hat, z: 'huge', until: t0 + 1e9 } } },
    'clawd-btlres': [{ id: 'ok', text: 't', ri: 0, due: 1, src: 'throw', gift: hat }, { id: 'bad', text: 't', ri: 0, due: 1, src: 'throw', gift: { k: 'q', u: 'x' } }],
  });
  assert.equal(run(ctx, 'vs(0).worn'), undefined);
  assert.equal(run(ctx, 'vs(1).worn'), undefined, 'expired');
  assert.equal(run(ctx, 'vs(2).worn.z'), 'm', 'unknown size falls back to m');
  assert.equal(run(ctx, 'BTLRES.length'), 1);
});
