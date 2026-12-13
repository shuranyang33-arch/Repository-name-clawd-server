const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const a = source.indexOf('function giftPush(to, x, from)'), b = source.indexOf('const GIFT_CLAIMS');
assert.ok(a >= 0 && b > a);
function make(persist) {
  const sent = [], GIFT = new Map();
  const ctx = vm.createContext({ sent, GIFT, persist, console });
  vm.runInContext(`
    const rooms=new Map([['r',new Set([{by:'bob',peer:'bp',ws:'wsB'},{by:'bob',peer:'mp',mob:1,ws:'wsM'},{by:'eve',peer:'ep',ws:'wsE'}])]]);
    const send=(ws,m)=>sent.push([ws,m]);const persistGift=persist;
    ${source.slice(a, b)}
    globalThis.push=giftPushSafe;`, ctx);
  return { push: ctx.push, sent, GIFT };
}
test('server itself tells the online receiver to collect a gift (not mobile, not others)', async () => {
  const { push, sent } = make(() => Promise.resolve());
  await push('bob', { f: 'a', c: 5 }, { peer: 'ap', by: 'alice' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], 'wsB');
  assert.equal(JSON.stringify(sent[0][1].data), JSON.stringify({ to: 'bp', gf: 1 }));
});
test('a gift that cannot be stored is rolled back so the sender is not charged for a lost gift', async () => {
  const { push, GIFT } = make(() => Promise.reject(new Error('db')));
  await assert.rejects(push('bob', { f: 'a', c: 5 }));
  assert.equal(GIFT.has('bob'), false);
});
test('rollback keeps other pending gifts', async () => {
  let fail = false;
  const { push, GIFT } = make(() => fail ? Promise.reject(new Error('x')) : Promise.resolve());
  await push('bob', { c: 1 });
  fail = true;
  await assert.rejects(push('bob', { c: 2 }));
  assert.equal(JSON.stringify(GIFT.get('bob').map(x => x.c)), '[1]');
});
