const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const dbStart = source.indexOf('let dbQueue =');
const dbEnd = source.indexOf('async function loadDB()', dbStart);
const giftStart = source.indexOf('const GIFT_CLAIMS =');
const giftEnd = source.indexOf('\nconst BTL =', giftStart);
assert.ok(dbStart >= 0 && dbEnd > dbStart && giftStart >= 0 && giftEnd > giftStart);

function createDb(fetch) {
  const context = vm.createContext({ fetch, AbortSignal, console, crypto: require('node:crypto'), setTimeout: () => 1 });
  vm.runInContext(`
    const USE_DB=true,DB_URL='https://example.invalid',DB_TOK='test';
    ${source.slice(dbStart, dbEnd)}
    const GIFT=new PMap('gift'),other=new PMap('other');
    const needsCustomCanvas=()=>false;
    ${source.slice(giftStart, giftEnd)}
    dbReady=true;
    globalThis.setGift=(by,value)=>GIFT.set(by,value);
    globalThis.restore=(by,value)=>Map.prototype.set.call(GIFT,by,value);
    globalThis.fill=()=>{for(let i=0;i<201;i++)other.set(String(i),i)};
    globalThis.flush=flushDB;
    globalThis.persist=persistGift;
    globalThis.claim=giftClaimNext;
    globalThis.ack=giftAcknowledge;
    globalThis.safeAck=giftAckSafe;
    globalThis.getGift=by=>GIFT.get(by);
  `, context);
  return context;
}

test('gift persistence waits for all older database batches', async () => {
  const calls = [];
  let release;
  const first = new Promise(resolve => { release = resolve; });
  const db = createDb(async (url, opts) => {
    const commands = JSON.parse(opts.body);
    calls.push(commands);
    if (calls.length === 1) await first;
    return { ok: true, json: async () => commands.map(() => ({ result: 1 })) };
  });
  db.fill();
  const flushing = db.flush();
  await new Promise(resolve => setImmediate(resolve));
  db.setGift('alice', [{ rid: 'abc' }]);
  const persistence = db.persist('alice');
  release();
  await Promise.all([flushing, persistence]);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].length, 200);
  assert.equal(calls[1].length, 1);
  assert.equal(calls[2][0][1], 'clawd:gift');
  assert.equal(JSON.parse(calls[2][0][3])[0].rid, 'abc');
});

test('database command errors prevent confirmation and do not break later retries', async () => {
  let fail = true;
  const db = createDb(async (url, opts) => {
    const commands = JSON.parse(opts.body);
    return { ok: true, json: async () => commands.map(() => fail ? { error: 'offline' } : { result: 1 }) };
  });
  db.setGift('alice', [{ rid: 'abc' }]);
  await assert.rejects(db.persist('alice'), /数据库操作失败/);
  fail = false;
  await db.persist('alice');
});

test('a server restart after a failed acknowledgement preserves the same gift identity', async () => {
  const storage = new Map();
  let fail = false;
  const fetch = async (url, opts) => {
    const commands = JSON.parse(opts.body);
    return { ok: true, json: async () => commands.map(cmd => {
      if (fail) return { error: 'offline' };
      const key = cmd[1] + ':' + cmd[2];
      if (cmd[0] === 'HSET') storage.set(key, cmd[3]);
      if (cmd[0] === 'HDEL') storage.delete(key);
      return { result: 1 };
    }) };
  };
  const first = createDb(fetch);
  first.setGift('alice', [{ c: 7 }]);
  const gift = first.claim('alice', { o: 1, canvas2: 1 }, 'first', 0);
  await first.persist('alice');
  first.ack('alice', gift.rid);
  fail = true;
  await assert.rejects(first.persist('alice'), /数据库操作失败/);

  fail = false;
  const restarted = createDb(fetch);
  restarted.restore('alice', JSON.parse(storage.get('clawd:gift:alice')));
  const retry = restarted.claim('alice', { o: 1, canvas2: 1 }, 'second', 0);
  assert.equal(retry.rid, gift.rid);
  restarted.ack('alice', retry.rid);
  await restarted.persist('alice');
  assert.equal(storage.has('clawd:gift:alice'), false);
});

test('a failed acknowledgement restores the queued gift without removing newly arrived gifts', async () => {
  let release, fail = true;
  const first = new Promise(resolve => { release = resolve; });
  const db = createDb(async (url, opts) => {
    const commands = JSON.parse(opts.body);
    await first;
    return { ok: true, json: async () => commands.map(() => fail ? { error: 'offline' } : { result: 1 }) };
  });
  db.setGift('alice', [{ c: 7 }]);
  const gift = db.claim('alice', { o: 1, canvas2: 1 }, 'peer', 0);
  const ack = db.safeAck('alice', gift.rid);
  const duplicate = db.safeAck('alice', gift.rid);
  db.setGift('alice', [{ c: 12 }]);
  release();
  await assert.rejects(ack, /数据库操作失败/);
  await assert.rejects(duplicate, /数据库操作失败/);
  assert.equal(db.getGift('alice').length, 2);
  assert.equal(db.getGift('alice')[0].rid, gift.rid);
  assert.equal(db.getGift('alice')[1].c, 12);
  fail = false;
  await db.safeAck('alice', gift.rid);
  assert.equal(db.getGift('alice').length, 1);
  assert.equal(db.getGift('alice')[0].c, 12);
});
