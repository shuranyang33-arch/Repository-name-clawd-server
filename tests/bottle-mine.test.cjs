const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const helperStart = source.indexOf('const BTL =');
const helperEnd = source.indexOf('const btlTxt', helperStart);
const handlerStart = source.indexOf("} else if (m.t === 'btlCaps') {");
const handlerEnd = source.indexOf("} else if (m.t === 'shopList') {", handlerStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart && handlerStart >= 0 && handlerEnd > handlerStart);
const handler = source.slice(handlerStart, handlerEnd).replace(/^} else /, '') + '}';

function createHandler() {
  const sent = [], context = vm.createContext({ sent, crypto: require('node:crypto'), console });
  vm.runInContext(`
    class PMap extends Map { constructor(){ super() } }
    const needsCustomCanvas=()=>false,persistRecord=async()=>{},ws={},dbReady=true;
    const itemOK=()=>true,itemMetaOK=()=>true,okBy=v=>typeof v==='string'&&/^[a-z0-9]{8,40}$/i.test(v),BAD=/\\u0000/,btlName=v=>String(v||'').trim().slice(0,12),btlTxt=v=>String(v||'').trim().slice(0,120);
    let by='alicealice';const c={peer:'peer',presence:{nick:'Alice'}};
    const send=(ws,message)=>sent.push(message);
    ${source.slice(helperStart, helperEnd)}
    globalThis.handle=m=>{${handler}};
    globalThis.put=(id,value)=>BTL.set(id,value);
    globalThis.setWho=(b,nick)=>{by=b;c.presence.nick=nick};
  `, context);
  return { handle: context.handle, put: context.put, setWho: context.setWho, sent };
}

test('btlMine lists my floating and picked bottles, not other people\'s', async () => {
  const h = createHandler();
  h.put('a'.repeat(12), { by: 'alicealice', nick: 'Alice', text: 'still floating', gift: { sh: 3 }, t: 1000 });
  h.put('b'.repeat(12), { by: 'alicealice', nick: 'Alice', text: 'pick me', gift: { sh: 7 }, t: 2000 });
  h.put('c'.repeat(12), { by: 'bobobobo', nick: 'Bob', text: 'not mine', gift: { sh: 1 }, t: 3000 });
  // Bob picks Alice's second bottle (claim only that one by removing the others from reach via bid flow)
  h.setWho('bobobobo', 'Bob');
  // claim random may take a or b; keep claiming+acking until both alice bottles are decided is flaky,
  // so claim with bid of a held bottle: first claim any, ack it, then check mine accordingly.
  await h.handle({ t: 'btlGet', id: 1, receipt: 1, manual: 1 });
  const got = h.sent.at(-1).it;
  assert.ok(got && got.text !== 'not mine');
  await h.handle({ t: 'btlAck', id: 2, bid: got.id, pn: 'BobCrab' });
  assert.equal(h.sent.at(-1).ok, true);
  h.setWho('alicealice', 'Alice');
  await h.handle({ t: 'btlMine', id: 3 });
  const mine = h.sent.at(-1).mine;
  assert.ok(Array.isArray(mine));
  assert.equal(mine.length, 2);
  const picked = mine.find(x => x.st === 'picked');
  const floating = mine.find(x => x.st === 'float');
  assert.ok(picked && floating);
  assert.equal(picked.id, got.id);
  assert.equal(picked.text, got.text);
  assert.equal(picked.gift.sh, got.gift.sh);
  assert.equal(picked.byNick, 'Bob');
  assert.equal(floating.text, got.text === 'pick me' ? 'still floating' : 'pick me');
  assert.ok(!mine.some(x => x.text === 'not mine'));
});

test('client shows my bottles and offers rethrow after pickup', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
  assert.ok(html.includes('我扔的瓶子'));
  assert.ok(html.includes('再扔回海里'));
  assert.ok(html.includes('btlRethrow'));
  assert.ok(html.includes('giftData'));
  assert.ok(html.includes('clawd-btlmine'));
});
