const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const start = source.indexOf('let MATCH=null,matchSent=');
const end = source.indexOf('\nfunction refreshYard()', start);
const hereStart = source.indexOf('const hereList=()=>');
const hereEnd = source.indexOf(';', hereStart) + 1;
assert.ok(start >= 0 && end > start);
assert.ok(hereStart >= 0 && hereEnd > hereStart);
function createClient() {
  const context = vm.createContext({ setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, console });
  vm.runInContext(`
    let matchAskT=null,allFriends=[],friends=[],eligible=[],myPeer='host',visOn=true,BLOCK={},FRIENDS={},VMODE='auto',FOF=1,HOSTP={},hereKey='',hereT=null,room=null,OUT=null,tab='',mode='',requestData=null;
    const settleJump=()=>{},rawName=p=>'public-'+p.by,isFriend=p=>!!p.friend,wantHere=()=>true,pushMe=()=>{},petName=p=>'pet',nameOf=p=>p.by;
    const refreshYard=()=>{},buildHome=()=>{},say=()=>{},L3=x=>x,villPeer=()=>null;let plazaBackCalls=0;const plazaBack=async()=>{plazaBackCalls++;OUT=null};
    ${source.slice(start,end)}
    ${source.slice(hereStart,hereEnd)}
    globalThis.setPeers=x=>{allFriends=x};
    globalThis.setMatch=x=>{MATCH=x};
    globalThis.enableHome=()=>{homeReady=true};
    globalThis.pick=()=>{pickFriends();return friends.map(p=>p.peer)};
    globalThis.visibleCount=()=>eligible.length;
    globalThis.here=()=>hereList();
    globalThis.configure=(mode,visible)=>{VMODE=mode;visOn=visible;room={_request:async data=>{requestData=data;return {ok:true,active:true,host:'host',members:[{peer:'host',by:'host00000001'}]}}}};
    globalThis.ensure=matchEnsure;
    globalThis.allowedNow=()=>matchData().allowed;
    globalThis.setFriends=x=>{FRIENDS=x};
    globalThis.gather=matchGather;
    globalThis.request=()=>requestData;globalThis.visit=matchVisit;globalThis.setOut=v=>{OUT=v};globalThis.setRoom=fn=>{room={_request:fn}};globalThis.plazaBackCalls=()=>plazaBackCalls;globalThis.matchNow=()=>MATCH;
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

test('visiting a friend while the crab is out recalls it first, then goes', async () => {
  const c = createClient(); c.setFriends({ user00000002: {} }); c.setOut({ t: Date.now() });
  const calls = [];
  c.setRoom(async data => { calls.push(data.t);
    if (data.t === 'matchOpen') return { ok: true, active: true, host: 'host', members: [{ peer: 'host', by: 'host00000001' }] };
    return { ok: true, active: true, host: 'p2', members: [{ peer: 'p2', by: 'user00000002' }, { peer: 'host', by: 'host00000001' }] }; });
  await c.visit({ by: 'user00000002', peer: 'p2' });
  assert.equal(c.plazaBackCalls(), 1);
  assert.deepEqual(calls, ['matchOpen', 'matchVisit']);
  assert.equal(c.matchNow().host, 'p2');
});

test('a stale local room (server says inactive) reopens home and retries the visit once', async () => {
  const c = createClient(); c.setFriends({ user00000002: {} });
  c.setMatch({ host: 'host', matching: false, members: [{ peer: 'host', by: 'host00000001' }] });
  const calls = [];
  c.setRoom(async data => { calls.push(data.t);
    if (data.t === 'matchOpen') return { ok: true, active: true, host: 'host', members: [{ peer: 'host', by: 'host00000001' }] };
    if (calls.filter(t => t === 'matchVisit').length === 1) return { ok: false, err: 'inactive' };
    return { ok: true, active: true, host: 'p2', members: [{ peer: 'p2', by: 'user00000002' }, { peer: 'host', by: 'host00000001' }] }; });
  await c.visit({ by: 'user00000002', peer: 'p2' });
  assert.deepEqual(calls, ['matchVisit', 'matchOpen', 'matchVisit']);
  assert.equal(c.matchNow().host, 'p2');
});

test('friend card visit button does not depend on stale homeRoom presence', () => {
  assert.ok(source.includes("if(MATCH?.host!==p.peer&&p.presence?.vis!==false)B(L3('去 TA 家'"));
  assert.ok(!source.includes("p.presence?.homeRoom===1&&p.presence?.vis!==false)B(L3('去 TA 家'"));
});
