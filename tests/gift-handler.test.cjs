const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const start = source.indexOf("} else if (m.t === 'giftCaps') {");
const end = source.indexOf("} else if (m.t === 'shopRank') {", start);
assert.ok(start >= 0 && end > start);
const handler = source.slice(start, end).replace(/^} else /, '') + '}';

function createHandler(persist) {
  const sent = [], acknowledged = [];
  const context = vm.createContext({ persist, sent, acknowledged, console });
  vm.runInContext(`
    const ws={},by='alice',c={peer:'peer'};
    const send=(ws,message)=>sent.push(message);
    const giftClaimNext=()=>({rid:'a'.repeat(32),receiptOnly:true});
    const giftTakeLegacy=()=>[],giftRetryDelay=()=>0;
    const giftAckSafe=(by,rid)=>{acknowledged.push(rid);return persist(by)};
    const persistGift=persist;
    globalThis.handle=m=>{${handler}};
  `, context);
  return { handle: context.handle, sent, acknowledged };
}

test('a gift is not delivered until its claim is stored', async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const { handle, sent } = createHandler(() => pending);
  const request = handle({ t: 'giftGet', id: 1, receipt: 1 });
  assert.equal(sent.length, 0);
  release();
  await request;
  assert.equal(sent[0].ok, true);
  assert.equal(sent[0].l[0].rid, 'a'.repeat(32));
});

test('a database failure reports an error instead of delivering the claimed gift', async () => {
  const { handle, sent } = createHandler(() => Promise.reject(new Error('offline')));
  await handle({ t: 'giftGet', id: 1, receipt: 1 });
  assert.equal(sent[0].ok, false);
  assert.equal(sent[0].err, 'storage');
  assert.equal(sent[0].l, undefined);
});

test('acknowledgement success waits for the database write', async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const { handle, sent, acknowledged } = createHandler(() => pending);
  const request = handle({ t: 'giftAck', id: 2, rid: 'a'.repeat(32) });
  assert.equal(acknowledged.length, 1);
  assert.equal(sent.length, 0);
  release();
  await request;
  assert.equal(sent[0].ok, true);
});
