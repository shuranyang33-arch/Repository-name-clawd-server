const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const start = source.indexOf('function receiveSafeGift(');
const end = source.indexOf('\n/* 商店卡片上的', start);
assert.ok(start >= 0 && end > start);
const rid = 'a'.repeat(32);

function createClient() {
  const context = vm.createContext({ setTimeout: () => 1, clearTimeout: () => {} });
  vm.runInContext(`
    let HM={coins:10,inv:{}},ITEMS=[],PACKS=[],fail='';
    const saved={},store={set(k,v){if(k===fail)return false;saved[k]=JSON.parse(JSON.stringify(v));return true}};
    const cleanName=x=>String(x||''),T=x=>x,HI={chair:{f:true,e:'🪑'}},HN=x=>x;
    const DRINK_ART={tea:'x'},SNACK={tea:{n:'珍珠奶茶',e:'🧋'}};let drinkInAt=9;const treatTick=()=>{};
    const ARTK=['h','d','q'],CXN={h:'帽子',d:'家具',q:'食物'},UOK={test:x=>x==='art'};
    const longCode=()=>'CLAWD-x',validSize=x=>x||'m',customHomeId=(k,it)=>k+'_'+it.id,cloudSave=()=>{};
    const pkParse=u=>u==='pack'?[{l:'笑',u:'image'}]:null,pkLbl=x=>x,pkStr=p=>p.s.map(x=>x.u).join('|');
    const allPacks=()=>PACKS,pkSave=()=>store.set('clawd-epk',PACKS);
    let room=null,tab='solo',mode='pet',wsLook=null,refT=0;
    const errText=e=>typeof e==='string'?e:(typeof e?.message==='string'?e.message:typeof e?.err==='string'?e.err:'');
    const btlOK=()=>!!room,shopSync=()=>{},buildDress=()=>{},homeRefresh=()=>{},wake=()=>{},hop=()=>{},heart=()=>{},sfx=()=>{},moment=()=>{},say=()=>{},L3=x=>x;
    ${source.slice(start, end)}
    globalThis.receive=receiveSafeGift;
    globalThis.setFailure=x=>{fail=x};
    globalThis.setRoom=x=>{room=x};
    globalThis.poll=giftGet;
    globalThis.state=()=>JSON.parse(JSON.stringify({HM,ITEMS,PACKS,saved}));
  `, context);
  return context;
}

test('a failed home save does not credit coins and a retry is not counted twice', () => {
  const client = createClient(), gift = { rid, receiptOnly: true, f: '朋友', c: 7 };
  client.setFailure('clawd-home');
  assert.throws(() => client.receive(gift), /保存失败/);
  assert.equal(client.state().HM.coins, 10);
  client.setFailure('');
  assert.equal(client.receive(gift).text, '🐚 7');
  assert.equal(client.receive(gift).duplicate, true);
  assert.equal(client.state().HM.coins, 17);
  assert.equal(Array.from(client.state().saved['clawd-home'].giftReceipts).join(','), rid);
});

test('a furniture artwork survives a partial save and retry grants it only once', () => {
  const client = createClient(), gift = { rid, receiptOnly: true, o: { k: 'd', u: 'art', n: '椅子' } };
  client.setFailure('clawd-home');
  assert.throws(() => client.receive(gift), /保存失败/);
  assert.equal(client.state().ITEMS.length, 1);
  assert.equal(Object.keys(client.state().HM.inv).length, 0);
  client.setFailure('');
  client.receive(gift);
  client.receive(gift);
  const state = client.state();
  assert.equal(state.ITEMS.length, 1);
  assert.equal(state.HM.inv['d_gift' + rid], 1);
});

test('a failed artwork save leaves the gift unmarked', () => {
  const client = createClient();
  client.setFailure('clawd-items');
  assert.throws(() => client.receive({ rid, receiptOnly: true, o: { k: 'h', u: 'art' } }), /作品保存失败/);
  assert.equal(client.state().ITEMS.length, 0);
  assert.equal(client.state().HM.giftReceipts, undefined);
});

test('a failed save is never acknowledged; a lost acknowledgement does not double credit', async () => {
  const client = createClient(), gift = { rid, receiptOnly: true, f: '朋友', c: 7 };
  let pending = true, failAck = true, ackCount = 0;
  client.setRoom({ _request: async m => {
    if (m.t === 'giftCaps') return { ok: true, receipt: 1 };
    if (m.t === 'giftGet') return { ok: true, receipt: 1, l: pending ? [gift] : [] };
    if (m.t === 'giftAck') { ackCount++; if (failAck) throw new Error('offline'); pending = false; return { ok: true }; }
    throw new Error('unexpected request');
  } });
  client.setFailure('clawd-home');
  await client.poll();
  assert.equal(ackCount, 0);
  assert.equal(client.state().HM.coins, 10);
  client.setFailure('');
  await client.poll();
  assert.equal(ackCount, 1);
  assert.equal(client.state().HM.coins, 17);
  failAck = false;
  await client.poll();
  assert.equal(ackCount, 2);
  assert.equal(client.state().HM.coins, 17);
  assert.equal(pending, false);
});

test('logging a received gift into the chat never blocks the acknowledgement', async () => {
  const client = createClient(), gift = { rid, receiptOnly: true, f: '朋友', c: 7 };
  let ackCount = 0, pending = true;
  client.setRoom({ _request: async m => {
    if (m.t === 'giftCaps') return { ok: true, receipt: 1 };
    if (m.t === 'giftGet') return { ok: true, receipt: 1, l: pending ? [gift] : [] };
    if (m.t === 'giftAck') { ackCount++; pending = false; return { ok: true }; }
    throw new Error('unexpected request');
  } });
  // the harness has no friendByNick/dmAdd, so the chat logging throws; the gift must still be acknowledged
  await client.poll();
  assert.equal(ackCount, 1);
  assert.equal(client.state().HM.coins, 17);
});

test('artwork synced from the phone lands in My artwork, not in received items', () => {
  const client = createClient();
  client.receive({ rid, receiptOnly: true, mob: 1, f: '📱手机', o: { k: 'h', u: 'art', n: '帽子' } });
  const it = client.state().ITEMS[0];
  assert.equal(it.mine, true);
  assert.equal(it.got, undefined);
  assert.equal(it.code, 'CLAWD-x');
});

test('re-sending earlier phone artwork turns the received copy into My artwork without granting furniture twice', () => {
  const client = createClient(), r2 = 'b'.repeat(32), r3 = 'c'.repeat(32);
  client.receive({ rid, receiptOnly: true, mob: 1, f: '📱手机', o: { k: 'd', u: 'art', n: '椅子' } });
  const first = client.state();
  assert.equal(first.HM.inv['d_gift' + rid], 1);
  // simulate the older behaviour: the copy had been stored as a received item
  vm.runInContext("ITEMS[0].mine=false;ITEMS[0].got=true", client);
  client.receive({ rid: r2, receiptOnly: true, mob: 1, o: { k: 'd', u: 'art', n: '椅子' } });
  const s = client.state();
  assert.equal(s.ITEMS.length, 1);
  assert.equal(s.ITEMS[0].mine, true);
  assert.equal(s.ITEMS[0].got, undefined);
  assert.equal(s.HM.inv['d_gift' + rid], 1, 'no extra furniture for a re-sent phone artwork');
});

test('朋友请的饮料记进 HM.drk，重复送达不多算，不认识的编号不收', () => {
  const client = createClient(), gift = { rid, receiptOnly: true, f: '小林', o: { fi: 'drk_tea', c: 1 } };
  assert.match(client.receive(gift).text, /珍珠奶茶/); client.receive(gift);
  assert.equal(client.state().HM.drk.tea, 1); assert.equal(client.state().HM.drkBy.tea, '小林');
  assert.throws(() => client.receive({ rid: 'b'.repeat(32), receiptOnly: true, f: 'x', o: { fi: 'drk_constructor' } }), /不认识/);
});
