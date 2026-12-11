const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const start = source.indexOf('const BTL =');
const end = source.indexOf('const btlTxt', start);
assert.ok(start >= 0 && end > start);

function createServer(persist = async () => {}) {
  const context = vm.createContext({ crypto: require('node:crypto'), persistRecord: persist });
  vm.runInContext(`
    class PMap extends Map { constructor(){ super() } }
    const needsCustomCanvas=x=>!!x?.modern;
    ${source.slice(start, end)}
    globalThis.bottles=BTL;globalThis.receipts=BTL_P;
    globalThis.claim=btlClaim;globalThis.ack=btlAckSafe;
  `, context);
  return context;
}

test('a claimed bottle stays reserved for its recipient and retains its identity', () => {
  const s = createServer(), bid = 'a'.repeat(12);
  s.bottles.set(bid, { by: 'sender', gift: { sh: 3 } });
  const first = s.claim('alice', { canvas2: 1 });
  assert.equal(first.fresh, true);
  assert.match(first.entry[1].rid, /^[a-f0-9]{32}$/);
  assert.equal(s.bottles.get(bid).heldBy, 'alice');
  assert.equal(s.claim('bob', { canvas2: 1 }).entry, null);
  const retry = s.claim('alice', { canvas2: 1 });
  assert.equal(retry.fresh, false);
  assert.equal(retry.entry[1].rid, first.entry[1].rid);
});

test('failed bottle removal restores the reservation and retry keeps reply access', async () => {
  let fail = true;
  const writes = [], s = createServer(async (coll, key) => {
    writes.push(coll);
    if (coll === 'btl' && fail) throw new Error('offline');
  });
  const bid = 'b'.repeat(12);
  s.bottles.set(bid, { by: 'sender', gift: { sh: 3 } });
  s.claim('alice', { canvas2: 1 });
  await assert.rejects(s.ack('alice', bid), /offline/);
  assert.equal(s.bottles.get(bid).heldBy, 'alice');
  assert.equal(s.receipts.get(bid).f, 'alice');
  await assert.rejects(s.ack('bob', bid), /其他人/);
  fail = false;
  await s.ack('alice', bid);
  assert.equal(s.bottles.has(bid), false);
  assert.equal(s.receipts.get(bid).f, 'alice');
  assert.equal(writes.join(','), 'btlp,btl,btlp,btl');
});

test('a legacy client cannot claim an artwork it does not understand', () => {
  const s = createServer();
  s.bottles.set('c'.repeat(12), { by: 'sender', gift: { modern: true } });
  assert.equal(s.claim('alice', {}).entry, null);
  assert.ok(s.claim('alice', { canvas2: 1 }).entry);
});

test('checking for an interrupted claim never takes a new bottle', () => {
  const s = createServer(), bid = 'd'.repeat(12);
  s.bottles.set(bid, { by: 'sender', gift: { sh: 3 } });
  assert.equal(s.claim('alice', { pendingOnly: 1, canvas2: 1 }).entry, null);
  assert.equal(s.bottles.get(bid).heldBy, undefined);
  s.claim('alice', { manual: 1, canvas2: 1 });
  assert.equal(s.claim('alice', { pendingOnly: 1, canvas2: 1 }).entry[1].manual, true);
  assert.equal(s.claim('alice', { bid: 'e'.repeat(12), canvas2: 1 }).entry, null);
});
