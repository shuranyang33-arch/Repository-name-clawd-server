const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const start = source.indexOf('const GIFT_CLAIMS =');
const end = source.indexOf('const BTL =', start);
assert.ok(start >= 0 && end > start);

function createServer() {
  const gifts = new Map();
  const context = vm.createContext({ GIFT: gifts, crypto: require('node:crypto'), needsCustomCanvas: x => !!x?.modern });
  vm.runInContext(`${source.slice(start, end)}
    globalThis.claim=giftClaimNext;
    globalThis.ack=giftAcknowledge;
    globalThis.legacy=giftTakeLegacy;`, context);
  return { gifts, ...context };
}

test('a claimed gift stays on the server until its recipient acknowledges it', () => {
  const { gifts, claim, ack } = createServer();
  gifts.set('alice', [{ o: { k: 'h' } }]);
  const gift = claim('alice', { o: 1, canvas2: 1 }, 'peer-a', 1000);
  assert.match(gift.rid, /^[a-f0-9]{32}$/);
  assert.equal(gifts.get('alice').length, 1);
  assert.equal(claim('alice', { o: 1, canvas2: 1 }, 'peer-b', 2000), null);
  assert.equal(claim('alice', { o: 1, canvas2: 1 }, 'peer-a', 2000).rid, gift.rid);
  ack('bob', gift.rid);
  assert.equal(gifts.get('alice').length, 1);
  ack('alice', gift.rid);
  ack('alice', gift.rid);
  assert.equal(gifts.has('alice'), false);
});

test('an interrupted claim can be retried without letting an old client consume it', () => {
  const { gifts, claim, legacy, ack } = createServer();
  gifts.set('alice', [{ o: { k: 'h' } }, { c: 5 }, { o: { modern: true } }]);
  const gift = claim('alice', { o: 1, canvas2: 1 }, 'old-connection', 1000);
  const oldGifts = legacy('alice', { o: 1 });
  assert.equal(oldGifts.length, 1);
  assert.equal(oldGifts[0].c, 5);
  assert.equal(gifts.get('alice').length, 2);
  assert.equal(claim('alice', { o: 1 }, 'new-connection', 2000), null);
  const retry = claim('alice', { o: 1 }, 'new-connection', 61000);
  assert.equal(retry.rid, gift.rid);
  ack('alice', retry.rid);
  assert.equal(gifts.get('alice').length, 1);
  assert.equal(claim('alice', { o: 1 }, 'new-connection', 62000), null);
  assert.ok(claim('alice', { o: 1, canvas2: 1 }, 'new-connection', 62000));
});
