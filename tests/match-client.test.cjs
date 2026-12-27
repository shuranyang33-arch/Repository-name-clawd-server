const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const start = source.indexOf('let SENT={};');
const end = source.indexOf('\nfunction refreshYard()', start);
const hereStart = source.indexOf('const hereList=()=>');
const hereEnd = source.indexOf('\nlet hereKey', hereStart);
assert.ok(start >= 0 && end > start);
assert.ok(hereStart >= 0 && hereEnd > hereStart);
function createClient() {
  const context = vm.createContext({ setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, console });
  vm.runInContext(`
    let allFriends=[],friends=[],eligible=[],myPeer='host',visOn=true,BLOCK={},FRIENDS={},VMODE='auto',FOF=1,HOSTP={},hereKey='',hereT=null,room=null,OUT=null,tab='',mode='',requestData=null;
    const settleJump=()=>{},rawName=p=>'public-'+p.by,isFriend=p=>!!p.friend,wantHere=()=>true,pushMe=()=>{},petName=p=>'pet',nameOf=p=>p.by;
    const whereIs=p=>p.presence?.atOther?{peer:'other'}:null;
    const refreshYard=()=>{},buildHome=()=>{},say=()=>{},L3=x=>x,villPeer=()=>null;
    ${source.slice(start,end)}
    ${source.slice(hereStart,hereEnd)}
    globalThis.setPeers=x=>{allFriends=x};
    globalThis.setMatch=x=>{MATCH=x};
    globalThis.apply=matchApply;
    globalThis.enableHome=()=>{homeReady=true};
    globalThis.pick=()=>{pickFriends();return friends.map(p=>p.peer)};
    globalThis.visibleCount=()=>eligible.length;
    globalThis.here=()=>hereList();
    globalThis.configure=(mode,visible)=>{VMODE=mode;visOn=visible;room={_request:async data=>{requestData=data;return {ok:true,active:true,host:'host',members:[{peer:'host',by:'host00000001'}]}}}};
    globalThis.ensure=matchEnsure;
    globalThis.allowedNow=()=>matchData().allowed;
    globalThis.setFriends=x=>{FRIENDS=x};
    globalThis.gather=matchGather;
    globalThis.request=()=>requestData;globalThis.off=sendOff;globalThis.dataOut=()=>matchData().out;const store={set(){}},buildRel=()=>{};
  `, context);
  return context;
}
const peer = (n, friend) => ({ peer: `p${n}`, by: `user${String(n).padStart(8, '0')}`, friend, presence: { vis: true } });

test('ordinary yard still shows up to six of the eligible friends', () => {
  const c = createClient();
  c.setPeers(Array.from({ length: 8 }, (_, i) => peer(i, true)));
  assert.equal(c.pick().length, 6);
  assert.equal(c.visibleCount(), 8);
});

test('a host sees room members, not old-style friends who have not entered', () => {
  const c = createClient(), matched = Array.from({ length: 8 }, (_, i) => peer(i, false));
  const regular = Array.from({ length: 6 }, (_, i) => peer(i + 20, true));
  c.setPeers([...matched, ...regular]);
  c.setMatch({ host: 'host', members: [{ peer: 'host', by: 'host00000001' }, ...matched] });
  const result = c.pick();
  assert.equal(result.length, 8);
  assert.ok(matched.every(p => result.includes(p.peer)));
  assert.ok(regular.every(p => !result.includes(p.peer)));
});

test('a guest sees only room members, not unrelated ordinary visitors', () => {
  const c = createClient(), host = peer(0, false), other = peer(1, false), regular = peer(2, true);
  c.setPeers([host, other, regular]);
  c.setMatch({ host: host.peer, members: [host, other, { peer: 'host', by: 'guest0000001' }] });
  assert.equal(Array.from(c.pick()).join(','), 'p0,p1');
  assert.equal(c.here().length, 0);
});

test('a host presence only lists friends, not guests they just met', () => {
  const c = createClient(), stranger = peer(0, false), friend = peer(1, true);
  c.enableHome();
  c.setPeers([stranger, friend]);
  c.setMatch({ host: 'host', members: [{ peer: 'host', by: 'host00000001' }, stranger, friend] });
  c.pick();
  assert.equal(c.here().length, 1);
  assert.equal(c.here()[0][2], friend.by);
});

test('only an open automatic-mode client requests automatic gathering on connection', async () => {
  const c = createClient(); c.configure('auto', true);
  assert.equal(await c.ensure(true), true);
  assert.equal(c.request().auto, 1);
  assert.equal(c.request().autoJoin, 1);
  const manual = createClient(); manual.configure('pick', true);
  await manual.ensure(true);
  assert.equal(manual.request().auto, 0);
  const closed = createClient(); closed.configure('auto', false);
  await closed.ensure(true);
  assert.equal(closed.request().auto, 0);
  const reopen = createClient(); reopen.configure('auto', true);
  await reopen.ensure();
  assert.equal(reopen.request().autoJoin, 0);
});

test('inside a shared room friends keep the room order, whatever order the peer list arrives in', () => {
  const c = createClient();
  c.setPeers([peer(1, true), peer(2, true), peer(3, true)]);
  c.setMatch({ host: 'p3', matching: false, members: [
    { peer: 'p3', by: 'user00000003' }, { peer: 'host', by: 'host00000001' }, { peer: 'p1', by: 'user00000001' }, { peer: 'p2', by: 'user00000002' }] });
  assert.deepEqual(Array.from(c.pick()), ['p3', 'p1', 'p2']);
  c.setPeers([peer(2, true), peer(1, true), peer(3, true)]);   // same room, peer list in another order
  assert.deepEqual(Array.from(c.pick()), ['p3', 'p1', 'p2']);
});

test('whereIs finds the home a friend is standing in from the hosts\u2019 here-lists', () => {
  const start2 = source.indexOf('function whereIs('), end2 = source.indexOf('function placeRel(', start2);
  assert.ok(start2 >= 0 && end2 > start2);
  const ctx = vm.createContext({});
  vm.runInContext(`
    let allFriends=[];
    const hereOf=p=>Array.isArray(p?.presence?.here)?p.presence.here:[];
    ${source.slice(start2, end2)}
    globalThis.set=x=>{allFriends=x};globalThis.where=whereIs;
  `, ctx);
  const a = { by: 'aaaaaaaa', peer: 'pa', presence: { here: [['b', 'b', 'bbbbbbbb']] } };
  const b = { by: 'bbbbbbbb', peer: 'pb', presence: {} };
  const d = { by: 'dddddddd', peer: 'pd', presence: { here: [] } };
  ctx.set([a, b, d]);
  assert.equal(ctx.where(b).peer, 'pa');      // b is a guest at a's home
  assert.equal(ctx.where(d), null);            // d is alone at their own home
});

test('an idle solo host keeps looking for friends to gather with; a guest or a host with guests does not', async () => {
  const solo = createClient(); solo.configure('auto', true);
  solo.setMatch({ host: 'host', matching: false, members: [{ peer: 'host', by: 'host00000001' }] });
  await solo.gather();
  assert.equal(solo.request().t, 'matchOpen');
  assert.equal(solo.request().autoJoin, 1);
  const guest = createClient(); guest.configure('auto', true);
  guest.setMatch({ host: 'other', matching: false, members: [{ peer: 'other', by: 'other0000001' }, { peer: 'host', by: 'host00000001' }] });
  await guest.gather();
  assert.equal(guest.request(), null);
  const busy = createClient(); busy.configure('auto', true);
  busy.setMatch({ host: 'host', matching: false, members: [{ peer: 'host', by: 'host00000001' }, { peer: 'p2', by: 'user00000002' }] });
  await busy.gather();
  assert.equal(busy.request(), null);
  const manual = createClient(); manual.configure('pick', true);
  manual.setMatch({ host: 'host', matching: false, members: [{ peer: 'host', by: 'host00000001' }] });
  await manual.gather();
  assert.equal(manual.request(), null);
});

test('gathering opens the home with automatic joining when there is no home yet, and does nothing while the door is closed', async () => {
  const open = createClient(); open.configure('auto', true);
  await open.gather();
  assert.equal(open.request().autoJoin, 1);
  const closed = createClient(); closed.configure('auto', false);
  await closed.gather();
  assert.equal(closed.request(), null);
});

test('the visitors list sent to other people uses each friend\u2019s public name, never my private nickname for them', () => {
  const c = createClient(), friend = peer(1, true);
  c.enableHome(); c.setPeers([friend]);
  c.setMatch({ host: 'host', members: [{ peer: 'host', by: 'host00000001' }, friend] });
  c.pick();
  const entry = c.here()[0];
  assert.equal(entry[1], 'public-' + friend.by);
  assert.notEqual(entry[1], friend.by, 'nameOf (which returns my remark) must not be what is broadcast');
});


test('a room member stays visible while presence is briefly gone or reconnects with a new peer', () => {
  const c = createClient(), friend = peer(1, true);
  c.setPeers([friend]);
  c.setMatch({ host: 'host', members: [{ peer: 'host', by: 'host00000001' }, friend] });
  assert.deepEqual(Array.from(c.pick()), ['p1']);
  c.setPeers([]); // presence left arrives first; the server room still has the member during its grace period
  assert.deepEqual(Array.from(c.pick()), ['p1']);
  const reconnected = { ...friend, peer: 'p1-new' };
  c.setPeers([reconnected]); // new connection, matchRoom broadcast with the new peer has not arrived yet
  assert.deepEqual(Array.from(c.pick()), ['p1-new']);
  c.setMatch({ host: 'host', members: [{ peer: 'host', by: 'host00000001' }] }); // really left the room, but still online
  assert.deepEqual(Array.from(c.pick()), ['p1-new'], 'leaving the room does not make an online friend invisible in the yard');
});

test('an online friend is visible in the yard even when automatic gathering has not brought them into the room', () => {
  const solo = createClient(), friend = peer(1, true);
  solo.enableHome();
  solo.setPeers([friend]);
  solo.apply({ active: true, host: 'host', members: [{ peer: 'host', by: 'host00000001' }] });
  assert.deepEqual(Array.from(solo.pick()), ['p1'], 'solo host: online friend must not vanish just because they are not a room member yet');
  assert.equal(solo.here().length, 0, 'fallback visibility must not broadcast the friend as already at my home');

  const noRoom = createClient();
  noRoom.enableHome();
  noRoom.setPeers([friend]);
  noRoom.apply({ active: false, reason: 'closed' });
  assert.deepEqual(Array.from(noRoom.pick()), ['p1'], 'homeReady with no room must not suppress online friends forever');

  const elsewhere = createClient(), visiting = peer(2, true);
  visiting.presence.atOther = true;
  elsewhere.enableHome();
  elsewhere.setPeers([visiting]);
  elsewhere.apply({ active: true, host: 'host', members: [{ peer: 'host', by: 'host00000001' }] });
  assert.deepEqual(Array.from(elsewhere.pick()), [], 'a friend visiting someone else is not pulled into my yard');

  const closed = createClient();
  closed.configure('auto', false);
  closed.setPeers([friend]);
  assert.deepEqual(Array.from(closed.pick()), [], 'door closed still hides visitors');
});

test('own brief disconnect does not clear the room from the yard during the grace period', () => {
  const c = createClient(), friend = peer(1, true);
  c.enableHome();
  c.setPeers([friend]);
  c.apply({ active: true, host: 'host', members: [{ peer: 'host', by: 'host00000001' }, friend] });
  assert.deepEqual(Array.from(c.pick()), ['p1']);
  c.setPeers([]);
  c.apply({ active: false, reason: 'disconnected' });
  assert.deepEqual(Array.from(c.pick()), ['p1']);
});

test('asking a friend to leave removes them from the yard at once and keeps them out until they are back in the room', async () => {
  const c = createClient(), f = peer(1, true); c.enableHome(); c.configure('auto', true); c.setPeers([f]);
  c.apply({ active: true, host: 'host', members: [{ peer: 'host', by: 'host00000001' }, { peer: 'p1', by: f.by }] });
  assert.deepEqual(Array.from(c.pick()), ['p1']); await c.off(f); assert.equal(c.request().t, 'matchKick');
  c.apply({ active: true, host: 'host', members: [{ peer: 'host', by: 'host00000001' }] });
  assert.deepEqual(Array.from(c.pick()), []); assert.deepEqual(Array.from(c.dataOut()), [f.by]);
  c.apply({ active: true, host: 'host', members: [{ peer: 'host', by: 'host00000001' }, { peer: 'p1', by: f.by }] });
  assert.deepEqual(Array.from(c.pick()), ['p1']); assert.equal(c.dataOut().length, 0);
});
