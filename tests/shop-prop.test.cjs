const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// 二创：拥有原版才能改了投给原作者；作者允许后可分享到商店，拥有原版才可使用。
const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const a = server.indexOf("} else if (m.t === 'shopPropSubmit'");
const b = server.indexOf("} else if (m.t === 'pushReg')", a);
assert.ok(a > 0 && b > a);
const handler = server.slice(a, b).replace(/^} else /, '') + '}';

function make(by) {
  const sent = [];
  const SHOP = new Map([['orig1', { n: '原作', k: 'u', u: 'ORIG', z: 'm', by: 'author123', nick: '作者', p: 30 }]]);
  const SHOP_O = new Map([['buyer123', ['orig1']]]);
  const PROP = new Map(), PROP_N = new Map();
  const ctx = vm.createContext({
    sent, SHOP, SHOP_O, PROP, PROP_N, console,
    crypto: require('node:crypto'),
    itemOK: (k, u) => k === 'u' && typeof u === 'string' && u.length > 2,
    itemMetaOK: () => true,
    btlName: n => String(n || '').trim().slice(0, 12),
    BAD: /坏词/,
    seaKey: (k, u) => k + ':' + u,
    shopFind: (coll, k, u) => [...coll].find(([, v]) => v.k === k && v.u === u)?.[0],
    shopP: v => Math.max(0, Math.floor(Number(v?.p) || 0)),
    giftNotify() {}, gifts: [],
    giftPushSafe: async (to, x) => { ctx.gifts.push({ to, x }); },
    send: (ws, m) => sent.push(m),
  });
  vm.runInContext(`
    const ws={}, c={mob:false,presence:{nick:'买家'}};
    let by=${JSON.stringify(by)};
    const propRate=new Map();
    globalThis.handle=m=>{${handler}};
    globalThis.setBy=v=>{by=v};`, ctx);
  return { handle: m => { ctx.handle(m); return sent[sent.length - 1]; }, sent, SHOP, SHOP_O, PROP, PROP_N, gifts: ctx.gifts, setBy: ctx.setBy };
}

test('买家二创投给原作者，作者允许后免费分享到商店、需原版才可使用', async () => {
  const m = make('buyer123');
  const r = m.handle({ t: 'shopPropSubmit', id: 1, id2: 'orig1', n: '改版', k: 'u', u: 'NEWU', z: 'm' });
  assert.equal(r.ok, true);
  assert.equal(m.PROP.get('author123').length, 1);
  m.setBy('author123');
  const list = m.handle({ t: 'shopPropList', id: 2 });
  assert.equal(list.l.length, 1);
  assert.equal(list.l[0].origN, '原作');
  assert.equal(list.l[0].from, '买家');
  const decided = m.handle({ t: 'shopPropDecide', id: 3, id2: list.l[0].id, ok: 1 });
  assert.equal(decided.ok, true);
  assert.equal(m.SHOP.size, 2, '允许后分享到商店');
  const remix = m.SHOP.get(decided.id2);
  assert.equal(remix.remixOf, 'orig1');
  assert.equal(remix.origN, '原作');
  assert.equal(remix.p, 0, '免费分享');
  assert.equal(remix.by, 'buyer123');
  assert.ok(m.SHOP_O.get('buyer123').includes(decided.id2), '投稿者已拥有改版');
  assert.equal(m.gifts.length, 0, '不再私下发回');
  assert.equal(m.PROP.has('author123'), false);
  assert.equal(JSON.stringify(m.PROP_N.get('buyer123').map(x => x.ok)), '[1]');
  // 服务器领取门槛 + 客户端使用门槛都认原版拥有
  assert.match(server, /v\.remixOf && SHOP\.get\(v\.remixOf\)\?\.by !== tgt && !\(SHOP_O\.get\(tgt\) \|\| \[\]\)\.includes\(v\.remixOf\)\) return no\('needorig'\)/);
  const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
  assert.match(html, /const shopCanUse=/);
  assert.match(html, /拥有原版才能使用/);
  assert.doesNotMatch(html, /允许自用|仅私人使用|private use only/);
});

test('没买过不能投，自己投自己不行，和原作一样不行', () => {
  const stranger = make('stranger1');
  assert.equal(stranger.handle({ t: 'shopPropSubmit', id: 1, id2: 'orig1', n: '改版', k: 'u', u: 'NEWU' }).err, 'notown');
  const author = make('author123');
  assert.equal(author.handle({ t: 'shopPropSubmit', id: 1, id2: 'orig1', n: '改版', k: 'u', u: 'NEWU' }).err, 'mine');
  const buyer = make('buyer123');
  assert.equal(buyer.handle({ t: 'shopPropSubmit', id: 1, id2: 'orig1', n: '原作', k: 'u', u: 'ORIG' }).err, 'same');
});

test('作者不允许：提案删掉，买家收到提醒，商店没新条目', () => {
  const m = make('buyer123');
  m.handle({ t: 'shopPropSubmit', id: 1, id2: 'orig1', n: '改版', k: 'u', u: 'NEWU', z: 'm' });
  m.setBy('author123');
  const id = m.handle({ t: 'shopPropList', id: 2 }).l[0].id;
  assert.equal(m.handle({ t: 'shopPropDecide', id: 3, id2: id, ok: 0 }).ok, true);
  assert.equal(m.SHOP.size, 1);
  assert.equal(JSON.stringify(m.PROP_N.get('buyer123').map(x => x.ok)), '[0]');
});

test('再改二创仍投给根原作者，商店标二创自', () => {
  const m = make('buyer123');
  m.SHOP.set('remix1', { n: '改版', k: 'u', u: 'REMIXU', z: 'm', by: 'buyer123', nick: '买家', p: 0, remixOf: 'orig1', origN: '原作' });
  const r = m.handle({ t: 'shopPropSubmit', id: 1, id2: 'remix1', n: '再改版', k: 'u', u: 'NEWU2', z: 'm' });
  assert.equal(r.ok, true, '改自己的二创也能投回原作者');
  assert.equal(m.PROP.get('author123')[0].shopId, 'orig1', '记根原作 id');
  assert.equal(m.PROP.get('author123')[0].origN, '原作');
  const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
  assert.match(html, /二创自 /);
  assert.match(html, /wsProp=\{shopId:x\.remixOf\|\|x\.id/);
  assert.match(server, /origA: v\.remixOf/);
});
test('直接上架文案：没有投稿/审核流程残留', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /📮 投稿|已投稿|审核中|投稿成功/);
  assert.match(html, /🏪 上架商店/);
  assert.match(html, /startPropEdit/);
});
