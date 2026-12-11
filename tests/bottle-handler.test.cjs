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

function createHandler(persist) {
  const sent = [], context = vm.createContext({ persist, sent, crypto: require('node:crypto'), console });
  vm.runInContext(`
    class PMap extends Map { constructor(){ super() } }
    const needsCustomCanvas=()=>false,persistRecord=persist,ws={},c={peer:'peer'},dbReady=true;
    let by='alice';const send=(ws,message)=>sent.push(message);
    ${source.slice(helperStart, helperEnd)}
    globalThis.handle=m=>{${handler}};
    globalThis.put=(id,value)=>BTL.set(id,value);globalThis.setBy=value=>{by=value};
  `, context);
  return { handle: context.handle, put: context.put, setBy: context.setBy, sent };
}

test('a bottle is not delivered until its reservation is stored', async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const h = createHandler(() => pending);
  h.put('a'.repeat(12), { by: 'sender', gift: { sh: 7 }, text: 'hello' });
  const request = h.handle({ t: 'btlGet', id: 1, receipt: 1 });
  assert.equal(h.sent.length, 0);
  release();
  await request;
  assert.equal(h.sent[0].receipt, 1);
  assert.equal(h.sent[0].it.gift.sh, 7);
});

test('an old client cannot take a reserved bottle', async () => {
  const h = createHandler(async () => {});
  h.put('b'.repeat(12), { by: 'sender', gift: { sh: 7 }, text: 'hello' });
  await h.handle({ t: 'btlGet', id: 1, receipt: 1 });
  h.setBy('bob');
  h.handle({ t: 'btlGet', id: 2 });
  assert.equal(h.sent[1].it, null);
});

test('failed reservation persistence is reported without delivering a bottle', async () => {
  const h = createHandler(async () => { throw new Error('offline'); });
  h.put('c'.repeat(12), { by: 'sender', gift: { sh: 7 }, text: 'hello' });
  await h.handle({ t: 'btlGet', id: 1, receipt: 1 });
  assert.equal(h.sent[0].ok, false);
  assert.equal(h.sent[0].err, 'storage');
  assert.equal(h.sent[0].it, undefined);
});
