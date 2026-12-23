const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const sa = server.indexOf('const MART = new PMap'), sb = server.indexOf("const GIFT_CLAIMS");
const ha = server.indexOf("} else if (m.t === 'mobBackup'"), hb = server.indexOf("} else if (m.t === 'giftCaps')");
assert.ok(sa > 0 && ha > 0 && hb > ha);
const helpers = server.slice(sa, server.indexOf('\n}', server.indexOf('function mobCleanArts')) + 2);
const handler = server.slice(ha, hb).replace(/^} else /, '') + '}';

function make({ mob = true, by = 'abcdefgh1234', persist } = {}) {
  const sent = [], pushed = [], clock = { t: 1e12 }, MART = new Map();
  const ctx = vm.createContext({ sent, pushed, MART, console, JSON, Object, Date: { now: () => clock.t }, persist: persist || (() => Promise.resolve()) });
  vm.runInContext(`
    class PMap extends Map{constructor(){super()}}
    const itemOK=(k,u)=>['b','h','d'].includes(k)&&/^[.WR]{8}$/.test(u), sizeOK=z=>z==null||['s','m','l'].includes(z);
    const PERSIST=true, giftPush=(to,x)=>pushed.push([to,x]), send=(ws,m)=>sent.push(m), persistRecord=(c,k)=>persist();
    ${helpers.replace("const MART = new PMap('mart');", 'const MART_ = MART;').replace(/\bMART\b/g, 'MART')}
    const ws={}, by=${JSON.stringify(by)}, c={mob:${mob}};
    globalThis.handle=m=>{${handler}}; globalThis.delivered=aid=>mobMarkDelivered(by,aid);
  `.replace('const MART_ = MART;', ''), ctx);
  return { handle: async m => { ctx.handle(m); await new Promise(r => setTimeout(r, 3)); }, sent, MART, pushed, clock, delivered: ctx.delivered };
}
const art = (n = 'a', u = '..WWRR..') => ({ id: 'x' + n, n, k: 'h', z: 'm', u });

test('mobile can back up and read back works and look', async () => {
  const { handle, sent } = make();
  await handle({ t: 'mobBackup', id: 1, arts: [art('a')], look: { c: '#d97757' } });
  assert.equal(sent[0].ok, true);
  handle({ t: 'mobGet', id: 2 });
  assert.equal(sent[1].arts.length, 1);
  assert.equal(sent[1].arts[0].n, 'a');
  assert.equal(sent[1].look.c, '#d97757');
  assert.equal(sent[1].persist, true);
});
test('desktop cannot upload but can read its own mobile backup for reconciliation', async () => {
  const d = make({ mob: false });
  d.handle({ t: 'mobBackup', id: 1, arts: [art()] }); assert.equal(d.sent[0].ok, false);
  d.handle({ t: 'mobGet', id: 2 }); assert.equal(d.sent[1].ok, true); assert.equal(d.sent[1].arts.length, 0);
  const bad = async (msg, err) => { const m = make(); await m.handle({ t: 'mobBackup', id: 1, ...msg }); assert.equal(m.sent[0].err, err); };
  await bad({ arts: Array.from({ length: 101 }, () => art()) }, 'bad');
  await bad({ arts: [], look: { big: 'x'.repeat(30000) } }, 'bad');
});
test('one bad artwork is skipped and reported, the rest still sync', async () => {
  const m = make();
  await m.handle({ t: 'mobBackup', id: 1, arts: [art('a'), { id: 'bad1', n: '坏妆', k: 'h', z: 'm', u: 'bad' }, art('b')] });
  assert.equal(m.sent[0].ok, true, '整批不失败');
  assert.equal(JSON.stringify(m.sent[0].bad), JSON.stringify([{ id: 'bad1', n: '坏妆' }]), '告诉手机是哪件');
  m.handle({ t: 'mobGet', id: 2 });
  assert.equal(m.sent[1].arts.length, 2, '好的两件照常存');
});
test('same id with changed content is queued again for the computer', async () => {
  const m = make();
  await m.handle({ t: 'mobBackup', id: 1, arts: [art('a')] });
  assert.equal(m.pushed.length, 1);
  m.clock.t += 3000;
  await m.handle({ t: 'mobBackup', id: 2, arts: [art('a')] });
  assert.equal(m.pushed.length, 1, '没变不重复送');
  m.clock.t += 3000;
  await m.handle({ t: 'mobBackup', id: 3, arts: [{ ...art('a'), u: '..WWWW..' }] });
  assert.equal(m.pushed.length, 2, '同 id 改了图重新送');
  assert.equal(m.pushed[1][1].aid, 'xa');
  assert.equal(m.pushed[1][1].o.u, '..WWWW..');
});
test('backups are rate limited per identity', async () => {
  const { handle, sent } = make();
  await handle({ t: 'mobBackup', id: 1, arts: [art()] });
  handle({ t: 'mobBackup', id: 2, arts: [art()] });
  assert.equal(sent[1].err, 'slow');
});
test('an empty backup removes the stored record', async () => {
  const { handle, sent } = make();
  await handle({ t: 'mobBackup', id: 1, arts: [art()] });
  const b = make(); await b.handle({ t: 'mobBackup', id: 1, arts: [] });
  b.handle({ t: 'mobGet', id: 2 });
  assert.equal(b.sent[1].arts.length, 0);
});
test('a failed database write is reported to the phone', async () => {
  const { handle, sent } = make({ persist: () => Promise.reject(new Error('db')) });
  await handle({ t: 'mobBackup', id: 1, arts: [art()] });
  await new Promise(r => setTimeout(r, 5));
  assert.equal(sent[0].err, 'storage');
});

const html = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
test('phone: restore is offered only for an empty local list and never uploads before the decision', () => {
  const a = html.indexOf('const mbPack='), b = html.indexOf('function crRenderArts()');
  const code = html.slice(a, b);
  const sent = [];
  const ctx = vm.createContext({ sent, console, setTimeout: () => 0, clearTimeout() {}, UOK: /^.+$/, validSize: z => z || 'm', T: s => s, toast() {}, setInterval: () => 0, $: () => ({ hidden: true }), ls: { set: () => true }, ME: { c: '#fff' }, cleanLook: l => l, drawMe() {}, renderHome() {}, crRenderArts() {}, ws: { readyState: 1 } });
  vm.runInContext(`
    let MOBILE_ARTS=[],MOBILE_LOOK=null,mbState='unknown',mbT=null,mbSent='',mbOffer=null,mbPersist=null;
    let server={ok:true,arts:[{id:'1',n:'a',k:'h',u:'x'}],look:null};
    const req=async o=>{sent.push(o.t);return o.t==='mobGet'?server:{ok:true}};
    ${code}
    globalThis.api={check:mbCheck,push:mbPush,state:()=>mbState,offer:()=>mbOffer,setArts:a=>{MOBILE_ARTS=a},arts:()=>MOBILE_ARTS,restore:mbRestore};`, ctx);
  return (async () => {
    await ctx.api.check();
    assert.equal(ctx.api.state(), 'prompt');
    assert.equal(ctx.api.offer().arts.length, 1);
    await ctx.api.push();
    assert.equal(sent.includes('mobBackup'), false, 'no upload while the restore question is open');
    ctx.api.restore();
    assert.equal(ctx.api.state(), 'ready');
    assert.equal(ctx.api.arts().length, 1);
  })();
});

test('new phone artwork is queued once for the computer and shows delivery state', async () => {
  const { handle, sent, pushed, clock, delivered } = make();
  await handle({ t: 'mobBackup', id: 1, arts: [art('a'), art('b')] });
  assert.equal(pushed.length, 2);
  assert.equal(pushed[0][0], 'abcdefgh1234');
  assert.equal(pushed[0][1].mob, 1);
  assert.equal(pushed[0][1].aid, 'xa');
  assert.equal(pushed[0][1].o.k, 'h');
  assert.equal(sent[0].st.xa, 0);
  clock.t += 5000;
  await handle({ t: 'mobBackup', id: 2, arts: [art('a'), art('b')] });
  assert.equal(pushed.length, 2, 're-uploading the same artwork must not queue it again');
  delivered('xa');
  clock.t += 5000;
  handle({ t: 'mobGet', id: 3 });
  assert.equal(sent[2].st.xa, 1);
  assert.equal(sent[2].st.xb, 0);
  clock.t += 5000;
  await handle({ t: 'mobBackup', id: 4, arts: [art('a'), art('b'), art('c')] });
  assert.equal(pushed.length, 3);
});
