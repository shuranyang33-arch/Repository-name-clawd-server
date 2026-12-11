const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const dbStart = source.indexOf('let dbQueue =');
const dbEnd = source.indexOf('async function loadDB()', dbStart);
const persistStart = source.indexOf('function persistRecord(');
const persistEnd = source.indexOf('\nconst persistGift', persistStart);
const bottleStart = source.indexOf('const BTL =');
const bottleEnd = source.indexOf('const btlTxt', bottleStart);
assert.ok(dbStart >= 0 && dbEnd > dbStart && persistStart >= 0 && persistEnd > persistStart && bottleStart >= 0 && bottleEnd > bottleStart);

function createServer(fetch) {
  const context = vm.createContext({ fetch, AbortSignal, console, crypto: require('node:crypto'), setTimeout: () => 1 });
  vm.runInContext(`
    const USE_DB=true,DB_URL='https://example.invalid',DB_TOK='test',needsCustomCanvas=()=>false;
    ${source.slice(dbStart, dbEnd)}
    ${source.slice(persistStart, persistEnd)}
    ${source.slice(bottleStart, bottleEnd)}
    dbReady=true;
    globalThis.put=(id,value)=>BTL.set(id,value);
    globalThis.restore=(map,id,value)=>Map.prototype.set.call(map==='btl'?BTL:BTL_P,id,value);
    globalThis.persist=persistRecord;globalThis.claim=btlClaim;globalThis.ack=btlAckSafe;
    globalThis.get=id=>BTL.get(id);globalThis.receipt=id=>BTL_P.get(id);
  `, context);
  return context;
}

test('a restart between saving reply access and removing a bottle preserves its reservation', async () => {
  const storage = new Map();
  let failDelete = false;
  const fetch = async (url, opts) => {
    const commands = JSON.parse(opts.body);
    return { ok: true, json: async () => commands.map(cmd => {
      if (failDelete && cmd[0] === 'HDEL' && cmd[1] === 'clawd:btl') return { error: 'offline' };
      const key = cmd[1] + ':' + cmd[2];
      if (cmd[0] === 'HSET') storage.set(key, cmd[3]);
      if (cmd[0] === 'HDEL') storage.delete(key);
      return { result: 1 };
    }) };
  };
  const id = 'a'.repeat(12), first = createServer(fetch);
  first.put(id, { by: 'sender', gift: { sh: 7 } });
  const original = first.claim('alice', { manual: 1 }).entry[1];
  await first.persist('btl', id);
  failDelete = true;
  await assert.rejects(first.ack('alice', id), /数据库操作失败/);

  failDelete = false;
  const restarted = createServer(fetch);
  restarted.restore('btl', id, JSON.parse(storage.get('clawd:btl:' + id)));
  restarted.restore('btlp', id, JSON.parse(storage.get('clawd:btlp:' + id)));
  assert.equal(restarted.claim('bob', {}).entry, null);
  const retry = restarted.claim('alice', { pendingOnly: 1 }).entry[1];
  assert.equal(retry.rid, original.rid);
  assert.equal(retry.manual, true);
  await restarted.ack('alice', id);
  assert.equal(storage.has('clawd:btl:' + id), false);
  assert.equal(restarted.receipt(id).f, 'alice');
});
