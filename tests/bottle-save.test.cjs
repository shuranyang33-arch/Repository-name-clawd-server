const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const giftStart = source.indexOf('function receiveSafeGift(');
const giftEnd = source.indexOf('\nlet giftBusy=', giftStart);
const bottleStart = source.indexOf('const BTL_COST=2;');
const bottleEnd = source.indexOf('\nasync function btlShow(', bottleStart);
assert.ok(giftStart >= 0 && giftEnd > giftStart && bottleStart >= 0 && bottleEnd > bottleStart);

function createClient(request) {
  const context = vm.createContext({ request, setTimeout: () => 1, console: { warn() {} } });
  vm.runInContext(`
    let HM={coins:10,inv:{}},ITEMS=[],PACKS=[],BTLS=[],fail='';
    const saved={},store={set(k,v){if(k===fail)return false;saved[k]=JSON.parse(JSON.stringify(v));return true}};
    const cleanName=x=>String(x||''),T=x=>x,HI={},HN=x=>x,ARTK=['h','d','q'],CXN={h:'帽子',d:'家具',q:'食物'};
    const UOK={test:x=>x==='art'},SEA_BAD=/$a/,validSize=x=>x||'m',customHomeId=(k,it)=>k+'_'+it.id,cloudSave=()=>{};
    const room={_request:request},btlOK=()=>true,moment=()=>{},homeRefresh=()=>{},say=()=>{},btlShow=()=>{};
    ${source.slice(giftStart, giftEnd)}
    ${source.slice(bottleStart, bottleEnd)}
    globalThis.fish=btlFish;globalThis.resume=btlResume;globalThis.setFailure=x=>{fail=x};
    globalThis.state=()=>JSON.parse(JSON.stringify({HM,ITEMS,BTLS,saved}));
  `, context);
  return context;
}

function createSea() {
  const bottle = { id: 'b'.repeat(12), rid: 'a'.repeat(32), text: '你好', nick: '朋友', gift: { sh: 7 }, manual: 1 };
  let pending = true, failAck = false, ackCount = 0, getCount = 0, legacy = false;
  return {
    request: async m => {
      if (m.t === 'btlCaps') return legacy ? { ok: true } : { ok: true, receipt: 1 };
      if (m.t === 'btlGet') { getCount++; return { ok: true, receipt: 1, it: pending ? bottle : null }; }
      if (m.t === 'btlAck') { ackCount++; if (failAck) throw new Error('offline'); pending = false; return { ok: true }; }
      throw new Error('unexpected request');
    },
    setFailAck: x => { failAck = x; }, setLegacy: () => { legacy = true; },
    setManual: x => { bottle.manual = x; }, state: () => ({ pending, ackCount, getCount })
  };
}

test('a failed home save leaves the bottle unconfirmed and manual retry charges once', async () => {
  const sea = createSea(), client = createClient(sea.request);
  client.setFailure('clawd-home');
  await client.fish(false);
  assert.equal(sea.state().ackCount, 0);
  assert.equal(client.state().HM.coins, 10);
  assert.equal(client.state().BTLS[0].pendingAck, true);
  client.setFailure('');
  await client.resume();
  assert.equal(client.state().HM.coins, 15);
  assert.equal(client.state().BTLS[0].pendingAck, false);
  assert.equal(sea.state().pending, false);
});

test('a lost acknowledgement does not repeat the gift or fishing fee', async () => {
  const sea = createSea(), client = createClient(sea.request);
  sea.setFailAck(true);
  await client.fish(false);
  assert.equal(client.state().HM.coins, 15);
  assert.equal(client.state().BTLS[0].pendingAck, true);
  sea.setFailAck(false);
  await client.resume();
  assert.equal(client.state().HM.coins, 15);
  assert.equal(sea.state().ackCount, 2);
  assert.equal(client.state().BTLS[0].pendingAck, false);
});

test('automatic fishing does not charge and an older server is not asked for a bottle', async () => {
  const sea = createSea(), client = createClient(sea.request);
  sea.setManual(0);
  await client.fish(true);
  assert.equal(client.state().HM.coins, 17);
  const old = createSea(), oldClient = createClient(old.request);
  old.setLegacy();
  await oldClient.fish(false);
  assert.equal(old.state().getCount, 0);
  assert.equal(oldClient.state().HM.coins, 10);
});

test('a failed bottle-list save cannot credit or acknowledge the bottle', async () => {
  const sea = createSea(), client = createClient(sea.request);
  client.setFailure('clawd-btls');
  await client.fish(false);
  assert.equal(client.state().HM.coins, 10);
  assert.equal(sea.state().ackCount, 0);
  assert.equal(sea.state().pending, true);
});

test('a lost claim response can be recovered without charging twice', async () => {
  const sea = createSea();
  let interrupted = true, pendingOnly = false;
  const client = createClient(async m => {
    if (m.t === 'btlGet' && interrupted) { interrupted = false; throw new Error('lost response'); }
    if (m.t === 'btlGet') pendingOnly = m.pendingOnly === 1;
    return sea.request(m);
  });
  await client.fish(false);
  assert.equal(client.state().BTLS.length, 0);
  await client.resume();
  assert.equal(pendingOnly, true);
  assert.equal(client.state().HM.coins, 15);
  assert.equal(sea.state().pending, false);
});
